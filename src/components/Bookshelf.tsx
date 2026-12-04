import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteBook, kvGet, kvSet, logBookRead } from '../db/db';
import type { Book } from '../db/types';
import { navigate } from '../lib/router';
import { useObjectURL } from '../lib/useObjectURL';
import { useViewport } from '../lib/useViewport';
import { importZip } from '../db/zip';
import { KeepsakeSheet } from './KeepsakeSheet';
import { VideoExportModal } from './VideoExportModal';
import { ImportPdfDialog } from './ImportPdfDialog';
import { AudioPanel } from '../audio/AudioPanel';
import { useAudioState } from '../audio/engine';
import { Button, IconButton, ProgressBar, Sheet, Toggle } from './ui';
import { FernMushroomFlourish, InkRule, IvyFlourish, PlankInk, TitleFlourish } from './Flourishes';
import { useTheme } from '../lib/theme';
import { ThemePicker } from './ThemePicker';
import { BooksReadModal, useBooksReadCount } from './BooksReadModal';
import { Hearth, KittenMittens, MoonWindow, RedBalloon } from './GreenRoomArt';
import { IconBooksRead, IconCamera, IconCheck, IconFilm, IconGrid, IconHeart, IconMic, IconMoon, IconMore, IconMusic, IconPalette, IconPdf, IconPen, IconPlay, IconSettings, IconShare, IconTrash } from './Icons';

type Filter = 'all' | 'favorites' | 'bedtime' | 'voice';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All Books' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'bedtime', label: 'Bedtime' },
  { id: 'voice', label: 'Recorded Voice' },
];

const isBedtime = (b: Book) => (b.tags ?? []).includes('bedtime');
const toggleFavorite = (b: Book) => db.books.update(b.id, { isFavorite: !b.isFavorite });

/** The cover, standing on the shelf plank. */
function BookCover({ book, voiced }: { book: Book; voiced: boolean }) {
  const cover = useObjectURL(book.coverBlob);
  return (
    <div className="book-standing">
      <button
        type="button"
        onClick={() => navigate({ name: 'reader', bookId: book.id })}
        className="relative block w-full overflow-hidden rounded-r-md rounded-l-sm bg-walnut-2 shadow-[5px_-2px_14px_rgba(0,0,0,0.45)] transition-transform active:scale-[0.98]"
        style={{ aspectRatio: String(Math.max(0.6, Math.min(1.5, book.aspectRatio))) }}
        aria-label={`Open ${book.title}`}
      >
        {cover && <img src={cover} alt="" className="h-full w-full object-cover" draggable={false} />}
        <span className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-black/45 to-transparent" />
        {/* soft light falling on the cover from the lantern above */}
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[rgba(255,220,170,0.08)] via-transparent to-black/25" />
        {voiced && (
          <span className="wash-primary absolute bottom-2 left-3 grid h-6 w-6 place-items-center !rounded-full" title="Has a recorded voice">
            <IconMic size={14} />
          </span>
        )}
        {book.isStarter && (
          <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#f3c98a]">Starter</span>
        )}
      </button>
      <button
        type="button"
        onClick={() => void toggleFavorite(book)}
        aria-pressed={!!book.isFavorite}
        aria-label={book.isFavorite ? `Remove ${book.title} from favorites` : `Add ${book.title} to favorites`}
        className={`tap absolute right-0 top-0 grid place-items-center rounded-full ${book.isFavorite ? 'text-berry' : 'text-parchment-dim'}`}
      >
        <span className="grid h-8 w-8 place-items-center rounded-full bg-walnut/85 shadow-[0_2px_6px_rgba(74,53,32,0.25)] ring-1 ring-line backdrop-blur-sm">
          <IconHeart size={18} filled={!!book.isFavorite} />
        </span>
      </button>
    </div>
  );
}

/** Title, progress and options, written below the shelf. */
function BookCaption({ book, onMenu }: { book: Book; onMenu: (b: Book) => void }) {
  const progress = book.pageCount > 1 ? book.currentPage / (book.pageCount - 1) : 0;
  return (
    <div className="flex min-h-[4.5rem] items-start gap-1">
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 font-serif text-[15px] leading-tight text-parchment">
          {book.title}
        </h3>
        <ProgressBar value={progress} className="mt-1.5" />
        <p className="mt-1 text-[11px] text-parchment-dim">
          {book.currentPage > 0 ? `Page ${book.currentPage + 1} of ${book.pageCount}` : `${book.pageCount} pages`}
        </p>
      </div>
      <IconButton label={`Options for ${book.title}`} onClick={() => onMenu(book)} className="-mr-2 -mt-2 text-parchment-dim">
        <IconMore />
      </IconButton>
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
      const r = await importZip(f);
      if (r.kind === 'log') {
        setToast(r.added ? `Added ${r.added} ${r.added === 1 ? 'entry' : 'entries'} to Books Read` : 'Those Books Read entries are already here');
        return;
      }
      const b = await db.books.get(r.id);
      setFilter('all');
      setToast(`Added “${b?.title ?? 'book'}” to your shelf`);
    } catch (e) {
      setToast((e as Error).message || 'That file couldn’t be imported');
    } finally {
      setImporting(false);
    }
  };
  const theme = useTheme();
  const greenRoom = theme === 'greenroom';
  const [themeOpen, setThemeOpen] = useState(false);
  const [readOpen, setReadOpen] = useState(false);
  const readCount = useBooksReadCount();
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
    <div className="h-dvh-full storybook-bg overflow-y-auto overscroll-contain">
      <header className="app-header sticky top-0 z-20 bg-espresso/85 pt-safe backdrop-blur-md">
        <div className="px-safe mx-auto flex max-w-6xl items-center gap-2 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <img src="/icons/icon-192.png" alt="" width={40} height={40} className="h-10 w-10 rounded-xl lantern-glow" />
            <div className="relative min-w-0 pb-2">
              <h1 className="font-serif text-2xl tracking-tight text-parchment">Paper Lantern</h1>
              <TitleFlourish className="absolute -bottom-1.5 left-0 h-[22px] w-[calc(100%+3.25rem)] max-w-[60vw]" />
              {greenRoom && <RedBalloon className="absolute -right-6 -top-1 h-[34px] w-4" />}
            </div>
            {greenRoom && <Hearth className="ml-8 hidden h-[44px] w-[56px] sm:block" />}
          </div>
          <IconButton label="Choose a theme" onClick={() => setThemeOpen(true)}>
            <IconPalette />
          </IconButton>
          <IconButton label="Bedtime sounds" onClick={() => setAudioOpen(true)} active={playing}>
            <IconMusic />
          </IconButton>
          <IconButton label="Settings" onClick={() => navigate({ name: 'settings' })}>
            <IconSettings />
          </IconButton>
        </div>
        <div className="px-safe mx-auto flex max-w-6xl gap-2 pb-3">
          <Button variant="primary" icon={<IconPdf />} onClick={() => fileRef.current?.click()} disabled={importing} className="flex-1 sm:flex-none">
            {importing ? 'Importing…' : 'Import'}
          </Button>
          <Button variant="accent" icon={<IconCamera />} onClick={() => navigate({ name: 'scanner' })} className="flex-1 sm:flex-none">
            Scan Book
          </Button>
          <Button
            icon={<IconBooksRead size={20} />}
            onClick={() => setReadOpen(true)}
            aria-label={`Books Read: ${readCount}`}
            className="shrink-0 !px-3 sm:!px-4"
          >
            <span className="hidden sm:inline">Books Read ·</span>
            <span className="font-semibold tabular-nums">{readCount}</span>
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
        <div className="ink-rule-line px-safe mx-auto max-w-6xl">
          <InkRule />
        </div>
      </header>

      <main className="px-safe mx-auto max-w-6xl pb-safe pt-4">
        {resume && filter === 'all' && <ContinueCard book={resume} greenRoom={greenRoom} />}
        {!!allBooks?.length && (
          <div className="paper-card mb-6 p-1.5">
          <div className="relative flex gap-2 overflow-x-auto p-0.5" role="radiogroup" aria-label="Show">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`tap shrink-0 rounded-full px-4 text-sm ${filter === f.id ? 'wash-primary font-semibold' : 'wash-soft'}`}
              >
                {f.id === 'favorites' && <IconHeart size={14} filled={filter === 'favorites'} className="-mt-0.5 mr-1 inline" />}
                {f.id === 'bedtime' && <IconMoon size={14} className="-mt-0.5 mr-1 inline" />}
                {f.id === 'voice' && <IconMic size={14} className="-mt-0.5 mr-1 inline" />}
                {f.label}
              </button>
            ))}
          </div>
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
          shelves.map((row, i) => {
            const cols = { gridTemplateColumns: `repeat(${perShelf}, minmax(0, 1fr))` };
            return (
              <section key={i} className="mb-9">
                {/* Covers stand on the plank (their feet sink into its top face). */}
                <div className="shelf-back z-[1] px-4 pt-6 sm:px-6">
                  <div className="-mb-[6px] grid items-end gap-5" style={cols}>
                    {row.map((b) => (
                      <BookCover key={b.id} book={b} voiced={!!voicedIds?.has(b.id)} />
                    ))}
                  </div>
                </div>
                <div className="shelf-plank" aria-hidden="true">
                  <PlankInk seed={i} />
                </div>
                <div className="mt-3 grid gap-5 px-4 sm:px-6" style={cols}>
                  {row.map((b) => (
                    <BookCaption key={b.id} book={b} onMenu={setMenu} />
                  ))}
                </div>
              </section>
            );
          })
        )}
      </main>

      <ImportPdfDialog file={pdf} onClose={() => setPdf(null)} />
      <AudioPanel open={audioOpen} onClose={() => setAudioOpen(false)} />
      <ThemePicker open={themeOpen} onClose={() => setThemeOpen(false)} />
      <BooksReadModal open={readOpen} onClose={() => setReadOpen(false)} />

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
            <Button
              variant="accent"
              icon={<IconCheck />}
              onClick={async () => {
                await logBookRead(menu);
                setMenu(null);
                setToast(`Logged “${menu.title}” in Books Read`);
              }}
            >
              Mark finished · log as read
            </Button>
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
          <span className="rounded-2xl bg-[#2b2016]/90 px-4 py-2 text-center text-sm text-[#faf4e6] shadow-xl">{toast}</span>
        </div>
      )}
    </div>
  );
}

/** "Continue Reading" hero: the most recently opened book, one tap to resume. */
function ContinueCard({ book, greenRoom }: { book: Book; greenRoom: boolean }) {
  const cover = useObjectURL(book.coverBlob);
  const progress = book.pageCount > 1 ? book.currentPage / (book.pageCount - 1) : 0;
  const open = () => navigate({ name: 'reader', bookId: book.id });
  return (
    <section className="paper-card glow-frame mb-6 mt-4 flex items-center gap-4 p-3 pr-4 sm:p-4" aria-label="Continue reading">
      <span className="bookplate-rule" aria-hidden="true" />
      {greenRoom ? (
        <>
          <MoonWindow className="absolute -right-3 -top-9 z-10 h-[66px] w-[74px] sm:-top-11 sm:h-[84px] sm:w-[96px]" />
          <KittenMittens className="absolute -bottom-2.5 right-2 z-10 h-[42px] w-[80px] sm:right-36 sm:h-[58px] sm:w-[110px]" />
        </>
      ) : (
        <>
          <IvyFlourish className="absolute -right-2 -top-6 h-[58px] w-[116px] sm:h-[68px] sm:w-[136px]" />
          <FernMushroomFlourish className="absolute -bottom-1 right-24 hidden h-[44px] w-[80px] sm:block" />
        </>
      )}
      <div className="relative shrink-0">
        {/* amber watercolor bloom behind the cover, like lantern light */}
        <span aria-hidden="true" className="pointer-events-none absolute -inset-4 rounded-full bg-[radial-gradient(closest-side,rgba(217,138,60,0.26),rgba(217,138,60,0))] [filter:url(#wash-bleed)]" />
        <button type="button" onClick={open} aria-label={`Resume ${book.title}`} className="relative block w-20 overflow-hidden rounded-r-md rounded-l-sm shadow-[4px_8px_16px_rgba(74,53,32,0.35)] sm:w-24" style={{ aspectRatio: String(Math.max(0.6, Math.min(1.5, book.aspectRatio))) }}>
          {cover && <img src={cover} alt="" className="h-full w-full object-cover" />}
          <span className="absolute bottom-1 left-1 rounded-full bg-black/70 px-1.5 text-[10px] font-semibold tabular-nums text-[#f3c98a]">p. {book.currentPage + 1}</span>
        </button>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-serif text-[11px] uppercase tracking-[0.2em] text-amber">Ex Libris · <span className="normal-case italic tracking-wide">Continue reading…</span></p>
        <h2 className="truncate font-serif text-xl text-parchment">{book.title}</h2>
        <p className="text-xs text-parchment-dim">Page {book.currentPage + 1} of {book.pageCount}</p>
        <ProgressBar value={progress} className="mt-2 max-w-xs" />
        <div className="mt-2.5 sm:hidden">
          <Button variant="primary" icon={<IconPlay size={16} />} onClick={open} className="!min-h-10">
            Resume
          </Button>
        </div>
      </div>
      <div className="hidden shrink-0 sm:block">
        <Button variant="primary" icon={<IconPlay size={18} />} onClick={open}>
          Resume
        </Button>
      </div>
    </section>
  );
}
