import { useEffect, useRef, useState } from 'react';
import { getPages, uid } from '../db/db';
import { deletePage, replacePageImage, setPageOrder } from '../db/pages';
import type { Book, Page } from '../db/types';
import { bookplateSize, renderBookplate } from '../lib/bookplate';
import { canvasToBlob, releaseCanvas } from '../lib/image';
import { SignaturePad, type SignaturePadHandle } from './SignaturePad';
import { Button, Sheet } from './ui';
import { IconTrash } from './Icons';

const dateLine = () => new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

/**
 * Add or edit the "Ex Libris" dedication page. The finished bookplate is
 * rendered into a real page image at position 1 of the book.
 */
export function BookplateEditor({ book, open, onClose, onSaved }: { book: Book; open: boolean; onClose: () => void; onSaved?: (msg: string) => void }) {
  const [name, setName] = useState('');
  const [dedication, setDedication] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [sigVersion, setSigVersion] = useState(0);
  const pad = useRef<SignaturePadHandle>(null);

  useEffect(() => {
    if (!open) return;
    setName(book.bookplate?.ownerName ?? '');
    setDedication(book.bookplate?.dedication ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, book.id]);

  // Small live preview of the finished page.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    let url: string | null = null;
    const t = window.setTimeout(async () => {
      const sig = (await pad.current?.toBlob()) ?? null;
      const c = await renderBookplate({ ownerName: name, dedication, signature: sig, dateLine: dateLine() }, 450, 600);
      const b = await canvasToBlob(c, 'image/jpeg', 0.85);
      releaseCanvas(c);
      if (!alive) return;
      url = URL.createObjectURL(b);
      setPreview(url);
    }, 350);
    return () => {
      alive = false;
      window.clearTimeout(t);
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, name, dedication, sigVersion]);

  const save = async () => {
    setBusy(true);
    try {
      const signature = (await pad.current?.toBlob()) ?? null;
      const pages = await getPages(book.id);
      const ref = pages.find((p) => p.kind !== 'bookplate') ?? pages[0];
      const { w, h } = bookplateSize(ref?.width ?? 1200, ref?.height ?? 1600);
      const c = await renderBookplate({ ownerName: name, dedication, signature, dateLine: dateLine() }, w, h);
      const blob = await canvasToBlob(c, 'image/jpeg', 0.92);
      releaseCanvas(c);
      const existing = book.bookplate && pages.find((p) => p.id === book.bookplate!.pageId);
      if (existing) {
        await replacePageImage(book.id, existing.id, blob, w, h, null);
        await setPageOrder(book.id, pages.map((p) => p.id), [], {
          bookplate: { ownerName: name.trim(), dedication: dedication.trim(), signature, pageId: existing.id, updatedAt: Date.now() },
        });
      } else {
        const page: Page = { id: uid(), bookId: book.id, pageIndex: 0, imageBlob: blob, width: w, height: h, filterSettings: null, kind: 'bookplate' };
        await setPageOrder(book.id, [page.id, ...pages.map((p) => p.id)], [page], {
          bookplate: { ownerName: name.trim(), dedication: dedication.trim(), signature, pageId: page.id, updatedAt: Date.now() },
        });
      }
      onSaved?.(existing ? 'Bookplate updated' : 'Bookplate added as page 1');
      onClose();
    } catch (e) {
      alert((e as Error).message || 'Could not save the bookplate');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!book.bookplate || !confirm('Remove the bookplate page from this book?')) return;
    setBusy(true);
    try {
      await deletePage(book.id, book.bookplate.pageId);
      onSaved?.('Bookplate removed');
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Ex Libris bookplate">
      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <div className="grid content-start gap-3">
          <label className="block">
            <span className="mb-1 block text-sm text-parchment-dim">This book belongs to</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              placeholder="e.g. Rosie"
              className="tap w-full rounded-xl bg-black/30 px-3 font-serif text-lg italic text-parchment outline-none ring-amber/50 focus:ring-2"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-parchment-dim">Dedication</span>
            <textarea
              value={dedication}
              onChange={(e) => setDedication(e.target.value)}
              maxLength={240}
              rows={3}
              placeholder="For bedtime adventures — Love, Grandma & Grandpa, Christmas 2026"
              className="w-full resize-none rounded-xl bg-black/30 px-3 py-2 font-serif italic text-parchment outline-none ring-amber/50 focus:ring-2"
            />
          </label>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-sm text-parchment-dim">Signature</span>
              <button
                type="button"
                className="tap rounded-full px-3 text-sm text-amber"
                onClick={() => {
                  pad.current?.clear();
                  setSigVersion((v) => v + 1);
                }}
              >
                Clear
              </button>
            </div>
            <div onPointerUp={() => setSigVersion((v) => v + 1)}>
              <SignaturePad ref={pad} initial={open ? book.bookplate?.signature ?? null : null} />
            </div>
          </div>
        </div>
        <div className="justify-self-center">
          <p className="mb-1 text-center text-xs text-parchment-dim">Preview</p>
          <div className="w-40 overflow-hidden rounded-lg bg-black/30 shadow-lg sm:w-48" style={{ aspectRatio: '3 / 4' }}>
            {preview && <img src={preview} alt="Bookplate preview" className="h-full w-full object-cover" />}
          </div>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        {book.bookplate ? (
          <Button variant="ghost" icon={<IconTrash size={18} />} onClick={remove} disabled={busy}>
            Remove
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} disabled={busy || !name.trim()}>
            {busy ? 'Painting…' : book.bookplate ? 'Update page' : 'Add as page 1'}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
