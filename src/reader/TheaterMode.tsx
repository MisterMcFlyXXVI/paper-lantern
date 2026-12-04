import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Page } from '../db/types';
import { fitRow, type Slot } from './layout';
import { PageTurnLayer, SpineCrease, StaticPage, TURN_FADE_MS, TURN_MS, type Turn } from './PageTurn';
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

/**
 * Chrome-free TV view: the spread is fitted to a 16:9 stage (letterboxed on other
 * screens) and held perfectly still; pages change with the same 3D page turn as
 * the reader (swipe, arrows or Read-Along). Controls and the cursor vanish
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
  layout,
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
  /** Places a view's pages in a w×h frame exactly like the reader does (cover on the right in spreads, etc.). */
  layout?: (pages: Page[], w: number, h: number, pad: number) => Slot[];
}) {
  const vp = useViewport();
  const [controls, setControls] = useState(true);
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
    if (casting) void sendSpread(pages);
  }, [pages, casting]);


  // 16:9 frame fitted into the viewport.
  const fw = Math.min(vp.w, (vp.h * 16) / 9);
  const fh = (fw * 9) / 16;
  const pad = fh * 0.03;
  const slotsOf = (ps: Page[]): Slot[] =>
    layout
      ? layout(ps, fw, fh, pad)
      : fitRow(ps, fw, fh, pad).map((box, i) => ({ page: ps[i], box, side: ps.length === 2 ? (i ? 'right' : 'left') : 'center' }));
  const slots = slotsOf(pages);
  const twoUp = slots.some((sl) => sl.side !== 'center');
  const targets = useMemo(() => slots.map((sl, i) => ({ page: sl.page, getEl: () => imgEls.current[i] ?? null })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pages, fw, fh]);

  // Page changes (swipe, arrows, Read-Along) play the physical page turn.
  const [turn, setTurn] = useState<Turn | null>(null);
  const shown = useRef<{ sig: string; pages: Page[] } | null>(null);
  const turnT = useRef(0);
  const sig = pages.map((p) => p.id).join();
  useLayoutEffect(() => {
    const prev = shown.current;
    shown.current = { sig, pages };
    if (!prev || prev.sig === sig || !prev.pages.length || !pages.length) return;
    if (spy || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return setTurn(null);
    const dir = pages[0].pageIndex > prev.pages[0].pageIndex ? 1 : -1;
    window.clearTimeout(turnT.current);
    setTurn({ id: Date.now(), dir, from: slotsOf(prev.pages), to: slotsOf(pages) });
    turnT.current = window.setTimeout(() => setTurn(null), TURN_MS + TURN_FADE_MS + 40);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  useEffect(() => () => window.clearTimeout(turnT.current), []);

  const stop = (e: React.PointerEvent) => e.stopPropagation();

  return (
    <div
      className="scope-dark fixed inset-0 z-50 grid place-items-center bg-[#181C18]"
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
      <div className="relative overflow-hidden bg-[#181C18]" style={{ width: fw, height: fh }}>
        <div className="absolute inset-0 isolate">
            {slots.map((slot, i) => (
              <StaticPage
                key={slot.page.id}
                slot={slot}
                urlFor={urlFor}
                showGutter={twoUp}
                imgRef={(el) => {
                  imgEls.current[i] = el;
                }}
              />
            ))}
            {twoUp && <SpineCrease slots={slots} />}
          </div>
        {turn && <PageTurnLayer key={turn.id} turn={turn} urlFor={urlFor} />}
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
