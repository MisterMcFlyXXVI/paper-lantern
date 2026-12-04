import { useEffect, useState } from 'react';
import type { Book } from '../db/types';
import { canShareFiles, downloadBlob, exportBookZip, shareOrDownload } from '../db/zip';
import { Button, ProgressBar, Sheet } from './ui';
import { IconDownload, IconShare } from './Icons';

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(n > 10 * 1024 * 1024 ? 0 : 1)} MB`;

/**
 * Packs a book (pages, recorded narration, bookplate) into a keepsake .zip, then
 * offers the system share sheet — AirDrop, Messages, Mail — or a plain download.
 * Packing happens first and sharing is a separate tap, because iOS only lets a
 * page open the share sheet directly from a tap.
 */
export function KeepsakeSheet({ book, open, onClose }: { book: Book | null; open: boolean; onClose: () => void }) {
  const [state, setState] = useState<
    | { s: 'packing'; v: number }
    | { s: 'ready'; blob: Blob; filename: string; pages: number; voices: number }
    | { s: 'error'; msg: string }
    | null
  >(null);
  const [result, setResult] = useState<string | null>(null);
  const shareable = canShareFiles();

  useEffect(() => {
    if (!open || !book) return;
    let alive = true;
    setResult(null);
    setState({ s: 'packing', v: 0 });
    exportBookZip(book.id, (v) => alive && setState({ s: 'packing', v }))
      .then((r) => alive && setState({ s: 'ready', ...r }))
      .catch((e) => alive && setState({ s: 'error', msg: (e as Error).message || 'Could not pack the book' }));
    return () => {
      alive = false;
    };
  }, [open, book]);

  return (
    <Sheet open={open} onClose={onClose} title="Share a keepsake">
      <div className="grid gap-4 text-sm">
        <p className="text-parchment-dim">
          Everything in <b className="text-parchment">{book?.title}</b> goes into one file — pages, any recorded voices and the bookplate — so it can be added
          to Paper Lantern on another phone or tablet. Nothing is uploaded anywhere.
        </p>

        {state?.s === 'packing' && (
          <div className="grid gap-2">
            <ProgressBar value={state.v} />
            <span className="text-parchment-dim">Packing the bundle…</span>
          </div>
        )}
        {state?.s === 'error' && <p className="rounded-xl bg-red-900/40 p-3 text-red-100">{state.msg}</p>}
        {state?.s === 'ready' && (
          <>
            <div className="rounded-2xl bg-black/25 p-3">
              <p className="font-serif text-base text-parchment">{state.filename}</p>
              <p className="mt-0.5 text-parchment-dim">
                {state.pages} page{state.pages === 1 ? '' : 's'} · {state.voices ? `${state.voices} recorded voice${state.voices === 1 ? '' : 's'}` : 'no recorded voices'}
                {book?.bookplate ? ' · bookplate' : ''} · {mb(state.blob.size)}
              </p>
            </div>
            <div className="grid gap-2">
              {shareable && (
                <Button
                  variant="primary"
                  icon={<IconShare size={18} />}
                  onClick={async () => {
                    const r = await shareOrDownload(state.blob, state.filename, book?.title ?? 'Paper Lantern book');
                    setResult(r === 'shared' ? 'Sent! On the other device, open Paper Lantern and tap Import.' : r === 'downloaded' ? 'Saved to your downloads.' : null);
                  }}
                >
                  Share Keepsake Bundle
                </Button>
              )}
              <Button
                variant={shareable ? 'soft' : 'primary'}
                icon={<IconDownload size={18} />}
                onClick={() => {
                  downloadBlob(state.blob, state.filename);
                  setResult('Saved to your downloads.');
                }}
              >
                Save .zip to this device
              </Button>
            </div>
            {result && <p className="rounded-xl bg-amber/10 p-3 text-amber" role="status">{result}</p>}
          </>
        )}

        <details className="rounded-2xl bg-black/20 p-3 text-parchment-dim">
          <summary className="cursor-pointer text-parchment">How does Grandma open it?</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Send the file by AirDrop, Messages, email or a shared drive.</li>
            <li>On the other device, open Paper Lantern (installed or in the browser).</li>
            <li>Tap <b className="text-parchment">Import</b> on the bookshelf and pick the <b className="text-parchment">.zip</b> file — it lands on the shelf with every page and voice.</li>
          </ol>
        </details>
      </div>
    </Sheet>
  );
}
