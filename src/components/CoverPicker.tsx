import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getPages } from '../db/db';
import { setCoverFromImage, setCoverFromPage } from '../db/cover';
import type { Book, Page } from '../db/types';
import { useObjectURL } from '../lib/useObjectURL';
import { useThumbURL } from '../lib/thumbs';
import { Button, Sheet } from './ui';
import { IconUpload } from './Icons';

function PageThumb({ page, label, busy, onPick }: { page: Page; label: string; busy: boolean; onPick: () => void }) {
  const url = useThumbURL(page.imageBlob, 240);
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={busy}
      aria-label={`Use ${label} as the cover`}
      className="group flex flex-col items-center gap-1 disabled:opacity-50"
    >
      <span
        className="block w-full overflow-hidden rounded-[3px] bg-inset shadow-md ring-1 ring-line transition-transform group-active:scale-95"
        style={{ aspectRatio: `${page.width} / ${page.height}` }}
      >
        {url && <img src={url} alt="" className="h-full w-full object-cover" draggable={false} />}
      </span>
      <span className="text-[11px] tabular-nums text-parchment-dim">{label}</span>
    </button>
  );
}

/**
 * Change a book's shelf cover: upload a picture (a photo of the real cover, a
 * drawing) or tap any page of the book. Page 1 means "automatic" again.
 */
export function CoverPicker({ book, open, onClose, onDone }: { book: Book | null; open: boolean; onClose: () => void; onDone: (msg: string) => void }) {
  const live = useLiveQuery(() => (book ? db.books.get(book.id) : undefined), [book?.id]);
  const pages = useLiveQuery(() => (book && open ? getPages(book.id) : Promise.resolve([] as Page[])), [book?.id, open]);
  const current = live ?? book;
  const cover = useObjectURL(current?.coverBlob);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (job: () => Promise<void>, msg: string) => {
    setBusy(true);
    setError(null);
    try {
      await job();
      onDone(msg);
    } catch (e) {
      setError((e as Error).message || 'The cover couldn’t be changed');
    } finally {
      setBusy(false);
    }
  };

  if (!book || !current) return null;
  const real = (pages ?? []).filter((p) => p.kind !== 'bookplate');
  return (
    <Sheet open={open} onClose={onClose} title="Change cover">
      <div className="mb-5 flex items-center gap-4">
        <div
          className="w-20 shrink-0 overflow-hidden rounded-r-md rounded-l-sm bg-inset shadow-lg"
          style={{ aspectRatio: String(Math.max(0.6, Math.min(1.5, current.aspectRatio))) }}
        >
          {cover && <img src={cover} alt="Current cover" className="h-full w-full object-cover" />}
        </div>
        <div className="min-w-0">
          <p className="truncate font-serif text-lg text-parchment">{current.title}</p>
          <p className="text-sm text-parchment-dim">
            {current.customCover ? 'Using a cover you chose.' : 'Using the first page as the cover.'}
          </p>
        </div>
      </div>

      <Button variant="accent" icon={<IconUpload />} disabled={busy} onClick={() => fileRef.current?.click()} className="w-full">
        Upload a cover picture
      </Button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Choose a cover picture"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void run(() => setCoverFromImage(book.id, f), 'New cover added');
        }}
      />

      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold text-berry">
          {error}
        </p>
      )}

      <h3 className="mb-2 mt-6 font-serif text-lg text-parchment">Or use a page</h3>
      {pages === undefined ? (
        <p className="text-sm text-parchment-dim">Fetching the pages…</p>
      ) : (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {real.map((p) => {
            const n = p.pageIndex + 1;
            const first = p.id === real[0]?.id;
            return (
              <PageThumb
                key={p.id}
                page={p}
                label={first ? `Page ${n} · automatic` : `Page ${n}`}
                busy={busy}
                onPick={() => void run(() => setCoverFromPage(book.id, p.id), first ? 'Cover set back to the first page' : `Page ${n} is now the cover`)}
              />
            );
          })}
        </div>
      )}
      {busy && <p className="mt-3 text-sm text-parchment-dim" role="status">Making the cover…</p>}
    </Sheet>
  );
}
