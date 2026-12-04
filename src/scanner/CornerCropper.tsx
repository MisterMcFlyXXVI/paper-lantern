import { useEffect, useRef, useState } from 'react';
import type { Pt } from './homography';
import { DEFAULT_CORNERS } from './guide';
import { detectPageCorners } from './autoCrop';
import { useObjectURL } from '../lib/useObjectURL';
import { cappedDPR, clamp } from '../lib/image';
import { IconWand } from '../components/Icons';

const LOUPE = 120; // CSS px
const LOUPE_ZOOM = 4; // × the on-screen size
const TOUCH_OFFSET = 48; // px between the finger and the bottom of the loupe

const LABELS = ['Top-left', 'Top-right', 'Bottom-right', 'Bottom-left'];

/**
 * Manual 4-corner perspective cropper. Drag each corner onto the page corner;
 * a magnified loupe floats above the finger (48px clear of it on touch) with a
 * crosshair and the neighbouring crop edges, so corners can be placed exactly on
 * the page edge instead of guessed under a thumb. "Auto-detect page edges" seeds
 * the corners from a luminance-gradient pass before fine-tuning.
 */
export function CornerCropper({
  blob,
  corners,
  spread,
  onChange,
}: {
  blob: Blob;
  corners: Pt[];
  spread: boolean;
  onChange: (c: Pt[]) => void;
}) {
  const url = useObjectURL(blob);
  const boxRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const loupeRef = useRef<HTMLCanvasElement>(null);
  const [fit, setFit] = useState({ x: 0, y: 0, w: 0, h: 0 });
  const [active, setActive] = useState<number | null>(null);
  const [finger, setFinger] = useState<{ x: number; y: number; touch: boolean } | null>(null);
  const grab = useRef({ dx: 0, dy: 0 });
  const [local, setLocal] = useState<Pt[]>(corners);
  const [detecting, setDetecting] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => setLocal(corners), [corners]);

  const measure = () => {
    const box = boxRef.current;
    const img = imgRef.current;
    if (!box || !img || !img.naturalWidth) return;
    const bw = box.clientWidth, bh = box.clientHeight;
    const pad = 28;
    const s = Math.min((bw - pad * 2) / img.naturalWidth, (bh - pad * 2) / img.naturalHeight);
    const w = img.naturalWidth * s, h = img.naturalHeight * s;
    setFit({ x: (bw - w) / 2, y: (bh - h) / 2, w, h });
  };

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const autoDetect = async () => {
    setDetecting(true);
    setNote(null);
    try {
      const found = await detectPageCorners(blob);
      if (found) {
        onChange(found);
        setNote('Page edges found — fine-tune any corner if needed.');
      } else setNote('Couldn’t find a clear page edge. Try a darker background, or drag the corners.');
    } catch {
      setNote('Edge detection failed on this photo.');
    } finally {
      setDetecting(false);
      window.setTimeout(() => setNote(null), 3500);
    }
  };

  const toScreen = ([x, y]: Pt): Pt => [fit.x + x * fit.w, fit.y + y * fit.h];

  const drawLoupe = (i: number, pts: Pt[]) => {
    const c = loupeRef.current;
    const img = imgRef.current;
    if (!c || !img || !fit.w) return;
    const dpr = cappedDPR();
    const px = Math.round(LOUPE * dpr);
    if (c.width !== px) c.width = c.height = px;
    const ctx = c.getContext('2d')!;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    // Source px visible in the loupe for a LOUPE_ZOOM× magnification of the on-screen photo.
    const region = LOUPE / LOUPE_ZOOM / (fit.w / iw);
    const [nx, ny] = pts[i];
    const sx = nx * iw - region / 2;
    const sy = ny * ih - region / 2;
    const k = px / region;
    ctx.fillStyle = '#141210';
    ctx.fillRect(0, 0, px, px);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, region, region, 0, 0, px, px);
    // Neighbouring crop edges.
    const toL = ([x, y]: Pt) => [(x * iw - sx) * k, (y * ih - sy) * k] as const;
    const a = toL(pts[(i + 3) % 4]), m = toL(pts[i]), b = toL(pts[(i + 1) % 4]);
    ctx.strokeStyle = 'rgba(232,155,60,0.95)';
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(m[0], m[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    // Crosshair
    ctx.strokeStyle = 'rgba(245,239,230,0.9)';
    ctx.lineWidth = 1 * dpr;
    ctx.beginPath();
    ctx.moveTo(px / 2, px / 2 - 14 * dpr);
    ctx.lineTo(px / 2, px / 2 + 14 * dpr);
    ctx.moveTo(px / 2 - 14 * dpr, px / 2);
    ctx.lineTo(px / 2 + 14 * dpr, px / 2);
    ctx.stroke();
  };

  useEffect(() => {
    if (active !== null) drawLoupe(active, local);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, local, fit]);

  const boxPoint = (e: React.PointerEvent) => {
    const rect = boxRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const onDown = (i: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const p = boxPoint(e);
    const [hx, hy] = toScreen(local[i]);
    grab.current = { dx: hx - p.x, dy: hy - p.y }; // no jump when grabbing off-centre
    setFinger({ ...p, touch: e.pointerType === 'touch' });
    setActive(i);
  };

  const onMove = (e: React.PointerEvent) => {
    if (active === null || !fit.w) return;
    const p = boxPoint(e);
    setFinger({ ...p, touch: e.pointerType === 'touch' });
    const nx = clamp((p.x + grab.current.dx - fit.x) / fit.w, 0, 1);
    const ny = clamp((p.y + grab.current.dy - fit.y) / fit.h, 0, 1);
    setLocal(local.map((q, j) => (j === active ? ([nx, ny] as Pt) : q)));
  };

  const onUp = () => {
    if (active === null) return;
    setActive(null);
    setFinger(null);
    onChange(local);
  };

  const pts = local.map(toScreen);
  const poly = pts.map((p) => p.join(',')).join(' ');
  const midTop: Pt = [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2];
  const midBot: Pt = [(pts[3][0] + pts[2][0]) / 2, (pts[3][1] + pts[2][1]) / 2];

  // Loupe placement: centred ~48px above a finger; up-and-right of a mouse/pen.
  let loupePos: { left: number; top: number } | null = null;
  if (active !== null && finger) {
    const bw = boxRef.current?.clientWidth ?? 0;
    const bh = boxRef.current?.clientHeight ?? 0;
    let left = finger.touch ? finger.x - LOUPE / 2 : finger.x + 28;
    let top = finger.touch ? finger.y - TOUCH_OFFSET - LOUPE : finger.y - LOUPE - 28;
    if (top < 4) top = finger.touch ? finger.y + TOUCH_OFFSET + 24 : finger.y + 28; // flip below near the top edge
    if (!finger.touch && left + LOUPE > bw - 4) left = finger.x - LOUPE - 28;
    loupePos = { left: clamp(left, 4, bw - LOUPE - 4), top: clamp(top, 4, bh - LOUPE - 4) };
  }

  return (
    <div ref={boxRef} className="relative h-full w-full overflow-hidden bg-black" style={{ touchAction: 'none' }} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      {url && (
        <img
          ref={imgRef}
          src={url}
          alt="Captured page"
          onLoad={measure}
          draggable={false}
          className="absolute"
          style={{ left: fit.x, top: fit.y, width: fit.w || undefined, height: fit.h || undefined, opacity: fit.w ? 1 : 0 }}
        />
      )}
      {fit.w > 0 && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full">
          <defs>
            <mask id="crop-mask">
              <rect width="100%" height="100%" fill="white" />
              <polygon points={poly} fill="black" />
            </mask>
          </defs>
          <rect width="100%" height="100%" fill="rgba(0,0,0,0.5)" mask="url(#crop-mask)" />
          <polygon points={poly} fill="none" stroke="#E89B3C" strokeWidth="2" />
          {spread && <line x1={midTop[0]} y1={midTop[1]} x2={midBot[0]} y2={midBot[1]} stroke="#E89B3C" strokeWidth="1.5" strokeDasharray="6 6" />}
        </svg>
      )}
      {fit.w > 0 &&
        pts.map(([x, y], i) => (
          <div
            key={i}
            role="slider"
            aria-label={`${LABELS[i]} corner`}
            aria-valuenow={Math.round(local[i][0] * 100)}
            tabIndex={0}
            onPointerDown={onDown(i)}
            className="absolute grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center"
            style={{ left: x, top: y, touchAction: 'none' }}
          >
            <span className={`h-6 w-6 rounded-full border-[3px] border-amber ${active === i ? 'bg-amber/40' : 'bg-espresso/70'} shadow-[0_2px_8px_rgba(0,0,0,0.6)]`} />
          </div>
        ))}
      {loupePos && (
        <canvas
          ref={loupeRef}
          aria-hidden
          className="pointer-events-none absolute rounded-full"
          style={{
            width: LOUPE,
            height: LOUPE,
            ...loupePos,
            boxShadow: '0 12px 32px rgba(0,0,0,0.65), 0 0 0 3px #E89B3C',
          }}
        />
      )}
      {note && (
        <p className="pointer-events-none absolute inset-x-4 top-3 mx-auto max-w-sm rounded-full bg-black/70 px-4 py-2 text-center text-sm text-parchment">{note}</p>
      )}
      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={detecting}
          className="tap inline-flex items-center gap-2 rounded-full bg-amber px-4 text-sm font-semibold text-espresso disabled:opacity-60"
          onClick={autoDetect}
        >
          <IconWand size={18} /> {detecting ? 'Detecting…' : 'Auto-Detect Page Edges'}
        </button>
        <button
          type="button"
          className="tap rounded-full bg-black/60 px-4 text-sm text-parchment"
          onClick={() => onChange(DEFAULT_CORNERS.map((p) => [...p] as Pt))}
        >
          Reset corners
        </button>
      </div>
    </div>
  );
}
