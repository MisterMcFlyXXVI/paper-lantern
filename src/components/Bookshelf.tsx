import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteBook, kvGet, kvSet } from '../db/db';
import type { Book } from '../db/types';
import { navigate } from '../lib/router';
import { useObjectURL } from '../lib/useObjectURL';
import { useViewport } from '../lib/useViewport';
import { importBookZip } from '../db/zip';
import { KeepsakeSheet } from './KeepsakeSheet';
import { VideoExportModal } from './VideoExportModal';
import { ImportPdfDialog } from './ImportPdfDialog';
import { AudioPanel } from '../audio/AudioPanel';
import { useAudioState } from '../audio/engine';
import { Button, IconButton, ProgressBar, Sheet, Toggle } from './ui';
import { IconCamera, IconFilm, IconGrid, IconHeart, IconMic, IconMoon, IconMore, IconPdf, IconPen, IconPlay, IconSettings, IconShare, IconTrash } from './Icons';

type Filter = 'all' | 'favorites' | 'bedtime' | 'voice';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All Books' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'bedtime', label: 'Bedtime' },
  { id: 'voice', label: 'Recorded Voice' },
];

const isBedtime = (b: Book) => (b.tags ?? []).includes('bedtime');
const toggleFavorite = (b: Book) => db.books.update(b.id, { isFavorite: !b.isFavorite });

function BookCard({ book, onMenu, voiced }: { book: Book; onMenu: (b: Book) => void; voiced: boolean }) {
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
        {voiced && (
          <span className="absolute bottom-2 left-3 grid h-6 w-6 place-items-center rounded-full bg-amber text-espresso shadow" title="Has a recorded voice">
            <IconMic size={14} />
          </span>
        )}
        {book.isStarter && (
          <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber">Starter</span>
        )}
      </button>
      <button
        type="button"
        onClick={() => void toggleFavorite(book)}
        aria-pressed={!!book.isFavorite}
        aria-label={book.isFavorite ? `Remove ${book.title} from favorites` : `Add ${book.title} to favorites`}
        className={`tap absolute right-0 top-0 grid place-items-center rounded-full ${book.isFavorite ? 'text-[#F27C7C]' : 'text-white/80'}`}
      >
        <span className="grid h-8 w-8 place-items-center rounded-full bg-black/45 backdrop-blur-sm">
          <IconHeart size={18} filled={!!book.isFavorite} />
        </span>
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
  const allBooks = useLiveQuery(() => db.books.orderBy('createdAt').reverse().toArray(), []);
  const voicedIds = useLiveQuery(async () => new Set((await db.voiceovers.orderBy('bookId').uniqueKeys()) as string[]), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pdf, setPdf] = useState<File | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const menu = allBooks?.find((b) => b.id === menuId) ?? null;
  const setMenu = (b: Book | null) => setMenuId(b?.id ?? null);
  const [share, setShare] = useState<Book | null>(null);
  const [video, setVideo] = useState<Book | null>(null);
  const [audioOpen, setAudioOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [filter, setFilterState] = useState<Filter>('all');
  useEffect(() => {
    void kvGet<Filter>('shelfFilter', 'all').then(setFilterState);
  }, []);
  const setFilter = (f: Filter) => {
    setFilterState(f);
    void kvSet('shelfFilter', f);
  };
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const books = useMemo(
    () =>
      (allBooks ?? []).filter((b) =>
        filter === 'favorites' ? b.isFavorite : filter === 'bedtime' ? isBedtime(b) : filter === 'voice' ? voicedIds?.has(b.id) : true,
      ),
    [allBooks, filter, voicedIds],
  );
  const resume = useMemo(
    () => (allBooks ?? []).filter((b) => b.lastReadAt).sort((a, b) => (b.lastReadAt ?? 0) - (a.lastReadAt ?? 0))[0],
    [allBooks],
  );

  const importFile = async (f: File) => {
    if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
      setPdf(f);
      return;
    }
    setImporting(true);
    try {
      const id = await importBookZip(f);
      const b = await db.books.get(id);
      setFilter('all');
      setToast(`Added “${b?.title ?? 'book'}” to your shelf`);
    } catch (e) {
      setToast((e as Error).message || 'That file couldn’t be imported');
    } finally {
      setImporting(false);
    }
  };
  const audio = useAudioState();
  const playing = Object.values(audio.active).some(Boolean);

  // Group books into shelves of N for the plank look.
  const vp = useViewport();
  const perShelf = vp.w >= 1024 ? 5 : vp.w >= 640 ? 4 : vp.w >= 420 ? 3 : 2;
  const shelves: Book[][] = [];
  books.forEach((b, i) => {
    if (i % perShelf === 0) shelves.push([]);
    shelves[shelves.length - 1].push(b);
  });

  return (
    <div className="h-dvh-full overflow-y-auto overscroll-contain">
      <header className="sticky top-0 z-20 bg-espresso/90 pt-safe backdrop-blur-md">
        <div className="px-safe mx-auto flex max-w-6xl items-center gap-2 py-2">
          <div className="flex flex-1 items-center gap-2">
            <img src="/icons/icon-192.png" alt="" width={40} height={40} className="h-10 w-10 rounded-xl lantern-glow" />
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
          <Button variant="primary" icon={<IconPdf />} onClick={() => fileRef.current?.click()} disabled={importing} className="flex-1 sm:flex-none">
            {importing ? 'Importing…' : 'Import'}
          </Button>
          <Button icon={<IconCamera />} onClick={() => navigate({ name: 'scanner' })} className="flex-1 sm:flex-none">
            Scan Book
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,.pdf,.zip,application/zip,application/x-zip-compressed"
            aria-label="Import a PDF or a Paper Lantern .zip bundle"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importFile(f);
              e.target.value = '';
            }}
          />
        </div>
      </header>

      <main className="px-safe mx-auto max-w-6xl pb-safe pt-4">
        {resume && filter === 'all' && <ContinueCard book={resume} />}
        {!!allBooks?.length && (
          <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Show">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`tap shrink-0 rounded-full px-4 text-sm transition-colors ${
                  filter === f.id ? 'bg-amber font-semibold text-espresso' : 'bg-walnut-2 text-parchment ring-1 ring-white/5 active:bg-walnut-3'
                }`}
              >
                {f.id === 'favorites' && <IconHeart size={14} filled={filter === 'favorites'} className="-mt-0.5 mr-1 inline" />}
                {f.id === 'bedtime' && <IconMoon size={14} className="-mt-0.5 mr-1 inline" />}
                {f.id === 'voice' && <IconMic size={14} className="-mt-0.5 mr-1 inline" />}
                {f.label}
              </button>
            ))}
          </div>
        )}
        {allBooks === undefined ? (
          <p className="py-20 text-center text-parchment-dim">Lighting the lantern…</p>
        ) : allBooks.length === 0 ? (
          <div className="py-20 text-center">
            <p className="font-serif text-2xl text-parchment">Your shelf is empty</p>
            <p className="mt-2 text-parchment-dim">Import a PDF or scan a picture book to begin.</p>
          </div>
        ) : books.length === 0 ? (
          <div className="py-16 text-center">
            <p className="font-serif text-xl text-parchment">
              {filter === 'favorites' ? 'No favorites yet' : filter === 'bedtime' ? 'No bedtime books yet' : 'No recorded voices yet'}
            </p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-parchment-dim">
              {filter === 'favorites'
                ? 'Tap the heart on a cover to keep it here.'
                : filter === 'bedtime'
                  ? 'Open a book’s ⋯ menu and turn on “Bedtime story”.'
                  : 'Open a book and tap the microphone to read a page aloud — your voice is saved with it.'}
            </p>
          </div>
        ) : (
          shelves.map((row, i) => (
            <section key={i} className="mb-10">
              <div className="linen rounded-t-2xl px-4 pt-5 sm:px-6">
                <div className="grid items-end gap-5 pb-4" style={{ gridTemplateColumns: `repeat(${perShelf}, minmax(0, 1fr))` }}>
                  {row.map((b) => (
                    <BookCard key={b.id} book={b} onMenu={setMenu} voiced={!!voicedIds?.has(b.id)} />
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
        {menu && (
          <div className="grid gap-2">
            <Toggle
              checked={isBedtime(menu)}
              onChange={(on) =>
                void db.books.update(menu.id, { tags: on ? [...new Set([...(menu.tags ?? []), 'bedtime'])] : (menu.tags ?? []).filter((t) => t !== 'bedtime') })
              }
              label="Bedtime story"
              hint="Shows under the Bedtime filter."
            />
            <Toggle checked={!!menu.isFavorite} onChange={() => void toggleFavorite(menu)} label="Favorite" />
            <Button icon={<IconGrid />} onClick={() => navigate({ name: 'pages', bookId: menu.id })}>
              Edit pages
            </Button>
            <Button icon={<IconPen />} onClick={() => navigate({ name: 'pages', bookId: menu.id })}>
              {menu.bookplate ? 'Edit the bookplate' : 'Add an Ex Libris bookplate'}
            </Button>
            <Button
              icon={<IconShare />}
              onClick={() => {
                setShare(menu);
                setMenu(null);
              }}
            >
              Share keepsake bundle (.zip)
            </Button>
            <Button
              icon={<IconFilm />}
              onClick={() => {
                setVideo(menu);
                setMenu(null);
              }}
            >
              Export video
            </Button>
            <Button
              variant="danger"
              icon={<IconTrash />}
              onClick={async () => {
                if (confirm(`Remove “${menu.title}” from this device? Its recorded voices will be removed too.`)) {
                  await deleteBook(menu.id);
                  setMenu(null);
                }
              }}
            >
              Delete from device
            </Button>
          </div>
        )}
      </Sheet>

      <KeepsakeSheet book={share} open={!!share} onClose={() => setShare(null)} />
      <VideoExportModal book={video} open={!!video} onClose={() => setVideo(null)} />

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4 pb-safe" role="status">
          <span className="rounded-2xl bg-black/85 px-4 py-2 text-center text-sm text-parchment shadow-xl">{toast}</span>
        </div>
      )}
    </div>
  );
}

/** "Continue Reading" hero: the most recently opened book, one tap to resume. */
function ContinueCard({ book }: { book: Book }) {
  const cover = useObjectURL(book.coverBlob);
  const progress = book.pageCount > 1 ? book.currentPage / (book.pageCount - 1) : 0;
  const open = () => navigate({ name: 'reader', bookId: book.id });
  return (
    <section className="linen mb-5 flex items-center gap-4 rounded-3xl border border-amber/20 p-3 shadow-xl sm:p-4" aria-label="Continue reading">
      <button type="button" onClick={open} aria-label={`Resume ${book.title}`} className="relative w-20 shrink-0 overflow-hidden rounded-r-md rounded-l-sm shadow-[4px_8px_16px_rgba(0,0,0,0.5)] sm:w-24" style={{ aspectRatio: String(Math.max(0.6, Math.min(1.5, book.aspectRatio))) }}>
        {cover && <img src={cover} alt="" className="h-full w-full object-cover" />}
        <span className="absolute bottom-1 left-1 rounded-full bg-black/70 px-1.5 text-[10px] font-semibold tabular-nums text-amber">p. {book.currentPage + 1}</span>
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-amber">Continue reading</p>
        <h2 className="truncate font-serif text-xl text-parchment">{book.title}</h2>
        <p className="text-xs text-parchment-dim">Page {book.currentPage + 1} of {book.pageCount}</p>
        <ProgressBar value={progress} className="mt-2 max-w-xs" />
      </div>
      <Button variant="primary" icon={<IconPlay size={18} />} onClick={open} className="shrink-0">
        Resume
      </Button>
    </section>
  );
}
