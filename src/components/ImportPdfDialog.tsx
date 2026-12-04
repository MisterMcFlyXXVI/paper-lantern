import { useEffect, useRef, useState } from 'react';
import { importPdf, probePdf, type PdfProbe } from '../import/pdf';
import { Button, ProgressBar, Sheet, Toggle } from './ui';
import { navigate } from '../lib/router';
import { requestPersistence } from '../db/db';

export function ImportPdfDialog({ file, onClose }: { file: File | null; onClose: () => void }) {
  const [probe, setProbe] = useState<PdfProbe | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [split, setSplit] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    setProbe(null);
    setError(null);
    setProgress(null);
    if (!file) return;
    let cancelled = false;
    probePdf(file)
      .then((p) => {
        if (cancelled) {
          void p.doc.loadingTask.destroy();
          return;
        }
        setProbe(p);
        setTitle(p.title);
        setAuthor(p.author);
        setSplit(p.looksLikeSpreads);
      })
      .catch((e) => !cancelled && setError(e?.message ?? 'Could not open this PDF'));
    return () => {
      cancelled = true;
    };
  }, [file]);

  const start = async () => {
    if (!probe) return;
    abort.current = new AbortController();
    setProgress({ done: 0, total: probe.numPages, label: 'Preparing…' });
    try {
      void requestPersistence();
      const id = await importPdf(probe, {
        title,
        author,
        splitSpreads: split,
        signal: abort.current.signal,
        onProgress: (done, total, label) => setProgress({ done, total, label }),
      });
      onClose();
      navigate({ name: 'reader', bookId: id });
    } catch (e) {
      const err = e as Error;
      setError(err.name === 'AbortError' ? 'Import cancelled.' : err.message || 'Import failed');
      setProgress(null);
    }
  };

  const close = () => {
    abort.current?.abort();
    if (probe && !progress) void probe.doc.loadingTask.destroy();
    onClose();
  };

  return (
    <Sheet open={!!file} onClose={close} title="Import PDF">
      {error && <p className="mb-3 rounded-xl bg-red-900/40 p-3 text-sm text-red-100">{error}</p>}
      {!probe && !error && <p className="text-parchment-dim">Opening {file?.name}…</p>}
      {probe && (
        <div className="grid gap-4">
          <label className="block">
            <span className="mb-1 block text-sm text-parchment-dim">Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} disabled={!!progress} className="tap w-full rounded-xl bg-black/30 px-3 font-serif text-lg text-parchment outline-none ring-amber/50 focus:ring-2" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-parchment-dim">Author</span>
            <input value={author} onChange={(e) => setAuthor(e.target.value)} disabled={!!progress} className="tap w-full rounded-xl bg-black/30 px-3 text-parchment outline-none ring-amber/50 focus:ring-2" />
          </label>
          <p className="text-sm text-parchment-dim">
            {probe.numPages} PDF page{probe.numPages === 1 ? '' : 's'} · rendered at up to 3072px for crisp Spyglass zoom.
          </p>
          <Toggle
            checked={split}
            onChange={setSplit}
            label="Split two-page spreads"
            hint={probe.looksLikeSpreads ? 'Wide landscape pages detected — split them down the spine.' : 'Wide pages (aspect > 1.35) will be cut down the centre.'}
          />
          {progress ? (
            <div className="grid gap-2">
              <ProgressBar value={progress.total ? progress.done / progress.total : 0} />
              <div className="flex items-center justify-between text-sm text-parchment-dim">
                <span>{progress.label}</span>
                <Button variant="ghost" onClick={() => abort.current?.abort()}>Cancel</Button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={close}>Cancel</Button>
              <Button variant="primary" onClick={start}>Add to Shelf</Button>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
