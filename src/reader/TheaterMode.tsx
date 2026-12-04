import { useEffect, useMemo, useRef, useState } from 'react';
import type { Page } from '../db/types';
import { kvGet, kvSet } from '../db/db';
import { fitRow } from './layout';
import { useViewport } from '../lib/useViewport';
import { Spyglass } from './Spyglass';
import { CastHelp } from './CastHelp';
import { PagesToggle } from './PagesToggle';
import { IconBack, IconCast, IconClose, IconMoon, IconNext, IconPause, IconPlay, IconSpyglass, IconStop } from '../components/Icons';
import { presentationActive, sendSpread, startPresentation, stopPresentation } from './presentation';

export function requestFullscreen() {
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
  try {
    if (document.fullscreenElement) return Promise.resolve();
    const p = el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.();
    return Promise.resolve(p).catch(() => {});
  } catch {
    /* iPhone Safari: no element fullscreen; standalone PWA is already chrome-less */
    return Promise.resolve();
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

type OrientationLock = ScreenOrientation & { lock?: (o: string) => Promise<void>; unlock?: () => void };

const HIDE_MS = 2000;
type Drift = 'slow' | 'off';

/**
 * Chrome-free TV view: the spread is fitted to a 16:9 stage (letterboxed on other
 * screens) with an optional slow Ken Burns drift. Controls and the cursor vanish
 * after 2s; a minimal corner pill keeps the Spyglass, bedtime sounds, narration and
 * cast help one tap away. Works with AirPlay mirroring / tab casting as-is, plus the
 * Presentation API where supported.
 */
export function TheaterMode({
  pages,
  urlFor,
  onPrev,
  onNext,
  onExit,
  canPrev,
  canNext,
  onOpenAudio,
  audioActive,
  narration,
  twoPages,
  readAlong,
  onSpyglass,
}: {
  pages: Page[];
  urlFor: (p: Page) => string | null;
  onPrev: () => void;
  onNext: () => void;
  onExit: () => void;
  canPrev: boolean;
  canNext: boolean;
  onOpenAudio: () => void;
  audioActive: boolean;
  narration: { available: boolean; playing: boolean; toggle: () => void };
  twoPages: { on: boolean; set: (two: boolean) => void } | null;
  readAlong?: { state: 'off' | 'playing' | 'paused'; toggle: () => void };
  onSpyglass?: (open: boolean) => void;
}) {
  const vp = useViewport();
  const [controls, setControls] = useState(true);
  const [drift, setDrift] = useState<Drift>('slow');
  const [spy, setSpy] = useState(false);
  useEffect(() => {
    onSpyglass?.(spy);
    return () => onSpyglass?.(false);
  }, [spy, onSpyglass]);
  const [help, setHelp] = useState(false);
  const [casting, setCasting] = useState(presentationActive());
  const [rotateHint, setRotateHint] = useState(false);
  const hideT = useRef(0);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const imgEls = useRef<(HTMLImageElement | null)[]>([]);

  const keepOpen = spy || help;
  const poke = () => {
    setControls(true);
    window.clearTimeout(hideT.current);
    hideT.current = window.setTimeout(() => setControls(false), HIDE_MS);
  };

  useEffect(() => {
    void kvGet<Drift>('theaterDrift', 'slow').then(setDrift);
    // Fullscreen first (required before orientation lock on Android), then ask for landscape.
    void requestFullscreen().then(() => {
      const o = screen.orientation as OrientationLock | undefined;
      o?.lock?.('landscape').catch(() => {});
    });
    poke();
    return () => {
      window.clearTimeout(hideT.current);
      (screen.orientation as OrientationLock | undefined)?.unlock?.();
      exitFullscreen();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Portrait on a phone/tablet: gently suggest turning it sideways.
  useEffect(() => {
    if (vp.h > vp.w) {
      setRotateHint(true);
      const t = window.setTimeout(() => setRotateHint(false), 5000);
      return () => window.clearTimeout(t);
    }
    setRotateHint(false);
  }, [vp.w, vp.h]);

  useEffect(() => {
    if (keepOpen) {
      window.clearTimeout(hideT.current);
      setControls(true);
    } else poke();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keepOpen]);

  useEffect(() => {
    if (casting) void sendSpread(pages, drift === 'slow');
  }, [pages, drift, casting]);

  const setDriftSaved = (d: Drift) => {
    setDrift(d);
    void kvSet('theaterDrift', d);
  };

  // 16:9 frame fitted into the viewport.
  const fw = Math.min(vp.w, (vp.h * 16) / 9);
  const fh = (fw * 9) / 16;
  const boxes = fitRow(pages, fw, fh, fh * 0.03);
  const spineX = pages.length === 2 && boxes[0] ? boxes[0].x + boxes[0].w : null;
  const targets = useMemo(() => pages.map((p, i) => ({ page: p, getEl: () => imgEls.current[i] ?? null })), [pages]);

  const stop = (e: React.PointerEvent) => e.stopPropagation();

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black"
      style={{ touchAction: 'none', cursor: controls || spy ? 'auto' : 'none' }}
      onPointerMove={(e) => e.pointerType === 'mouse' && poke()}
      onPointerDown={(e) => {
        swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      }}
      onPointerUp={(e) => {
        const s = swipe.current;
        swipe.current = null;
        if (!s || s.id !== e.pointerId || spy) return;
        const dx = e.clientX - s.x;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(e.clientY - s.y)) {
          if (dx < 0) onNext();
          else onPrev();
        } else poke();
      }}
    >
      <div className="relative overflow-hidden bg-[#0b0a09]" style={{ width: fw, height: fh }}>
        {/* Ken Burns is paused while the spyglass is out so the lens stays on its spot. */}
        <div key={pages.map((p) => p.id).join()} className={`absolute inset-0 ${drift === 'slow' && !spy ? 'ken-burns' : ''}`}>
          {pages.map((p, i) => {
            const b = boxes[i];
            const url = urlFor(p);
            return url && b ? (
              <img
                key={p.id}
                ref={(el) => {
                  imgEls.current[i] = el;
                }}
                src={url}
                alt=""
                draggable={false}
                className="absolute animate-[fadein_600ms_ease]"
                style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
              />
            ) : null;
          })}
          {spineX !== null && boxes[0] && (
            <div
              className="pointer-events-none absolute"
              style={{
                left: spineX - boxes[0].w * 0.12,
                top: boxes[0].y,
                width: boxes[0].w * 0.24,
                height: boxes[0].h,
                background:
                  'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(10,6,3,0.16) 40%, rgba(0,0,0,0.42) 50%, rgba(10,6,3,0.16) 60%, rgba(0,0,0,0) 100%)',
              }}
            />
          )}
        </div>
      </div>

      {spy && <Spyglass targets={targets} onClose={() => setSpy(false)} redrawKey={`${pages.map((p) => p.id).join()}|${vp.w}x${vp.h}`} />}

      {/* Minimal corner pill */}
      <div
        className={`absolute right-0 top-0 z-30 p-3 pt-safe transition-opacity duration-500 ${controls ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        onPointerDown={stop}
        onPointerUp={stop}
      >
        <div className="flex items-center gap-0.5 rounded-full border border-white/10 bg-black/60 p-1 backdrop-blur">
          {twoPages && <PagesToggle two={twoPages.on} onChange={twoPages.set} compact />}
          <PillBtn label="Spyglass" active={spy} onClick={() => setSpy(!spy)}>
            <IconSpyglass size={20} />
          </PillBtn>
          <PillBtn label="Bedtime sounds" active={audioActive} onClick={onOpenAudio}>
            <IconMoon size={20} />
          </PillBtn>
          {readAlong && (
            <PillBtn
              label={readAlong.state === 'playing' ? 'Pause Read-Along' : 'Start Read-Along'}
              active={readAlong.state !== 'off'}
              onClick={() => {
                setSpy(false);
                readAlong.toggle();
              }}
            >
              {readAlong.state === 'playing' ? <IconPause size={18} /> : <IconPlay size={18} />}
            </PillBtn>
          )}
          {narration.available && readAlong?.state !== 'playing' && (
            <PillBtn label={narration.playing ? 'Stop narration' : 'Play narration'} active={narration.playing} onClick={narration.toggle}>
              {narration.playing ? <IconStop size={18} /> : <IconPlay size={18} />}
            </PillBtn>
          )}
          <button
            type="button"
            onClick={() => setDriftSaved(drift === 'slow' ? 'off' : 'slow')}
            className={`tap rounded-full px-3 text-xs font-semibold ${drift === 'slow' ? 'text-amber' : 'text-parchment-dim'}`}
            aria-label={`Ken Burns drift: ${drift === 'slow' ? 'Slow' : 'Off'}`}
          >
            Drift: {drift === 'slow' ? 'Slow' : 'Off'}
          </button>
          <PillBtn label="Cast or mirror help" active={casting} onClick={() => setHelp(true)}>
            <IconCast size={20} />
          </PillBtn>
          <PillBtn label="Exit TV view" onClick={onExit}>
            <IconClose size={20} />
          </PillBtn>
        </div>
      </div>

      <div className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${controls && !spy ? 'opacity-100' : 'opacity-0'}`}>
        <button
          type="button"
          aria-label="Previous page"
          disabled={!canPrev}
          onPointerDown={stop}
          onPointerUp={stop}
          onClick={onPrev}
          className={`tap absolute left-4 top-1/2 grid h-14 w-14 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-parchment disabled:opacity-20 ${controls && !spy ? 'pointer-events-auto' : ''}`}
        >
          <IconBack />
        </button>
        <button
          type="button"
          aria-label="Next page"
          disabled={!canNext}
          onPointerDown={stop}
          onPointerUp={stop}
          onClick={onNext}
          className={`tap absolute right-4 top-1/2 grid h-14 w-14 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-parchment disabled:opacity-20 ${controls && !spy ? 'pointer-events-auto' : ''}`}
        >
          <IconNext />
        </button>
      </div>

      {rotateHint && (
        <div className="pointer-events-none absolute inset-x-0 bottom-8 flex justify-center pb-safe">
          <span className="rounded-full bg-black/70 px-4 py-2 text-sm text-parchment">↻ Turn your device sideways for the best TV view</span>
        </div>
      )}

      <div onPointerDown={stop} onPointerUp={stop}>
        <CastHelp
          open={help}
          onClose={() => setHelp(false)}
          presenting={casting}
          onPresent={async () => {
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
            setHelp(false);
          }}
        />
      </div>
    </div>
  );
}

function PillBtn({ label, active, onClick, children }: { label: string; active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onClick={onClick}
      className={`tap grid place-items-center rounded-full ${active ? 'bg-amber/25 text-amber' : 'text-parchment'}`}
    >
      {children}
    </button>
  );
}
