/**
 * High-resolution Spyglass loupe.
 *
 * - Backed by offscreen full-resolution source canvases (≤3072px for PDFs, native
 *   resolution for scans), decoded from the stored page blobs — never a CSS upscale.
 * - The lens is its own <canvas> (DPR capped at 2) that samples the source with
 *   drawImage + imageSmoothingQuality='high'.
 * - Unified Pointer Events with touch-action:none and pointer capture; touch input
 *   lifts the lens ~36px above the finger, mouse/pen keep it centred.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Page } from '../db/types';
import { cappedDPR, clamp, closeSource, loadBitmap, makeCanvas, releaseCanvas, sourceSize } from '../lib/image';
import { IconBack, IconClose, IconLantern, IconNext } from '../components/Icons';
import { kvGet, kvSet } from '../db/db';

export interface SpyTarget {
  page: Page;
  getEl: () => HTMLElement | null;
}

export type SpyMag = 2 | 3 | 4;
export type SpySize = 160 | 220 | 300 | 380;
const SIZES: { v: SpySize; label: string; name: string }[] = [
  { v: 160, label: 'M', name: 'Medium' },
  { v: 220, label: 'L', name: 'Large' },
  { v: 300, label: 'XL', name: 'Extra large' },
  { v: 380, label: 'XXL', name: 'Huge' },
];

const TOUCH_OFFSET = 36;

/** LRU of decoded high-res page canvases (2 entries is enough for a spread). */
class SourceCache {
  private map = new Map<string, HTMLCanvasElement>();
  private loading = new Map<string, Promise<HTMLCanvasElement>>();
  constructor(private max = 3) {}

  get(id: string) {
    return this.map.get(id);
  }

  async load(page: Page): Promise<HTMLCanvasElement> {
    const hit = this.map.get(page.id);
    if (hit) return hit;
    const inflight = this.loading.get(page.id);
    if (inflight) return inflight;
    const p = (async () => {
      const bmp = await loadBitmap(page.imageBlob);
      const { w, h } = sourceSize(bmp);
      const c = makeCanvas(w, h);
      c.getContext('2d')!.drawImage(bmp, 0, 0);
      closeSource(bmp);
      this.map.set(page.id, c);
      while (this.map.size > this.max) {
        const [k, v] = this.map.entries().next().value as [string, HTMLCanvasElement];
        releaseCanvas(v);
        this.map.delete(k);
      }
      return c;
    })().finally(() => this.loading.delete(page.id));
    this.loading.set(page.id, p);
    return p;
  }

  clear() {
    for (const c of this.map.values()) releaseCanvas(c);
    this.map.clear();
  }
}

export function Spyglass({
  targets,
  onClose,
  redrawKey,
}: {
  targets: SpyTarget[];
  onClose: () => void;
  /** Changes whenever page layout/zoom changes so the lens re-samples. */
  redrawKey: string;
}) {
  const [mag, setMag] = useState<SpyMag>(3);
  const [sizeSetting, setSizeState] = useState<SpySize>(160);
  useEffect(() => {
    void kvGet<SpySize>('spyglassSize', 160).then((v) => SIZES.some((s) => s.v === v) && setSizeState(v));
  }, []);
  const setSize = (v: SpySize) => {
    setSizeState(v);
    void kvSet('spyglassSize', v);
  };
  // Never let the lens outgrow the screen (small phones in portrait).
  const [vmin, setVmin] = useState(() => Math.min(window.innerWidth, window.innerHeight));
  useEffect(() => {
    const on = () => setVmin(Math.min(window.innerWidth, window.innerHeight));
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  const size = Math.round(Math.min(sizeSetting, vmin * 0.85));
  const sizeInfo = SIZES.find((s) => s.v === sizeSetting) ?? SIZES[0];
  const [spotlight, setSpotlight] = useState(false);
  // Controls tucked into the edge tab? Remembered between sessions.
  const [docked, setDockedState] = useState(false);
  useEffect(() => {
    void kvGet('spyglassDocked', false).then(setDockedState);
  }, []);
  const setDocked = (v: boolean) => {
    setDockedState(v);
    void kvSet('spyglassDocked', v);
  };
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [, setLoaded] = useState(0);
  const lensRef = useRef<HTMLCanvasElement>(null);
  const cache = useRef(new SourceCache());
  const raf = useRef(0);
  const dragging = useRef<number | null>(null);

  // Decode high-res sources for visible pages.
  useEffect(() => {
    let alive = true;
    for (const t of targets) {
      if (!cache.current.get(t.page.id)) {
        cache.current.load(t.page).then(() => alive && setLoaded((n) => n + 1)).catch(() => {});
      }
    }
    return () => {
      alive = false;
    };
  }, [targets]);

  useEffect(() => () => cache.current.clear(), []);

  /** Union of visible page rects in viewport coords (for clamping). */
  const pageBounds = useCallback(() => {
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (const tg of targets) {
      const rc = tg.getEl()?.getBoundingClientRect();
      if (!rc || !rc.width) continue;
      l = Math.min(l, rc.left); t = Math.min(t, rc.top);
      r = Math.max(r, rc.right); b = Math.max(b, rc.bottom);
    }
    const vw = window.innerWidth, vh = window.innerHeight;
    if (!isFinite(l)) return { l: 0, t: 0, r: vw, b: vh };
    return { l: Math.max(l, 0), t: Math.max(t, 0), r: Math.min(r, vw), b: Math.min(b, vh) };
  }, [targets]);

  const clampPos = useCallback(
    (x: number, y: number) => {
      const bd = pageBounds();
      return { x: clamp(x, bd.l, bd.r), y: clamp(y, bd.t, bd.b) };
    },
    [pageBounds],
  );

  // Start in the middle of the page.
  useLayoutEffect(() => {
    if (pos) return;
    const bd = pageBounds();
    setPos({ x: (bd.l + bd.r) / 2, y: (bd.t + bd.b) / 2 });
  }, [pos, pageBounds]);

  // Keep the lens on the page when layout changes (rotation, page turn, zoom).
  useEffect(() => {
    if (pos) setPos((p) => (p ? clampPos(p.x, p.y) : p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [redrawKey]);

  const draw = useCallback(() => {
    const lens = lensRef.current;
    if (!lens || !pos) return;
    const dpr = cappedDPR();
    const px = Math.round(size * dpr);
    if (lens.width !== px) {
      lens.width = px;
      lens.height = px;
    }
    const ctx = lens.getContext('2d')!;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, px, px);
    ctx.beginPath();
    ctx.arc(px / 2, px / 2, px / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#141210';
    ctx.fillRect(0, 0, px, px);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Region of the on-screen page (CSS px) visible in the lens.
    const region = size / mag;
    const rx0 = pos.x - region / 2;
    const ry0 = pos.y - region / 2;
    const k = px / region; // lens device px per screen CSS px

    for (const t of targets) {
      const el = t.getEl();
      const rc = el?.getBoundingClientRect();
      if (!rc || !rc.width) continue;
      // Clip region to this page's on-screen rect.
      const ix0 = Math.max(rx0, rc.left);
      const iy0 = Math.max(ry0, rc.top);
      const ix1 = Math.min(rx0 + region, rc.right);
      const iy1 = Math.min(ry0 + region, rc.bottom);
      if (ix1 <= ix0 || iy1 <= iy0) continue;
      const src = cache.current.get(t.page.id);
      const dx = (ix0 - rx0) * k;
      const dy = (iy0 - ry0) * k;
      const dw = (ix1 - ix0) * k;
      const dh = (iy1 - iy0) * k;
      if (src) {
        const sx = ((ix0 - rc.left) / rc.width) * src.width;
        const sy = ((iy0 - rc.top) / rc.height) * src.height;
        const sw = ((ix1 - ix0) / rc.width) * src.width;
        const sh = ((iy1 - iy0) / rc.height) * src.height;
        ctx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
      } else if (el instanceof HTMLImageElement && el.complete && el.naturalWidth) {
        // Brief fallback while the high-res source decodes.
        const iw = el.naturalWidth, ih = el.naturalHeight;
        ctx.drawImage(el, ((ix0 - rc.left) / rc.width) * iw, ((iy0 - rc.top) / rc.height) * ih, ((ix1 - ix0) / rc.width) * iw, ((iy1 - iy0) / rc.height) * ih, dx, dy, dw, dh);
      }
    }

    // Inner glass vignette + soft highlight.
    const r = px / 2;
    const vg = ctx.createRadialGradient(r, r, r * 0.62, r, r, r);
    vg.addColorStop(0, 'rgba(20,18,16,0)');
    vg.addColorStop(1, 'rgba(20,18,16,0.38)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, px, px);
    const hl = ctx.createRadialGradient(r * 0.62, r * 0.45, 0, r * 0.62, r * 0.45, r * 0.75);
    hl.addColorStop(0, 'rgba(255,244,224,0.16)');
    hl.addColorStop(1, 'rgba(255,244,224,0)');
    ctx.fillStyle = hl;
    ctx.fillRect(0, 0, px, px);
    ctx.restore();
  }, [pos, size, mag, targets]);

  // Coalesce redraws into one per frame.
  useEffect(() => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf.current);
  });

  useEffect(() => {
    const on = () => setPos((p) => (p ? clampPos(p.x, p.y) : p));
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [clampPos]);

  const fromEvent = (e: React.PointerEvent) => {
    const off = e.pointerType === 'touch' ? TOUCH_OFFSET : 0;
    return clampPos(e.clientX, e.clientY - off);
  };

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    dragging.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setPos(fromEvent(e));
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging.current !== e.pointerId) return;
    e.preventDefault();
    setPos(fromEvent(e));
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging.current !== e.pointerId) return;
    dragging.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
  };

  return (
    <>
      {/* Drag surface: covers the stage, swallows swipes so pages can't turn by accident. */}
      <div
        className="absolute inset-0 z-20 cursor-crosshair"
        style={{ touchAction: 'none' }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />

      {spotlight && pos && (
        <div
          className="pointer-events-none fixed inset-0 z-20 transition-[background] duration-75"
          style={{
            background: `radial-gradient(circle at ${pos.x}px ${pos.y}px, rgba(10,8,6,0) ${size / 2 + 4}px, rgba(10,8,6,0.62) ${size / 2 + 70}px)`,
          }}
        />
      )}

      {pos && (
        <div
          className="pointer-events-none fixed z-30 rounded-full"
          style={{
            left: pos.x - size / 2,
            top: pos.y - size / 2,
            width: size,
            height: size,
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.65), 0 0 0 3px #E89B3C, 0 0 22px rgba(232,155,60,0.35)',
            touchAction: 'none',
          }}
        >
          <canvas ref={lensRef} className="block h-full w-full rounded-full" style={{ width: size, height: size }} />
          <div
            className="absolute inset-0 rounded-full"
            style={{ boxShadow: 'inset 0 0 0 1px rgba(255,236,200,0.35), inset 0 -6px 14px rgba(0,0,0,0.25)' }}
          />
        </div>
      )}

      {/* Control bar docked to the right edge, kept between the top and bottom bars.
          The arrow at its top tucks it away into a small tab showing the zoom level. */}
      <div
        className="pointer-events-none fixed right-0 z-40 flex flex-col justify-center"
        style={{
          top: 'calc(env(safe-area-inset-top) + 56px)',
          bottom: 'calc(env(safe-area-inset-bottom) + 60px)',
          paddingRight: 'env(safe-area-inset-right)',
        }}
      >
        <div
          className="spy-dock pointer-events-auto flex flex-col items-center rounded-l-2xl border border-r-0 border-amber/30 bg-walnut/95 p-1 shadow-xl backdrop-blur"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setDocked(!docked)}
            aria-expanded={!docked}
            aria-label={docked ? 'Show magnifier controls' : 'Hide magnifier controls'}
            className="tap flex w-11 flex-col items-center justify-center rounded-xl text-parchment-dim active:bg-white/10"
          >
            {docked ? <IconBack size={18} /> : <IconNext size={18} />}
            {docked && <span className="text-[11px] font-semibold leading-none text-amber">{mag}×</span>}
          </button>
          {!docked && (
            <>
              {([2, 3, 4] as SpyMag[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMag(m)}
                  aria-pressed={mag === m}
                  aria-label={`${m}× magnification`}
                  className={`tap w-11 rounded-full text-sm font-semibold ${mag === m ? 'wash-primary' : 'text-parchment'}`}
                >
                  {m}×
                </button>
              ))}
              <span className="my-0.5 h-px w-6 bg-white/15" />
              <button
                type="button"
                onClick={() => setSize(SIZES[(SIZES.indexOf(sizeInfo) + 1) % SIZES.length].v)}
                className="tap w-11 rounded-full text-sm text-parchment"
                aria-label={`Lens size: ${sizeInfo.name}. Tap for a different size`}
              >
                {sizeInfo.label}
              </button>
              <button
                type="button"
                onClick={() => setSpotlight(!spotlight)}
                aria-pressed={spotlight}
                aria-label="Lantern spotlight"
                className={`tap grid w-11 place-items-center rounded-full ${spotlight ? 'bg-amber/25 text-amber' : 'text-parchment'}`}
              >
                <IconLantern size={20} />
              </button>
              <button type="button" onClick={onClose} aria-label="Close spyglass" className="tap grid w-11 place-items-center rounded-full text-parchment">
                <IconClose size={20} />
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
}
