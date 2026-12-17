import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getPages, getVoiceOvers } from '../db/db';
import { deletePage, movePage } from '../db/pages';
import type { Page } from '../db/types';
import { navigate } from '../lib/router';
import { useThumbURL } from '../lib/thumbs';
import { BookplateEditor } from './BookplateEditor';
import { Button, IconButton, Sheet } from './ui';
import { IconBack, IconCamera, IconCheck, IconGrip, IconMic, IconMore, IconNext, IconPen, IconTrash } from './Icons';

interface Drag {
  id: string;
  pointerId: number;
  x: number;
  y: number;
  /** Offset of the pointer inside the tile, so the ghost doesn't jump. */
  ox: number;
  oy: number;
  w: number;
  h: number;
  target: number;
}

/**
 * "Edit Pages": every page of a book in a thumbnail grid. Reorder with the arrows
 * or by dragging the grip (works with fingers, mouse and pen), delete stray shots,
 * or re-scan a single page. Changes are saved immediately.
 */
export function PageManager({ bookId }: { bookId: string }) {
  const book = useLiveQuery(() => db.books.get(bookId), [bookId]);
  const pages = useLiveQuery(() => getPages(bookId), [bookId]);
  const voices = useLiveQuery(() => getVoiceOvers(bookId), [bookId]);
  const voiced = useMemo(() => new Set((voices ?? []).map((v) => v.pageIndex)), [voices]);
  const [menu, setMenu] = useState<Page | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [plateOpen, setPlateOpen] = useState(false);
  const tiles = useRef(new Map<string, HTMLElement>());
  const noteT = useRef(0);

  const flash = (msg: string) => {
    setNote(msg);
    window.clearTimeout(noteT.current);
    noteT.current = window.setTimeout(() => setNote(null), 2200);
  };
  useEffect(() => () => window.clearTimeout(noteT.current), []);

  const run = async (fn: () => Promise<void>, msg?: string) => {
    setBusy(true);
    try {
      await fn();
      if (msg) flash(msg);
    } catch (e) {
      flash((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // While dragging, show the page in its would-be position.
  const shown = useMemo(() => {
    if (!pages) return [];
    if (!drag) return pages;
    const rest = pages.filter((p) => p.id !== drag.id);
    const moving = pages.find((p) => p.id === drag.id)!;
    rest.splice(drag.target, 0, moving);
    return rest;
  }, [pages, drag]);

  if (book === null) {
    return (
      <div className="grid h-dvh-full place-items-center text-parchment-dim">
        <button className="tap text-amber" onClick={() => navigate({ name: 'shelf' })}>This book isn’t on your shelf — back to the shelf</button>
      </div>
    );
  }

  const targetAt = (x: number, y: number, id: string) => {
    // Nearest tile centre (excluding the one being dragged) decides the slot.
    let best = 0;
    let bestD = Infinity;
    const order = (pages ?? []).filter((p) => p.id !== id);
    order.forEach((p, i) => {
      const el = tiles.current.get(p.id);
      if (!el) return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const d = Math.hypot(x - cx, (y - cy) * 1.4);
      if (d < bestD) {
        bestD = d;
        best = x > cx ? i + 1 : i;
      }
    });
    return best;
  };

  const startDrag = (e: React.PointerEvent, p: Page) => {
    if (busy) return;
    const el = tiles.current.get(p.id);
    if (!el) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const r = el.getBoundingClientRect();
    setDrag({ id: p.id, pointerId: e.pointerId, x: e.clientX, y: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top, w: r.width, h: r.height, target: p.pageIndex });
  };
  const moveDrag = (e: React.PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    setDrag({ ...drag, x: e.clientX, y: e.clientY, target: targetAt(e.clientX, e.clientY, drag.id) });
  };
  const endDrag = (e: React.PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const { id, target } = drag;
    setDrag(null);
    const from = pages?.find((p) => p.id === id)?.pageIndex;
    if (from !== undefined && from !== target) void run(() => movePage(bookId, id, target), `Moved to position ${target + 1}`);
  };

  const dragged = drag ? pages?.find((p) => p.id === drag.id) : null;
  const n = pages?.length ?? 0;

  return (
    <div className="h-dvh-full storybook-bg flex flex-col">
      <header className="app-header px-safe flex items-center gap-2 pt-safe pb-1">
        <IconButton label="Back to the book" onClick={() => navigate({ name: 'reader', bookId }, true)}>
          <IconBack />
        </IconButton>
        <div className="min-w-0 flex-1">
          <h1 className="font-serif text-xl leading-tight">Edit Pages</h1>
          <p className="truncate text-xs text-parchment-dim">{book?.title}</p>
        </div>
        <Button variant="primary" icon={<IconCheck size={18} />} onClick={() => navigate({ name: 'reader', bookId }, true)}>
          Done
        </Button>
      </header>
      <p className="px-safe pb-2 text-sm text-parchment-dim">
        Drag the <IconGrip size={14} className="inline -mt-0.5" /> grip or use the arrows to reorder. Tap <IconMore size={14} className="inline -mt-0.5" /> to re-scan or delete a page.
      </p>

      <main className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-safe">
        <div className="px-safe grid gap-3 pb-6" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(150px, 44vw), 1fr))' }}>
          <button
            type="button"
            onClick={() => setPlateOpen(true)}
            className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-amber/40 p-3 text-center text-amber active:bg-amber/10"
          >
            <IconPen />
            <span className="font-serif text-base">{book?.bookplate ? 'Edit bookplate' : 'Add an “Ex Libris” bookplate'}</span>
            <span className="text-xs text-parchment-dim">A dedication page with a handwritten signature</span>
          </button>
          {shown.map((p, i) => (
            <Tile
              key={p.id}
              page={p}
              index={i}
              count={n}
              voiced={voiced.has(p.pageIndex)}
              dragging={drag?.id === p.id}
              busy={busy}
              register={(el) => (el ? tiles.current.set(p.id, el) : tiles.current.delete(p.id))}
              onMove={(to) => void run(() => movePage(bookId, p.id, to), `Moved to position ${to + 1}`)}
              onMenu={() => setMenu(p)}
              onGrip={(e) => startDrag(e, p)}
              onGripMove={moveDrag}
              onGripUp={endDrag}
            />
          ))}
        </div>
      </main>

      {drag && dragged && <Ghost page={dragged} drag={drag} />}

      {note && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center pb-safe" role="status">
          <span className="rounded-full bg-[#2b2016]/90 px-4 py-2 text-sm text-[#faf4e6] shadow-xl">{note}</span>
        </div>
      )}

      <Sheet open={!!menu} onClose={() => setMenu(null)} title={menu ? (menu.kind === 'bookplate' ? 'Bookplate page' : `Page ${menu.pageIndex + 1}`) : ''}>
        {menu && (
          <div className="grid gap-2">
            {menu.kind === 'bookplate' ? (
              <Button icon={<IconPen />} onClick={() => { setMenu(null); setPlateOpen(true); }}>
                Edit bookplate
              </Button>
            ) : (
              <Button icon={<IconCamera />} onClick={() => navigate({ name: 'rescan', bookId, pageId: menu.id })}>
                Re-scan or replace this page
              </Button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button disabled={busy || menu.pageIndex === 0} onClick={() => { const m = menu; setMenu(null); void run(() => movePage(bookId, m.id, 0), 'Moved to the start'); }}>
                Move to start
              </Button>
              <Button disabled={busy || menu.pageIndex === n - 1} onClick={() => { const m = menu; setMenu(null); void run(() => movePage(bookId, m.id, n - 1), 'Moved to the end'); }}>
                Move to end
              </Button>
            </div>
            <Button
              variant="danger"
              icon={<IconTrash />}
              disabled={busy || n <= 1}
              onClick={() => {
                const m = menu;
                const what = m.kind === 'bookplate' ? 'the bookplate page' : `page ${m.pageIndex + 1}`;
                const voiceNote = voiced.has(m.pageIndex) ? ' Its recorded narration will be deleted too.' : '';
                if (!confirm(`Delete ${what}?${voiceNote} This can’t be undone.`)) return;
                setMenu(null);
                void run(() => deletePage(bookId, m.id), m.kind === 'bookplate' ? 'Bookplate removed' : 'Page deleted');
              }}
            >
              Delete page
            </Button>
            {n <= 1 && <p className="text-xs text-parchment-dim">A book needs at least one page.</p>}
          </div>
        )}
      </Sheet>

      {book && <BookplateEditor book={book} open={plateOpen} onClose={() => setPlateOpen(false)} onSaved={flash} />}
    </div>
  );
}

function Tile({
  page,
  index,
  count,
  voiced,
  dragging,
  busy,
  register,
  onMove,
  onMenu,
  onGrip,
  onGripMove,
  onGripUp,
}: {
  page: Page;
  index: number;
  count: number;
  voiced: boolean;
  dragging: boolean;
  busy: boolean;
  register: (el: HTMLElement | null) => void;
  onMove: (to: number) => void;
  onMenu: () => void;
  onGrip: (e: React.PointerEvent) => void;
  onGripMove: (e: React.PointerEvent) => void;
  onGripUp: (e: React.PointerEvent) => void;
}) {
  const url = useThumbURL(page.imageBlob);
  return (
    <div
      ref={register}
      className={`flex flex-col rounded-2xl bg-walnut-2 p-2 shadow-lg ring-1 ring-line transition-opacity ${dragging ? 'opacity-30 ring-2 ring-amber' : ''}`}
    >
      <div className="relative grid place-items-center overflow-hidden rounded-lg bg-inset" style={{ aspectRatio: '3 / 4' }}>
        {url ? (
          <img src={url} alt={`Page ${index + 1}`} draggable={false} className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="text-xs text-parchment-dim">…</span>
        )}
        <span className="absolute left-1.5 top-1.5 rounded-full bg-black/70 px-2 py-0.5 text-xs font-semibold tabular-nums text-[#faf4e6]">{index + 1}</span>
        <div className="absolute right-1.5 top-1.5 flex gap-1">
          {page.kind === 'bookplate' && <span className="rounded-full bg-amber/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-on-accent">Bookplate</span>}
          {voiced && (
            <span className="grid h-6 w-6 place-items-center rounded-full bg-amber text-on-accent" title="Has recorded narration" aria-label="Has recorded narration">
              <IconMic size={14} />
            </span>
          )}
        </div>
      </div>
      <div className="mt-1.5 flex items-center justify-between">
        <IconButton label={`Move page ${index + 1} earlier`} disabled={busy || index === 0} onClick={() => onMove(index - 1)}>
          <IconBack size={20} />
        </IconButton>
        <button
          type="button"
          aria-label={`Drag to reorder page ${index + 1}`}
          title="Drag to reorder"
          className="tap grid cursor-grab place-items-center rounded-full text-parchment-dim active:cursor-grabbing active:bg-hover"
          style={{ touchAction: 'none' }}
          onPointerDown={onGrip}
          onPointerMove={onGripMove}
          onPointerUp={onGripUp}
          onPointerCancel={onGripUp}
        >
          <IconGrip size={20} />
        </button>
        <IconButton label={`Options for page ${index + 1}`} onClick={onMenu}>
          <IconMore size={20} />
        </IconButton>
        <IconButton label={`Move page ${index + 1} later`} disabled={busy || index === count - 1} onClick={() => onMove(index + 1)}>
          <IconNext size={20} />
        </IconButton>
      </div>
    </div>
  );
}

function Ghost({ page, drag }: { page: Page; drag: Drag }) {
  const url = useThumbURL(page.imageBlob);
  return (
    <div
      className="pointer-events-none fixed z-50 rounded-2xl bg-walnut-2 p-2 shadow-[0_20px_50px_rgba(0,0,0,0.7)] ring-2 ring-amber"
      style={{ left: drag.x - drag.ox, top: drag.y - drag.oy, width: drag.w, transform: 'rotate(-2deg) scale(1.04)' }}
    >
      <div className="grid place-items-center overflow-hidden rounded-lg bg-inset" style={{ aspectRatio: '3 / 4' }}>
        {url && <img src={url} alt="" className="max-h-full max-w-full object-contain" />}
      </div>
      <p className="mt-1 text-center text-xs text-amber">Drop at position {drag.target + 1}</p>
    </div>
  );
}
