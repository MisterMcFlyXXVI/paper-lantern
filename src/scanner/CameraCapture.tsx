import { useEffect, useRef, useState } from 'react';
import { guideRect, guideToVideoCorners, DEFAULT_CORNERS } from './guide';
import { detectPageCorners } from './autoCrop';
import type { Pt } from './homography';
import { canvasToBlob, makeCanvas, releaseCanvas } from '../lib/image';
import { Segmented } from '../components/ui';
import { IconImage } from '../components/Icons';

export interface Captured {
  blob: Blob;
  corners: Pt[];
}

export function CameraCapture({
  mode,
  onMode,
  onCapture,
  count,
  lastThumb,
  onDone,
}: {
  mode: 'single' | 'spread';
  onMode: (m: 'single' | 'spread') => void;
  onCapture: (c: Captured[]) => void;
  count: number;
  lastThumb: string | null;
  onDone: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [flash, setFlash] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Camera is not available here — you can still import photos.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 3840 }, height: { ideal: 2160 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const v = videoRef.current!;
        v.srcObject = stream;
        await v.play();
        setReady(true);
      } catch (e) {
        setError((e as Error).name === 'NotAllowedError' ? 'Camera permission was declined. You can import photos instead.' : 'Could not start the camera. You can import photos instead.');
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const shoot = async () => {
    const v = videoRef.current;
    if (!v || !ready || !v.videoWidth) return;
    setFlash(true);
    setTimeout(() => setFlash(false), 140);
    const c = makeCanvas(v.videoWidth, v.videoHeight);
    c.getContext('2d')!.drawImage(v, 0, 0);
    const blob = await canvasToBlob(c, 'image/jpeg', 0.94);
    releaseCanvas(c);
    const corners = guideToVideoCorners(box.w, box.h, v.videoWidth, v.videoHeight, mode);
    onCapture([{ blob, corners }]);
    navigator.vibrate?.(15);
  };

  const g = box.w ? guideRect(box.w, box.h, mode) : null;

  return (
    <div className="flex h-full flex-col">
      <div ref={boxRef} className="relative flex-1 overflow-hidden bg-black">
        <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
        {error && <p className="absolute inset-x-6 top-1/3 rounded-2xl bg-black/60 p-4 text-center text-parchment">{error}</p>}
        {g && (
          <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
            <defs>
              <mask id="guide-mask">
                <rect width="100%" height="100%" fill="white" />
                <rect x={g.x} y={g.y} width={g.w} height={g.h} rx="10" fill="black" />
              </mask>
            </defs>
            <rect width="100%" height="100%" fill="rgba(0,0,0,0.45)" mask="url(#guide-mask)" />
            <rect x={g.x} y={g.y} width={g.w} height={g.h} rx="10" fill="none" stroke="#E89B3C" strokeWidth="2.5" />
            {mode === 'spread' && (
              <line x1={g.x + g.w / 2} y1={g.y + 8} x2={g.x + g.w / 2} y2={g.y + g.h - 8} stroke="#E89B3C" strokeWidth="2" strokeDasharray="8 8" />
            )}
            {[
              [g.x, g.y, 1, 1],
              [g.x + g.w, g.y, -1, 1],
              [g.x + g.w, g.y + g.h, -1, -1],
              [g.x, g.y + g.h, 1, -1],
            ].map(([x, y, sx, sy], i) => (
              <path key={i} d={`M${x} ${y + sy * 28} L${x} ${y} L${x + sx * 28} ${y}`} stroke="#F5EFE6" strokeWidth="4" fill="none" strokeLinecap="round" />
            ))}
          </svg>
        )}
        <div className="absolute inset-x-0 top-3 flex justify-center">
          <span className="rounded-full bg-black/55 px-3 py-1 text-sm text-parchment">
            {mode === 'single' ? 'Line up one page inside the frame' : 'Line up both pages — spine on the dashed line'}
          </span>
        </div>
        {flash && <div className="absolute inset-0 bg-white/70" />}
      </div>

      <div className="flex flex-col items-center gap-3 bg-espresso px-4 py-3 pb-safe">
        <Segmented
          value={mode}
          onChange={onMode}
          options={[
            { value: 'single', label: 'Single Page' },
            { value: 'spread', label: 'Two-Page Spread' },
          ]}
        />
        <div className="flex w-full max-w-md items-center justify-between">
          <button
            type="button"
            aria-label="Import photos"
            onClick={() => fileRef.current?.click()}
            className="tap grid h-14 w-14 place-items-center rounded-2xl bg-walnut-2 text-parchment"
          >
            <IconImage />
          </button>
          <button
            type="button"
            aria-label="Capture page"
            onClick={shoot}
            disabled={!ready}
            className="grid h-20 w-20 place-items-center rounded-full border-4 border-parchment/90 disabled:opacity-40"
          >
            <span className="h-15 w-15 rounded-full bg-amber shadow-[0_0_24px_rgba(232,155,60,0.6)] active:scale-90" style={{ width: 60, height: 60 }} />
          </button>
          <button
            type="button"
            onClick={onDone}
            disabled={!count}
            className="tap relative h-14 w-14 overflow-hidden rounded-2xl bg-walnut-2 text-sm font-semibold text-parchment disabled:opacity-40"
            aria-label={`Review ${count} captured pages`}
          >
            {lastThumb && <img src={lastThumb} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" />}
            <span className="relative">{count}</span>
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={async (e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            if (!files.length) return;
            // Seed each imported photo's corners with automatic page-edge detection.
            const caps = await Promise.all(
              files.map(async (f) => ({
                blob: f as Blob,
                corners: (await detectPageCorners(f).catch(() => null)) ?? DEFAULT_CORNERS.map((p) => [...p] as Pt),
              })),
            );
            onCapture(caps);
          }}
        />
      </div>
    </div>
  );
}
