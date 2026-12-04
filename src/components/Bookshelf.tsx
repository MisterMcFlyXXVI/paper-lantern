import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteBook } from '../db/db';
import type { Book } from '../db/types';
import { navigate } from '../lib/router';
import { useObjectURL } from '../lib/useObjectURL';
import { useViewport } from '../lib/useViewport';
import { exportBookZip, downloadBlob } from '../db/zip';
import { ImportPdfDialog } from './ImportPdfDialog';
import { AudioPanel } from '../audio/AudioPanel';
import { useAudioState } from '../audio/engine';
import { Button, IconButton, ProgressBar, Sheet } from './ui';
import { IconCamera, IconDownload, IconLantern, IconMoon, IconMore, IconPdf, IconSettings, IconTrash } from './Icons';

function BookCard({ book, onMenu }: { book: Book; onMenu: (b: Book) => void }) {
  const cover = useObjectURL(book.coverBlob);
  const progress = book.pageCount > 1 ? book.currentPage / (book.pageCount - 1) : 0;
  return (
    <div className="group relative flex flex-col">
      <button
        type="button"
        onClick={() => navigate({ name: 'reader', bookId: book.id })}
        className="relative block w-full overflow-hidden rounded-r-md rounded-l-sm bg-walnut-2 shadow-[6px_10px_18px_rgba(0,0,0,0.55)] transition-transform active:scale-[0.98]"
        style={{ aspectRatio: String(Math.max(0.6, Math.min(1.5, book.aspectRatio))) }}
        aria-label={`Open ${book.title}`}
      >
        {cover && <img src={cover} alt="" className="h-full w-full object-cover" draggable={false} />}
        <span className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-black/45 to-transparent" />
        {book.isStarter && (
          <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber">Starter</span>
        )}
      </button>
      <div className="mt-2 flex min-h-[4.5rem] items-start gap-1">
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 font-serif text-[15px] leading-tight text-parchment">{book.title}</h3>
          <ProgressBar value={progress} className="mt-1.5" />
          <p className="mt-1 text-[11px] text-parchment-dim">
            {book.currentPage > 0 ? `Page ${book.currentPage + 1} of ${book.pageCount}` : `${book.pageCount} pages`}
          </p>
        </div>
        <IconButton label={`Options for ${book.title}`} onClick={() => onMenu(book)} className="-mr-2 -mt-2 text-parchment-dim">
          <IconMore />
        </IconButton>
      </div>
    </div>
  );
}

export function Bookshelf() {
  const books = useLiveQuery(() => db.books.orderBy('createdAt').reverse().toArray(), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pdf, setPdf] = useState<File | null>(null);
  const [menu, setMenu] = useState<Book | null>(null);
  const [audioOpen, setAudioOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const audio = useAudioState();
  const playing = Object.values(audio.active).some(Boolean);

  // Group books into shelves of N for the plank look.
  const vp = useViewport();
  const perShelf = vp.w >= 1024 ? 5 : vp.w >= 640 ? 4 : vp.w >= 420 ? 3 : 2;
  const shelves: Book[][] = [];
  (books ?? []).forEach((b, i) => {
    if (i % perShelf === 0) shelves.push([]);
    shelves[shelves.length - 1].push(b);
  });

  return (
    <div className="h-dvh-full overflow-y-auto overscroll-contain">
      <header className="sticky top-0 z-20 bg-espresso/90 pt-safe backdrop-blur-md">
        <div className="px-safe mx-auto flex max-w-6xl items-center gap-2 py-2">
          <div className="flex flex-1 items-center gap-2">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-amber/15 text-amber lantern-glow">
              <IconLantern />
            </span>
            <h1 className="font-serif text-2xl tracking-tight text-parchment">Paper Lantern</h1>
          </div>
          <IconButton label="Bedtime sounds" onClick={() => setAudioOpen(true)} active={playing}>
            <IconMoon />
          </IconButton>
          <IconButton label="Settings" onClick={() => navigate({ name: 'settings' })}>
            <IconSettings />
          </IconButton>
        </div>
        <div className="px-safe mx-auto flex max-w-6xl gap-2 pb-3">
          <Button variant="primary" icon={<IconPdf />} onClick={() => fileRef.current?.click()} className="flex-1 sm:flex-none">
            Import PDF
          </Button>
          <Button icon={<IconCamera />} onClick={() => navigate({ name: 'scanner' })} className="flex-1 sm:flex-none">
            Scan Book
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setPdf(f);
              e.target.value = '';
            }}
          />
        </div>
      </header>

      <main className="px-safe mx-auto max-w-6xl pb-safe pt-4">
        {books === undefined ? (
          <p className="py-20 text-center text-parchment-dim">Lighting the lantern…</p>
        ) : books.length === 0 ? (
          <div className="py-20 text-center">
            <p className="font-serif text-2xl text-parchment">Your shelf is empty</p>
            <p className="mt-2 text-parchment-dim">Import a PDF or scan a picture book to begin.</p>
          </div>
        ) : (
          shelves.map((row, i) => (
            <section key={i} className="mb-10">
              <div className="linen rounded-t-2xl px-4 pt-5 sm:px-6">
                <div className="grid items-end gap-5 pb-4" style={{ gridTemplateColumns: `repeat(${perShelf}, minmax(0, 1fr))` }}>
                  {row.map((b) => (
                    <BookCard key={b.id} book={b} onMenu={setMenu} />
                  ))}
                </div>
              </div>
              <div className="shelf-plank h-4 rounded-b-md" />
            </section>
          ))
        )}
      </main>

      <ImportPdfDialog file={pdf} onClose={() => setPdf(null)} />
      <AudioPanel open={audioOpen} onClose={() => setAudioOpen(false)} />

      <Sheet open={!!menu} onClose={() => setMenu(null)} title={menu?.title ?? ''}>
        <div className="grid gap-2">
          <Button
            icon={<IconDownload />}
            disabled={busy}
            onClick={async () => {
              if (!menu) return;
              setBusy(true);
              try {
                const { blob, filename } = await exportBookZip(menu.id);
                downloadBlob(blob, filename);
              } finally {
                setBusy(false);
                setMenu(null);
              }
            }}
          >
            {busy ? 'Packing…' : 'Export as .zip backup'}
          </Button>
          <Button
            variant="danger"
            icon={<IconTrash />}
            onClick={async () => {
              if (menu && confirm(`Remove “${menu.title}” from this device?`)) {
                await deleteBook(menu.id);
                setMenu(null);
              }
            }}
          >
            Delete from device
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
