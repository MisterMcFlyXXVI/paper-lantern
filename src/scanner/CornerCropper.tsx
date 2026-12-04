import { useEffect, useRef, useState } from 'react';
import type { Pt } from './homography';
import { DEFAULT_CORNERS } from './guide';
import { useObjectURL } from '../lib/useObjectURL';
import { cappedDPR, clamp } from '../lib/image';

/**
 * Manual 4-corner perspective cropper. Drag each corner onto the page corner;
 * a mini loupe above the finger shows the exact corner for precise placement.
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
  const [local, setLocal] = useState<Pt[]>(corners);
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

  const toScreen = ([x, y]: Pt): Pt => [fit.x + x * fit.w, fit.y + y * fit.h];

  const drawLoupe = (i: number, pts: Pt[]) => {
    const c = loupeRef.current;
    const img = imgRef.current;
    if (!c || !img) return;
    const dpr = cappedDPR();
    const size = 110;
    c.width = c.height = size * dpr;
    const ctx = c.getContext('2d')!;
    const [nx, ny] = pts[i];
    const region = 60; // source px shown
    const sx = nx * img.naturalWidth - region / 2;
    const sy = ny * img.naturalHeight - region / 2;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#141210';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, sx, sy, region, region, 0, 0, c.width, c.height);
    ctx.strokeStyle = '#E89B3C';
    ctx.lineWidth = 1.5 * dpr;
    ctx.beginPath();
    ctx.moveTo(c.width / 2, 0);
    ctx.lineTo(c.width / 2, c.height);
    ctx.moveTo(0, c.height / 2);
    ctx.lineTo(c.width, c.height / 2);
    ctx.stroke();
  };

  useEffect(() => {
    if (active !== null) drawLoupe(active, local);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, local]);

  const onDown = (i: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setActive(i);
  };

  const onMove = (e: React.PointerEvent) => {
    if (active === null || !fit.w) return;
    const rect = boxRef.current!.getBoundingClientRect();
    const nx = clamp((e.clientX - rect.left - fit.x) / fit.w, 0, 1);
    const ny = clamp((e.clientY - rect.top - fit.y) / fit.h, 0, 1);
    const next = local.map((p, j) => (j === active ? ([nx, ny] as Pt) : p));
    setLocal(next);
  };

  const onUp = () => {
    if (active === null) return;
    setActive(null);
    onChange(local);
  };

  const pts = local.map(toScreen);
  const poly = pts.map((p) => p.join(',')).join(' ');
  const midTop: Pt = [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2];
  const midBot: Pt = [(pts[3][0] + pts[2][0]) / 2, (pts[3][1] + pts[2][1]) / 2];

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
            aria-label={['Top-left', 'Top-right', 'Bottom-right', 'Bottom-left'][i] + ' corner'}
            aria-valuenow={Math.round(local[i][0] * 100)}
            tabIndex={0}
            onPointerDown={onDown(i)}
            className="absolute grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center"
            style={{ left: x, top: y, touchAction: 'none' }}
          >
            <span className={`h-6 w-6 rounded-full border-[3px] border-amber ${active === i ? 'bg-amber' : 'bg-espresso/70'} shadow-[0_2px_8px_rgba(0,0,0,0.6)]`} />
          </div>
        ))}
      {active !== null && (
        <canvas
          ref={loupeRef}
          className="pointer-events-none absolute rounded-full border-[3px] border-amber shadow-[0_12px_32px_rgba(0,0,0,0.65)]"
          style={{ width: 110, height: 110, left: clamp(pts[active][0] - 55, 4, (boxRef.current?.clientWidth ?? 0) - 114), top: Math.max(4, pts[active][1] - 150) }}
        />
      )}
      <button
        type="button"
        className="tap absolute bottom-3 left-3 rounded-full bg-black/60 px-4 text-sm text-parchment"
        onClick={() => onChange(DEFAULT_CORNERS.map((p) => [...p] as Pt))}
      >
        Reset corners
      </button>
    </div>
  );
}
