import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, dbState, deleteBook, resetLocalStorage, voicedBookIds, kvGet, kvSet, logBookRead } from '../db/db';
import type { Book } from '../db/types';
import { navigate } from '../lib/router';
import { useObjectURL } from '../lib/useObjectURL';
import { useViewport } from '../lib/useViewport';
import { useSize } from '../lib/useSize';
import { importZip } from '../db/zip';
import { SORTS, sortBooks, type ShelfSort } from '../lib/sortBooks';
import { patchBook } from '../db/safeBlobs';
import { KeepsakeSheet } from './KeepsakeSheet';
import { VideoExportModal } from './VideoExportModal';
import { ImportPdfDialog } from './ImportPdfDialog';
import { AudioPanel } from '../audio/AudioPanel';
import { useAudioState } from '../audio/engine';
import { Button, IconButton, ProgressBar, Sheet, Toggle } from './ui';
import { InkRule, PlankInk, TitleFlourish } from './Flourishes';
import { useTheme, type Theme } from '../lib/theme';
import { ThemePicker } from './ThemePicker';
import { CoverPicker } from './CoverPicker';
import { BooksReadModal, useBooksReadCount } from './BooksReadModal';
import { ShapedButton } from './ShapedButton';
import { ContinueDecor } from './ThemeFrames';
import { BuntingFilters, COVER_TILTS, ViaductShelf, deckOffset } from '../themes/circus/CircusFrames';
import { IconBooksRead, IconCamera, IconCheck, IconFilm, IconGrid, IconHeart, IconImage, IconMic, IconMoon, IconMore, IconMusic, IconPalette, IconPdf, IconPen, IconPlay, IconSettings, IconShare, IconTrash } from './Icons';

type Filter = 'all' | 'favorites' | 'bedtime' | 'voice';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All Books' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'bedtime', label: 'Bedtime' },
  { id: 'voice', label: 'Recorded Voice' },
];

function filterIcon(id: Filter, on: boolean) {
  if (id === 'favorites') return <IconHeart size={14} filled={on} className="-mt-0.5 mr-1 inline" />;
  if (id === 'bedtime') return <IconMoon size={14} className="-mt-0.5 mr-1 inline" />;
  if (id === 'voice') return <IconMic size={14} className="-mt-0.5 mr-1 inline" />;
  return null;
}

const isBedtime = (b: Book) => (b.tags ?? []).includes('bedtime');
const toggleFavorite = (b: Book) => patchBook(b.id, (cur) => ({ isFavorite: !cur.isFavorite }));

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
    <div className="book-caption flex min-h-[4.5rem] items-start gap-1">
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
  const voicedIds = useLiveQuery(() => voicedBookIds(), []);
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
  const [sort, setSortState] = useState<ShelfSort>('newest');
  useEffect(() => {
    void kvGet<ShelfSort>('shelfSort', 'newest').then(setSortState);
  }, []);
  const setSort = (s: ShelfSort) => {
    setSortState(s);
    void kvSet('shelfSort', s);
  };
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const books = useMemo(
    () =>
      sortBooks(
        (allBooks ?? []).filter((b) =>
          filter === 'favorites' ? b.isFavorite : filter === 'bedtime' ? isBedtime(b) : filter === 'voice' ? voicedIds?.has(b.id) : true,
        ),
        sort,
      ),
    [allBooks, filter, voicedIds, sort],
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
  const circus = theme === 'circus';
  const [themeOpen, setThemeOpen] = useState(false);
  const [readOpen, setReadOpen] = useState(false);
  const [coverFor, setCoverFor] = useState<Book | null>(null);
  const readCount = useBooksReadCount();
  const audio = useAudioState();
  const playing = Object.values(audio.active).some(Boolean);

  // Group books into shelves of N for the plank look.
  // Count by the shelf's own width: the painted rooms keep it narrower than the screen.
  const vp = useViewport();
  const [caseRef, { w: caseW }] = useSize<HTMLDivElement>();
  const shelfW = caseW || vp.w - 32;
  const perShelf = shelfW >= 990 ? 5 : shelfW >= 600 ? 4 : shelfW >= 390 ? 3 : 2;
  const shelves: Book[][] = [];
  books.forEach((b, i) => {
    if (i % perShelf === 0) shelves.push([]);
    shelves[shelves.length - 1].push(b);
  });

  return (
    <div className="h-dvh-full storybook-bg overflow-x-hidden overflow-y-auto overscroll-contain">
      <header className="app-header sticky top-0 z-20 bg-espresso/85 pt-safe backdrop-blur-md">
        <div className="px-safe art-gutter mx-auto flex max-w-6xl items-center gap-2 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <img src="/icons/icon-192.png" alt="" width={40} height={40} className="h-10 w-10 rounded-xl lantern-glow" />
            <div className="relative min-w-0 pb-2">
              <h1 className="font-serif text-2xl tracking-tight text-parchment">Paper Lantern</h1>
              <TitleFlourish className="absolute -bottom-1.5 left-0 h-[22px] w-[calc(100%+3.25rem)] max-w-[60vw]" />
            </div>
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
        <div className="px-safe art-gutter mx-auto flex max-w-6xl flex-wrap items-start gap-2.5 pb-4 pt-1 sm:gap-3">
          <ShapedButton kind="import" fallback="primary" icon={<IconPdf size={20} />} onClick={() => fileRef.current?.click()} disabled={importing} className="flex-1 sm:flex-none">
            {importing ? 'Importing…' : 'Import'}
          </ShapedButton>
          <ShapedButton kind="scan" fallback="accent" icon={<IconCamera size={20} />} onClick={() => navigate({ name: 'scanner' })} className="flex-1 sm:flex-none">
            Scan Book
          </ShapedButton>
          <ShapedButton kind="booksRead" icon={<IconBooksRead size={20} />} onClick={() => setReadOpen(true)} aria-label={`Books Read: ${readCount}`} className="shrink-0">
            <span className="hidden sm:inline">Books Read ·</span>
            <span className="tabular-nums">{readCount}</span>
          </ShapedButton>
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
        <div className="ink-rule-line px-safe art-gutter mx-auto max-w-6xl">
          <InkRule />
        </div>
      </header>

      <main className="px-safe art-gutter mx-auto max-w-6xl pb-safe pt-4">
        {resume && filter === 'all' && <ContinueCard book={resume} theme={theme} />}
        {!!allBooks?.length &&
          (circus ? (
            <BuntingFilters items={FILTERS} value={filter} onChange={setFilter} icon={filterIcon} />
          ) : (
            <div className="filter-bar paper-card mb-6 p-1.5">
              <div className="filter-row relative flex gap-2 overflow-x-auto p-0.5" role="radiogroup" aria-label="Show">
                {FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="radio"
                    aria-checked={filter === f.id}
                    onClick={() => setFilter(f.id)}
                    className={`filter-tab tap shrink-0 rounded-full px-4 text-sm ${filter === f.id ? 'wash-primary font-semibold' : 'wash-soft'}`}
                  >
                    {filterIcon(f.id, filter === f.id)}
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        {(allBooks?.length ?? 0) > 1 && (
          <div className="-mt-3 mb-4 flex justify-end">
            <label className="paper-card flex items-center gap-2 !rounded-full py-1 pl-4 pr-2 text-sm text-parchment">
              Sort by
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as ShelfSort)}
                className="tap rounded-full bg-transparent px-1 font-semibold text-parchment"
              >
                {SORTS.map((o) => (
                  <option key={o.id} value={o.id} className="bg-walnut text-parchment">
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        {allBooks === undefined ? (
          <LanternWaiting />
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
          <div ref={caseRef} className="bookcase">
            {shelves.map((row, i) => {
              const cols = { gridTemplateColumns: `repeat(${perShelf}, minmax(0, 1fr))` };
              return (
                <section key={i} className="mb-9">
                  {/* Covers stand on the plank (their feet sink into its top face). */}
                  <div className="shelf-back z-[1] px-4 pt-6 sm:px-6">
                    <div className={`${circus ? '' : '-mb-[6px]'} grid items-end gap-5`} style={cols}>
                      {row.map((b, j) => (
                        <div
                          key={b.id}
                          // At the circus each cover stands on the S-bent viaduct deck, at a playful tilt.
                          style={circus ? { transform: `translateY(${(deckOffset((j + 0.5) / perShelf) + 2).toFixed(1)}px) rotate(${COVER_TILTS[(i + j) % COVER_TILTS.length]}deg)`, transformOrigin: '50% 100%' } : undefined}
                        >
                          <BookCover book={b} voiced={!!voicedIds?.has(b.id)} />
                        </div>
                      ))}
                    </div>
                  </div>
                  {circus ? (
                    <ViaductShelf />
                  ) : (
                    <div className="shelf-plank" aria-hidden="true">
                      <PlankInk seed={i} />
                    </div>
                  )}
                  <div className="mt-3 grid gap-5 px-4 sm:px-6" style={cols}>
                    {row.map((b) => (
                      <BookCaption key={b.id} book={b} onMenu={setMenu} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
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
                void patchBook(menu.id, { tags: on ? [...new Set([...(menu.tags ?? []), 'bedtime'])] : (menu.tags ?? []).filter((t) => t !== 'bedtime') })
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
            <Button
              icon={<IconImage />}
              onClick={() => {
                setCoverFor(menu);
                setMenu(null);
              }}
            >
              Change cover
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

      <CoverPicker
        book={coverFor}
        open={!!coverFor}
        onClose={() => setCoverFor(null)}
        onDone={(msg) => {
          setCoverFor(null);
          setToast(msg);
        }}
      />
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
function ContinueCard({ book, theme }: { book: Book; theme: Theme }) {
  const cover = useObjectURL(book.coverBlob);
  const progress = book.pageCount > 1 ? book.currentPage / (book.pageCount - 1) : 0;
  const open = () => navigate({ name: 'reader', bookId: book.id });
  return (
    <section className="continue-card paper-card glow-frame mb-6 mt-4 flex items-center gap-4 p-3 pr-4 sm:p-4" aria-label="Continue reading">
      <span className="bookplate-rule" aria-hidden="true" />
      <ContinueDecor theme={theme} />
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
        <div className="mt-3 sm:hidden">
          <ShapedButton kind="resume" fallback="primary" icon={<IconPlay size={16} />} onClick={open}>
            Resume
          </ShapedButton>
        </div>
      </div>
      <div className="relative hidden shrink-0 sm:block">
        <ShapedButton kind="resume" fallback="primary" icon={<IconPlay size={18} />} onClick={open}>
          Resume
        </ShapedButton>
      </div>
    </section>
  );
}

/** "Lighting the lantern…", plus the real reason and a retry if the on-device storage won't open. */
function LanternWaiting() {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setStuck(true), 12000);
    return () => window.clearTimeout(t);
  }, []);
  if (!stuck) return <p className="py-20 text-center text-parchment-dim">Lighting the lantern…</p>;
  return (
    <div className="mx-auto max-w-sm py-16 text-center">
      <p className="font-serif text-xl text-parchment">Paper Lantern can’t reach this phone’s storage</p>
      <p className="mt-2 text-sm text-parchment-dim">
        Try closing every Safari tab and opening it again, and make sure you’re not in a Private tab or an in-app browser. If it keeps happening, send a screenshot of this screen.
      </p>
      <p className="mt-3 break-words text-xs text-parchment-dim">{dbState.problem ?? 'No error was reported'}</p>
      <button type="button" className="tap wash-primary mt-4 rounded-full px-5 font-semibold" onClick={() => location.reload()}>
        Try again
      </button>
      <button
        type="button"
        className="tap mt-3 block w-full text-sm text-parchment-dim underline"
        onClick={() => {
          if (confirm('Erase Paper Lantern’s storage on this phone and start fresh? Books saved only on this phone will be lost; books in a shared library come back when you join it again.')) void resetLocalStorage();
        }}
      >
        Reset storage on this phone
      </button>
    </div>
  );
}
