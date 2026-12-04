import { useEffect, useRef, useState } from 'react';
import type { Page } from '../db/types';
import { fitRow } from './layout';
import { useViewport } from '../lib/useViewport';
import { IconBack, IconCast, IconClose, IconNext } from '../components/Icons';
import { presentationActive, presentationSupported, sendSpread, startPresentation, stopPresentation } from './presentation';

export function requestFullscreen() {
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
  try {
    if (document.fullscreenElement) return;
    const p = el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.();
    void p?.catch?.(() => {});
  } catch {
    /* iPhone Safari: no element fullscreen; standalone PWA is already chrome-less */
  }
}

export function exitFullscreen() {
  const d = document as Document & { webkitExitFullscreen?: () => void; webkitFullscreenElement?: Element };
  try {
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (d.webkitFullscreenElement) d.webkitExitFullscreen?.();
  } catch {
    /* noop */
  }
}

/**
 * Chrome-free TV view: the spread is fitted to a 16:9 stage (letterboxed on
 * other screens) with an optional slow Ken Burns drift. Works with AirPlay
 * mirroring and tab casting as-is, plus Presentation API where supported.
 */
export function TheaterMode({
  pages,
  urlFor,
  onPrev,
  onNext,
  onExit,
  canPrev,
  canNext,
}: {
  pages: Page[];
  urlFor: (p: Page) => string | null;
  onPrev: () => void;
  onNext: () => void;
  onExit: () => void;
  canPrev: boolean;
  canNext: boolean;
}) {
  const vp = useViewport();
  const [controls, setControls] = useState(true);
  const [kenBurns, setKenBurns] = useState(true);
  const [casting, setCasting] = useState(presentationActive());
  const hideT = useRef(0);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);

  const poke = () => {
    setControls(true);
    window.clearTimeout(hideT.current);
    hideT.current = window.setTimeout(() => setControls(false), 3000);
  };

  useEffect(() => {
    requestFullscreen();
    poke();
    return () => {
      window.clearTimeout(hideT.current);
      exitFullscreen();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (casting) void sendSpread(pages, kenBurns);
  }, [pages, kenBurns, casting]);

  // 16:9 frame fitted into the viewport.
  const fw = Math.min(vp.w, (vp.h * 16) / 9);
  const fh = (fw * 9) / 16;
  const boxes = fitRow(pages, fw, fh, fh * 0.03);

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black"
      style={{ touchAction: 'none' }}
      onPointerMove={(e) => e.pointerType === 'mouse' && poke()}
      onPointerDown={(e) => {
        swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      }}
      onPointerUp={(e) => {
        const s = swipe.current;
        swipe.current = null;
        if (!s || s.id !== e.pointerId) return;
        const dx = e.clientX - s.x;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(e.clientY - s.y)) {
          if (dx < 0) onNext();
          else onPrev();
        } else poke();
      }}
    >
      <div className="relative overflow-hidden bg-[#0b0a09]" style={{ width: fw, height: fh }}>
        <div key={pages.map((p) => p.id).join()} className={`absolute inset-0 ${kenBurns ? 'ken-burns' : ''}`}>
          {pages.map((p, i) => {
            const b = boxes[i];
            const url = urlFor(p);
            return url && b ? (
              <img
                key={p.id}
                src={url}
                alt=""
                draggable={false}
                className="absolute animate-[fadein_600ms_ease]"
                style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
              />
            ) : null;
          })}
        </div>
      </div>

      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${controls ? 'opacity-100' : 'opacity-0'}`}
        aria-hidden={!controls}
      >
        <div className="pointer-events-auto absolute right-0 top-0 flex gap-2 p-4 pt-safe" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setKenBurns(!kenBurns)}
            className={`tap rounded-full px-4 text-sm ${kenBurns ? 'bg-amber/25 text-amber' : 'bg-white/10 text-parchment'}`}
          >
            Drift {kenBurns ? 'on' : 'off'}
          </button>
          {presentationSupported() && (
            <button
              type="button"
              aria-label={casting ? 'Stop casting' : 'Cast to a screen'}
              onClick={async () => {
                if (casting) {
                  stopPresentation();
                  setCasting(false);
                } else {
                  try {
                    setCasting(await startPresentation());
                  } catch {
                    setCasting(false);
                  }
                }
              }}
              className={`tap grid place-items-center rounded-full ${casting ? 'bg-amber/25 text-amber' : 'bg-white/10 text-parchment'}`}
            >
              <IconCast />
            </button>
          )}
          <button type="button" aria-label="Exit TV view" onClick={onExit} className="tap grid place-items-center rounded-full bg-white/10 text-parchment">
            <IconClose />
          </button>
        </div>
        <button
          type="button"
          aria-label="Previous page"
          disabled={!canPrev}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onClick={onPrev}
          className="tap pointer-events-auto absolute left-4 top-1/2 grid h-14 w-14 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-parchment disabled:opacity-20"
        >
          <IconBack />
        </button>
        <button
          type="button"
          aria-label="Next page"
          disabled={!canNext}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onClick={onNext}
          className="tap pointer-events-auto absolute right-4 top-1/2 grid h-14 w-14 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-parchment disabled:opacity-20"
        >
          <IconNext />
        </button>
      </div>
    </div>
  );
}
