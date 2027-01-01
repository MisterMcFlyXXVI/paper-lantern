import { useEffect, useRef, useState } from 'react';
import type { Page } from '../db/types';
import { setPageCrop } from '../db/pages';
import { detectBorders, type Rect } from '../lib/borders';
import { useObjectURL } from '../lib/useObjectURL';
import { clamp } from '../lib/image';
import { Button, Sheet } from '../components/ui';
import { IconBack, IconNext, IconWand } from '../components/Icons';

type Edge = 'top' | 'bottom' | 'left' | 'right';
const FULL: Rect = { x: 0, y: 0, w: 1, h: 1 };
/** The smallest part of a page that can be kept, per direction. */
const MIN = 0.15;

function drag(r: Rect, edge: Edge, px: number, py: number): Rect {
  const right = r.x + r.w, bottom = r.y + r.h;
  if (edge === 'left') {
    const x = clamp(px, 0, right - MIN);
    return { ...r, x, w: right - x };
  }
  if (edge === 'top') {
    const y = clamp(py, 0, bottom - MIN);
    return { ...r, y, h: bottom - y };
  }
  if (edge === 'right') return { ...r, w: clamp(px, r.x + MIN, 1) - r.x };
  return { ...r, h: clamp(py, r.y + MIN, 1) - r.y };
}

/**
 * Look over each page's crop and fix it by dragging the four edges. Nothing is
 * cut from the stored picture, so any crop can be undone.
 */
export function CropCheck({
  pages,
  start,
  auto,
  open,
  onClose,
  onSaved,
}: {
  /** The stored (uncropped) pages. */
  pages: Page[];
  start: number;
  /** The book's margin trim is set to Auto. */
  auto: boolean;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [ix, setIx] = useState(start);
  useEffect(() => {
    if (open) setIx(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const page = pages[clamp(ix, 0, pages.length - 1)];
  const url = useObjectURL(open ? page?.imageBlob : undefined);
  const frame = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<Rect>(FULL);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef<Edge | null>(null);
  /** Set once the person moves something, so a slow detection never overrides it. */
  const touched = useRef(false);

  useEffect(() => {
    if (!open || !page) return;
    let alive = true;
    touched.current = false;
    setNote('');
    setRect(page.crop ?? FULL);
    if (page.crop === undefined && auto)
      void detectBorders(page.imageBlob)
        .then((r) => alive && !touched.current && r && setRect(r))
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, [open, page, auto]);

  if (!page) return null;

  const change = (r: Rect) => {
    touched.current = true;
    setRect(r);
    setNote('');
  };
  const move = (e: React.PointerEvent) => {
    const box = frame.current?.getBoundingClientRect();
    if (!active.current || !box) return;
    change(drag(rect, active.current, (e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height));
  };
  const autoDetect = async () => {
    const found = await detectBorders(page.imageBlob).catch(() => null);
    change(found ?? FULL);
    setNote(found ? 'Borders found. Adjust if needed, then save.' : 'No plain border found. Drag the edges yourself.');
  };
  const save = async (crop: Page['crop']) => {
    setBusy(true);
    try {
      await setPageCrop(page.id, crop);
      setNote('Saved');
      onSaved();
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const whole = rect.x < 0.002 && rect.y < 0.002 && rect.w > 0.996 && rect.h > 0.996;

  const pct = (v: number) => `${v * 100}%`;
  const handles: { edge: Edge; left: number; top: number }[] = [
    { edge: 'top', left: rect.x + rect.w / 2, top: rect.y },
    { edge: 'bottom', left: rect.x + rect.w / 2, top: rect.y + rect.h },
    { edge: 'left', left: rect.x, top: rect.y + rect.h / 2 },
    { edge: 'right', left: rect.x + rect.w, top: rect.y + rect.h / 2 },
  ];

  return (
    <Sheet open={open} onClose={onClose} title="Check page crop">
      <div className="grid gap-3 text-sm text-parchment">
        <p className="text-parchment-dim">Drag the round handles so the box holds just the page, then save.</p>
        <div className="flex justify-center px-5 py-4">
          <div
            ref={frame}
            className="relative"
            style={{ width: `min(100%, ${((46 * page.width) / page.height).toFixed(1)}dvh)`, aspectRatio: `${page.width} / ${page.height}`, touchAction: 'none' }}
          >
            {url && <img src={url} alt={`Page ${ix + 1}`} draggable={false} className="h-full w-full" />}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <div
                className="absolute border-2 border-amber shadow-[0_0_0_9999px_rgba(0,0,0,0.6)]"
                style={{ left: pct(rect.x), top: pct(rect.y), width: pct(rect.w), height: pct(rect.h) }}
              />
            </div>
            {handles.map((h) => (
              <div
                key={h.edge}
                role="slider"
                aria-label={`${h.edge} edge`}
                aria-valuenow={Math.round((h.edge === 'top' || h.edge === 'bottom' ? h.top : h.left) * 100)}
                tabIndex={0}
                className="absolute grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center"
                style={{ left: pct(h.left), top: pct(h.top), touchAction: 'none' }}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  active.current = h.edge;
                }}
                onPointerMove={move}
                onPointerUp={() => (active.current = null)}
                onPointerCancel={() => (active.current = null)}
              >
                <span className="h-5 w-5 rounded-full border-[3px] border-amber bg-black/60" />
              </div>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between">
          <Button icon={<IconBack size={16} />} onClick={() => setIx(ix - 1)} disabled={ix <= 0} aria-label="Previous page">
            Prev
          </Button>
          <span className="tabular-nums">
            Page {ix + 1} of {pages.length}
          </span>
          <Button icon={<IconNext size={16} />} onClick={() => setIx(ix + 1)} disabled={ix >= pages.length - 1} aria-label="Next page">
            Next
          </Button>
        </div>
        <p role="status" className="min-h-5 text-center text-amber">{note}</p>
        <Button variant="primary" onClick={() => void save(whole ? null : { ...rect })} disabled={busy}>
          Save this page
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button icon={<IconWand size={16} />} onClick={() => void autoDetect()}>
            Auto-detect
          </Button>
          <Button onClick={() => change(FULL)}>Whole page</Button>
        </div>
        {page.crop !== undefined && (
          <Button onClick={() => { void save(undefined); }} disabled={busy}>
            Remove my crop for this page
          </Button>
        )}
      </div>
    </Sheet>
  );
}
