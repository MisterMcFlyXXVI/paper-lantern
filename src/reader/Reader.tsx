import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getPages, getVoiceOvers, kvGet, kvSet } from '../db/db';
import type { Page, SpreadMode, VoiceOver } from '../db/types';
import { navigate } from '../lib/router';
import { onPersist } from '../lib/lifecycle';
import { useViewport } from '../lib/useViewport';
import { clamp } from '../lib/image';
import { buildViews, hasPairs, layoutView, wantsTwoPages, viewIndexForPage, type Slot } from './layout';
import { PagesToggle } from './PagesToggle';
import { PageTurnLayer, SpineCrease, StaticPage, TURN_MS, type Turn } from './PageTurn';
import { NarrationPanel } from './NarrationPanel';
import { playNarration, stopNarration, useNarrationState } from '../audio/voice';
import { usePageURLs } from './usePageURLs';
import { Spyglass } from './Spyglass';
import { TheaterMode, requestFullscreen, exitFullscreen } from './TheaterMode';
import { AudioPanel } from '../audio/AudioPanel';
import { useAudioState } from '../audio/engine';
import { IconButton } from '../components/ui';
import { IconBack, IconFullscreen, IconMic, IconMoon, IconNext, IconPlay, IconShift, IconSpread, IconSpyglass, IconStop, IconTV } from '../components/Icons';

const HUD_TIMEOUT = 3000;
const MAX_ZOOM = 5;

interface Xf { s: number; x: number; y: number }

export function Reader({ bookId }: { bookId: string }) {
  const book = useLiveQuery(() => db.books.get(bookId), [bookId]);
  const [pages, setPages] = useState<Page[] | undefined>();
  const vp = useViewport();
  const stageRef = useRef<HTMLDivElement>(null);
  const pageEls = useRef<(HTMLImageElement | null)[]>([]);

  const [viewIx, setViewIx] = useState(0);
  const [hud, setHud] = useState(true);
  const [spyglass, setSpyglass] = useState(false);
  const [theater, setTheater] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [xf, setXf] = useState<Xf>({ s: 1, x: 0, y: 0 });
  const [dragX, setDragX] = useState(0);
  const audio = useAudioState();
  const playing = Object.values(audio.active).some(Boolean);
  const [turn, setTurn] = useState<Turn | null>(null);
  const turnT = useRef(0);
  const [narrateOpen, setNarrateOpen] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const narration = useNarrationState();
  const voiceList = useLiveQuery(() => getVoiceOvers(bookId), [bookId]);
  const voices = useMemo(() => new Map<number, VoiceOver>((voiceList ?? []).map((v) => [v.pageIndex, v])), [voiceList]);

  useEffect(() => {
    void kvGet('narrationAutoplay', false).then(setAutoPlay);
    return () => stopNarration();
  }, []);

  useEffect(() => {
    let alive = true;
    getPages(bookId).then((p) => alive && setPages(p));
    return () => {
      alive = false;
    };
  }, [bookId]);

  // ---- spread / view model ------------------------------------------------
  const mode: SpreadMode = book?.spreadMode ?? 'auto';
  const landscape = vp.w > vp.h;
  const coverSolo = book?.coverSolo ?? true;
  const pairable = useMemo(() => !!pages && hasPairs(pages, coverSolo), [pages, coverSolo]);
  const spread = pairable && wantsTwoPages(mode, vp.w, vp.h, pages);
  const views = useMemo(() => buildViews(pages ?? [], spread, coverSolo), [pages, spread, coverSolo]);
  const initialised = useRef(false);
  const currentPage = views[viewIx]?.[0] ?? 0;

  // Restore saved position once, and keep the same page when switching layouts.
  const pageRef = useRef(0);
  useEffect(() => {
    if (!book || !pages) return;
    if (!initialised.current) {
      initialised.current = true;
      pageRef.current = clamp(book.currentPage, 0, pages.length - 1);
    }
    setViewIx(viewIndexForPage(views, pageRef.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [views, !!book, !!pages]);

  // ---- persistence (debounced + flushed on hide) ---------------------------
  const saveT = useRef(0);
  const persistProgress = useCallback(() => {
    window.clearTimeout(saveT.current);
    if (!initialised.current) return;
    return db.books.update(bookId, { currentPage: pageRef.current, updatedAt: Date.now() }).then(() => {});
  }, [bookId]);

  useEffect(() => {
    if (!initialised.current || !pages) return;
    pageRef.current = currentPage;
    window.clearTimeout(saveT.current);
    saveT.current = window.setTimeout(persistProgress, 700);
  }, [currentPage, pages, persistProgress]);

  useEffect(() => {
    const off = onPersist(persistProgress);
    return () => {
      off();
      void persistProgress();
    };
  }, [persistProgress]);

  // ---- object URLs for current + neighbouring views -----------------------
  const wanted = useMemo(() => {
    const s = new Set<number>();
    for (let d = -1; d <= 1; d++) views[viewIx + d]?.forEach((i) => s.add(i));
    return [...s].sort((a, b) => a - b);
  }, [views, viewIx]);
  const urlFor = usePageURLs(pages, wanted);

  // ---- HUD auto-hide ---------------------------------------------------------
  const hudT = useRef(0);
  const pokeHud = useCallback(() => {
    setHud(true);
    window.clearTimeout(hudT.current);
    hudT.current = window.setTimeout(() => setHud(false), HUD_TIMEOUT);
  }, []);
  useEffect(() => {
    pokeHud();
    return () => window.clearTimeout(hudT.current);
  }, [pokeHud]);
  useEffect(() => {
    if (audioOpen || narrateOpen) {
      window.clearTimeout(hudT.current);
      setHud(true);
    } else pokeHud();
  }, [audioOpen, narrateOpen, pokeHud]);

  // ---- navigation ------------------------------------------------------------
  const canPrev = viewIx > 0;
  const canNext = viewIx < views.length - 1;
  const reduceMotion = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, []);
  const stageW = vp.w;
  const stageH = vp.h;
  const pad = Math.min(stageW, stageH) * 0.025;
  const slotsFor = useCallback(
    (ix: number): Slot[] => {
      const vpages = (views[ix] ?? []).map((i) => pages?.[i]).filter(Boolean) as Page[];
      return layoutView(vpages, spread, ix === 0 && coverSolo, pages?.length ?? 0, stageW, stageH, pad);
    },
    [views, pages, spread, coverSolo, stageW, stageH, pad],
  );

  const go = (d: number) => {
    const to = clamp(viewIx + d, 0, Math.max(0, views.length - 1));
    if (to === viewIx) return;
    setXf({ s: 1, x: 0, y: 0 });
    // Tactile 3D turn for single steps in the normal reader (not while zoomed/inspecting).
    if (!reduceMotion && !theater && !spyglass && Math.abs(to - viewIx) === 1 && xf.s === 1) {
      window.clearTimeout(turnT.current);
      setTurn({ id: Date.now(), dir: d > 0 ? 1 : -1, from: slotsFor(viewIx), to: slotsFor(to) });
      turnT.current = window.setTimeout(() => setTurn(null), TURN_MS + 40);
    } else setTurn(null);
    setViewIx(to);
  };
  useEffect(() => () => window.clearTimeout(turnT.current), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (['ArrowRight', 'PageDown', ' '].includes(e.key)) {
        e.preventDefault();
        go(1);
      } else if (['ArrowLeft', 'PageUp'].includes(e.key)) {
        e.preventDefault();
        go(-1);
      } else if (e.key === 'Escape') {
        if (spyglass) setSpyglass(false);
        else if (narrateOpen) setNarrateOpen(false);
        else if (theater) setTheater(false);
      } else if (e.key === 't') setTheater((t) => !t);
      else if (e.key === '1' || e.key === '2') setTwoRef.current(e.key === '2');
      else if (e.key === 'm') setSpyglass((s) => !s);
      if (!theater) pokeHud();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ---- layout ----------------------------------------------------------------
  const viewPages = useMemo(
    () => (views[viewIx] ?? []).map((i) => pages?.[i]).filter(Boolean) as Page[],
    [views, viewIx, pages],
  );
  const spyTargets = useMemo(
    () => viewPages.map((p, i) => ({ page: p, getEl: () => pageEls.current[i] ?? null })),
    [viewPages],
  );
  // Cover on a spread sits right of the spine, a lone last page on the left — like a real book.
  const slots = useMemo(() => slotsFor(viewIx), [slotsFor, viewIx]);

  // ---- narration -------------------------------------------------------------
  const viewClips = useMemo(
    () => viewPages.flatMap((p) => (voices.get(p.pageIndex) ? [{ pageIndex: p.pageIndex, blob: voices.get(p.pageIndex)!.audioBlob }] : [])),
    [viewPages, voices],
  );
  const toggleNarration = () => (narration.playing ? stopNarration() : void playNarration(viewClips));
  // Stop on page change; optionally auto-play the new page's narration after the turn lands.
  const clipKey = viewClips.map((c) => c.pageIndex).join(',');
  useEffect(() => {
    stopNarration();
    if (!autoPlay || narrateOpen || !viewClips.length) return;
    const t = window.setTimeout(() => void playNarration(viewClips), TURN_MS + 120);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewIx, clipKey, autoPlay]);

  // ---- gestures: swipe, tap-edges, double-tap zoom, pinch & pan --------------
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const g = useRef<{
    mode: 'none' | 'swipe' | 'pan' | 'pinch';
    sx: number; sy: number; t: number; moved: boolean;
    startXf: Xf; startDist: number; startMid: { x: number; y: number };
  }>({ mode: 'none', sx: 0, sy: 0, t: 0, moved: false, startXf: xf, startDist: 1, startMid: { x: 0, y: 0 } });
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);
  const tapT = useRef(0);

  const clampXf = useCallback(
    (n: Xf): Xf => {
      const s = clamp(n.s, 1, MAX_ZOOM);
      if (s <= 1.001) return { s: 1, x: 0, y: 0 };
      return { s, x: clamp(n.x, stageW - stageW * s, 0), y: clamp(n.y, stageH - stageH * s, 0) };
    },
    [stageW, stageH],
  );

  const zoomAt = (px: number, py: number, s: number, from: Xf): Xf => {
    const cx = (px - from.x) / from.s;
    const cy = (py - from.y) / from.s;
    return clampXf({ s, x: px - cx * s, y: py - cy * s });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (spyglass) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const st = g.current;
    if (ptrs.current.size === 1) {
      Object.assign(st, { mode: xf.s > 1 ? 'pan' : 'swipe', sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false, startXf: xf });
    } else if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()];
      Object.assign(st, {
        mode: 'pinch',
        moved: true,
        startXf: xf,
        startDist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        startMid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      });
      setDragX(0);
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!ptrs.current.has(e.pointerId)) return;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const st = g.current;
    const dx = e.clientX - st.sx;
    const dy = e.clientY - st.sy;
    if (Math.hypot(dx, dy) > 8) st.moved = true;
    if (st.mode === 'swipe') {
      if (Math.abs(dx) > Math.abs(dy)) setDragX(dx);
    } else if (st.mode === 'pan') {
      setXf(clampXf({ ...st.startXf, x: st.startXf.x + dx, y: st.startXf.y + dy }));
    } else if (st.mode === 'pinch' && ptrs.current.size >= 2) {
      const [a, b] = [...ptrs.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const s = clamp((st.startXf.s * dist) / st.startDist, 0.9, MAX_ZOOM);
      const cx = (st.startMid.x - st.startXf.x) / st.startXf.s;
      const cy = (st.startMid.y - st.startXf.y) / st.startXf.s;
      const n = { s, x: mid.x - cx * s, y: mid.y - cy * s };
      setXf(s < 1 ? n : clampXf(n));
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!ptrs.current.has(e.pointerId)) return;
    ptrs.current.delete(e.pointerId);
    const st = g.current;
    if (st.mode === 'pinch') {
      if (ptrs.current.size === 1) {
        // Continue as a pan with the remaining finger.
        const [p] = [...ptrs.current.values()];
        setXf((cur) => {
          const c = clampXf(cur);
          Object.assign(st, { mode: 'pan', sx: p.x, sy: p.y, startXf: c, moved: true });
          return c;
        });
      } else {
        setXf((cur) => clampXf(cur));
        st.mode = 'none';
      }
      return;
    }
    if (ptrs.current.size > 0) return;
    const dx = e.clientX - st.sx;
    const dt = performance.now() - st.t;
    if (st.mode === 'swipe') {
      setDragX(0);
      const fast = Math.abs(dx) / Math.max(dt, 1) > 0.5;
      if (st.moved && (Math.abs(dx) > Math.min(90, stageW * 0.18) || (fast && Math.abs(dx) > 30))) {
        go(dx < 0 ? 1 : -1);
        st.mode = 'none';
        return;
      }
    }
    st.mode = 'none';
    if (st.moved || dt > 350) return;
    handleTap(e.clientX, e.clientY);
  };

  const handleTap = (x: number, y: number) => {
    const now = performance.now();
    const prev = lastTap.current;
    if (prev && now - prev.t < 300 && Math.hypot(x - prev.x, y - prev.y) < 40) {
      // Double tap → toggle zoom at point.
      window.clearTimeout(tapT.current);
      lastTap.current = null;
      setXf((cur) => (cur.s > 1 ? { s: 1, x: 0, y: 0 } : zoomAt(x, y, 2.5, cur)));
      return;
    }
    lastTap.current = { t: now, x, y };
    const edge = stageW * 0.22;
    if (xf.s === 1 && x < edge) {
      go(-1);
      return;
    }
    if (xf.s === 1 && x > stageW - edge) {
      go(1);
      return;
    }
    // Centre tap toggles the HUD (deferred so a double-tap can win).
    window.clearTimeout(tapT.current);
    tapT.current = window.setTimeout(() => {
      setHud((h) => {
        if (h) {
          window.clearTimeout(hudT.current);
          return false;
        }
        pokeHud();
        return true;
      });
    }, 260);
  };

  const onWheel = (e: React.WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return; // trackpad pinch arrives as ctrl+wheel
    const s = xf.s * Math.exp(-e.deltaY * 0.01);
    setXf(zoomAt(e.clientX, e.clientY, s, xf));
  };

  // ---- 1 / 2 pages (landscape only) -------------------------------------------
  const [hint, setHint] = useState<string | null>(null);
  const hintT = useRef(0);
  const showHint = (msg: string) => {
    setHint(msg);
    window.clearTimeout(hintT.current);
    hintT.current = window.setTimeout(() => setHint(null), 2600);
  };
  useEffect(() => () => window.clearTimeout(hintT.current), []);
  const setTwoPages = (two: boolean) => {
    setTurn(null);
    if (!landscape) {
      showHint('Turn your device sideways to see two pages side by side');
      return;
    }
    if (two && !pairable) {
      showHint('These pages are already full two-page spreads, so each one fills the screen on its own');
      return;
    }
    if (two === spread) return;
    void db.books.update(bookId, { spreadMode: two ? 'spread' : 'single' });
    pokeHud();
  };
  /** Wrong pages facing each other? Shift every pair by one page. */
  const shiftPairs = () => {
    setTurn(null);
    void db.books.update(bookId, { coverSolo: !coverSolo });
    showHint(coverSolo ? 'Pages now pair 1–2, 3–4…' : 'First page now stands alone, then 2–3, 4–5…');
    pokeHud();
  };
  const setTwoRef = useRef(setTwoPages);
  setTwoRef.current = setTwoPages;

  if (book === null || (book === undefined && pages?.length === 0)) {
    return (
      <div className="grid h-dvh-full place-items-center p-6 text-center">
        <div>
          <p className="font-serif text-2xl">This book isn’t on your shelf.</p>
          <button className="tap mt-4 text-amber" onClick={() => navigate({ name: 'shelf' })}>Back to the shelf</button>
        </div>
      </div>
    );
  }

  const redrawKey = `${viewIx}|${xf.s.toFixed(3)}|${xf.x.toFixed(1)}|${xf.y.toFixed(1)}|${vp.w}x${vp.h}|${spread}`;

  return (
    <div className="h-dvh-full relative overflow-hidden bg-espresso" onPointerMove={(e) => e.pointerType === 'mouse' && !theater && pokeHud()}>
      {/* Stage */}
      <div
        ref={stageRef}
        className="absolute inset-0 select-none"
        style={{ touchAction: 'none' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
      >
        <div
          className="absolute left-0 top-0 h-full w-full origin-top-left"
          style={{
            transform: `translate3d(${xf.x + dragX}px, ${xf.y}px, 0) scale(${xf.s})`,
            transition: g.current.mode === 'none' ? 'transform 220ms ease-out' : 'none',
          }}
        >
          {turn ? (
            <PageTurnLayer key={turn.id} turn={turn} urlFor={urlFor} />
          ) : (
            <>
              {slots.map((slot, i) => (
                <StaticPage
                  key={slot.page.id}
                  slot={slot}
                  urlFor={urlFor}
                  showGutter={spread}
                  imgRef={(el) => {
                    pageEls.current[i] = el;
                  }}
                />
              ))}
              {spread && <SpineCrease slots={slots} />}
            </>
          )}
        </div>
        {!pages && <p className="absolute inset-0 grid place-items-center text-parchment-dim">Opening book…</p>}

        {spyglass && pages && (
          <Spyglass targets={spyTargets} onClose={() => setSpyglass(false)} redrawKey={redrawKey} />
        )}
      </div>

      {/* Top HUD */}
      <div
        className={`absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-black/75 to-transparent pt-safe transition-opacity duration-300 ${
          hud ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div className="px-safe flex items-center gap-1 py-1">
          <IconButton label="Back to shelf" onClick={() => navigate({ name: 'shelf' })}>
            <IconBack />
          </IconButton>
          <div className="min-w-0 flex-1 px-1">
            <h1 className="truncate font-serif text-lg text-parchment">{book?.title}</h1>
          </div>
          {landscape && pages && pages.length > 1 ? (
            <>
              <PagesToggle two={spread} onChange={setTwoPages} compact={vp.w < 700} />
              {spread && (
                <IconButton label="Shift page pairs (if the wrong pages face each other)" onClick={shiftPairs}>
                  <IconShift />
                </IconButton>
              )}
            </>
          ) : (
            pages && pages.length > 1 && vp.w >= 480 && (
              <IconButton label="Two-page spread (landscape only)" onClick={() => setTwoPages(true)} className="opacity-60">
                <IconSpread />
              </IconButton>
            )
          )}
          <IconButton label="Spyglass magnifier" active={spyglass} onClick={() => { setSpyglass(!spyglass); pokeHud(); }}>
            <IconSpyglass />
          </IconButton>
          <IconButton label="Bedtime sounds" active={playing} onClick={() => setAudioOpen(true)}>
            <IconMoon />
          </IconButton>
          <IconButton label="Record narration" active={narrateOpen} onClick={() => { setSpyglass(false); setNarrateOpen(!narrateOpen); }}>
            <IconMic />
          </IconButton>
          <IconButton label="Theater / TV view" onClick={() => { setSpyglass(false); setNarrateOpen(false); setTheater(true); }}>
            <IconTV />
          </IconButton>
          <IconButton
            label="Fullscreen"
            className="hidden sm:grid"
            onClick={() => (document.fullscreenElement ? exitFullscreen() : requestFullscreen())}
          >
            <IconFullscreen />
          </IconButton>
        </div>
      </div>

      {/* Bottom HUD — Prev/Next stay reachable even while the spyglass locks swipes */}
      <div
        className={`absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/75 to-transparent pb-safe transition-opacity duration-300 ${
          hud || spyglass ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div className="px-safe flex items-center gap-2 py-2">
          <IconButton label="Previous page" disabled={!canPrev} onClick={() => { go(-1); pokeHud(); }} className="bg-black/30">
            <IconBack />
          </IconButton>
          <input
            aria-label="Page"
            type="range"
            min={0}
            max={Math.max(0, views.length - 1)}
            value={viewIx}
            onChange={(e) => { setTurn(null); setViewIx(parseInt(e.target.value, 10)); setXf({ s: 1, x: 0, y: 0 }); pokeHud(); }}
            className="flex-1"
          />
          <span className="min-w-16 text-center text-sm tabular-nums text-parchment-dim">
            {pages ? `${(views[viewIx] ?? [0]).map((i) => i + 1).join('–')} / ${pages.length}` : ''}
          </span>
          <IconButton label="Next page" disabled={!canNext} onClick={() => { go(1); pokeHud(); }} className="bg-black/30">
            <IconNext />
          </IconButton>
        </div>
      </div>

      {/* Warm "Play Narration" pill when this page has a parent's recording */}
      {!theater && !narrateOpen && viewClips.length > 0 && (hud || narration.playing) && (
        <div className="pointer-events-none fixed inset-x-0 z-30 flex justify-center" style={{ bottom: 'calc(max(env(safe-area-inset-bottom), 0.5rem) + 68px)' }}>
          <button
            type="button"
            onClick={() => { toggleNarration(); pokeHud(); }}
            className="tap pointer-events-auto inline-flex items-center gap-2 rounded-full bg-amber px-5 text-sm font-semibold text-espresso shadow-[0_8px_24px_rgba(232,155,60,0.35)]"
          >
            {narration.playing ? <IconStop size={16} /> : <IconPlay size={16} />}
            {narration.playing ? 'Stop Narration' : 'Play Narration'}
          </button>
        </div>
      )}

      {narrateOpen && pages && !theater && (
        <NarrationPanel
          bookId={bookId}
          pages={viewPages}
          voices={voices}
          autoPlay={autoPlay}
          onAutoPlay={(v) => {
            setAutoPlay(v);
            void kvSet('narrationAutoplay', v);
          }}
          onClose={() => setNarrateOpen(false)}
        />
      )}

      {theater && pages && (
        <TheaterMode
          pages={viewPages}
          urlFor={urlFor}
          canPrev={canPrev}
          canNext={canNext}
          onPrev={() => go(-1)}
          onNext={() => go(1)}
          onExit={() => setTheater(false)}
          onOpenAudio={() => setAudioOpen(true)}
          audioActive={playing}
          narration={{ available: viewClips.length > 0, playing: narration.playing, toggle: toggleNarration }}
          twoPages={landscape && (pages?.length ?? 0) > 1 ? { on: spread, set: setTwoPages } : null}
        />
      )}

      {hint && (
        <div className="pointer-events-none fixed inset-x-0 top-1/2 z-50 flex -translate-y-1/2 justify-center px-6" role="status">
          <span className="rounded-2xl bg-black/80 px-5 py-3 text-center text-sm text-parchment shadow-xl ring-1 ring-white/10">↻ {hint}</span>
        </div>
      )}

      <AudioPanel open={audioOpen} onClose={() => { setAudioOpen(false); pokeHud(); }} />
    </div>
  );
}
