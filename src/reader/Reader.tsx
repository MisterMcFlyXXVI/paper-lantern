import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getPages, getVoiceOvers, kvGet, kvSet, lastLoggedRead, logBookRead } from '../db/db';
import { patchBook } from '../db/safeBlobs';
import type { Page, SpreadMode, TrimMargin, VoiceOver } from '../db/types';
import { navigate } from '../lib/router';
import { onPersist } from '../lib/lifecycle';
import { useViewport } from '../lib/useViewport';
import { clamp } from '../lib/image';
import { buildViews, hasPairs, layoutView, wantsTwoPages, viewIndexForPage, type Slot } from './layout';
import { PagesToggle } from './PagesToggle';
import { ReaderMenu } from './ReaderMenu';
import { WindDownOverlay, useWindDown } from './windDown';
import { BookplateEditor } from '../components/BookplateEditor';
import { KeepsakeSheet } from '../components/KeepsakeSheet';
import { VideoExportModal } from '../components/VideoExportModal';
import { PageTurnLayer, SpineCrease, StaticPage, TURN_FADE_MS, TURN_MS, type Turn } from './PageTurn';
import { NarrationPanel } from './NarrationPanel';
import { playNarration, stopNarration, useNarrationState } from '../audio/voice';
import { usePageURLs } from './usePageURLs';
import { useAutoCrop } from './useAutoCrop';
import { CropCheck } from './CropCheck';
import { Spyglass } from './Spyglass';
import { Filmstrip } from './Filmstrip';
import { TheaterMode, requestFullscreen, exitFullscreen } from './TheaterMode';
import { AudioPanel } from '../audio/AudioPanel';
import { useAudioState } from '../audio/engine';
import { IconButton } from '../components/ui';
import { IconBack, IconCheck, IconFullscreen, IconMic, IconMoon, IconMore, IconNext, IconPause, IconPlay, IconShift, IconSunset, IconSpread, IconSpyglass, IconStop, IconTV } from '../components/Icons';

const HUD_TIMEOUT = 3000;
const MAX_ZOOM = 5;
/** Zoomed in past this, one-finger drags pan the page and never turn it. */
const TURN_LOCK_ZOOM = 1.05;

interface Xf { s: number; x: number; y: number }

export function Reader({ bookId }: { bookId: string }) {
  const book = useLiveQuery(() => db.books.get(bookId), [bookId]);
  const [storedPages, setPages] = useState<Page[] | undefined>();
  const vp = useViewport();
  const stageRef = useRef<HTMLDivElement>(null);
  const pageEls = useRef<(HTMLImageElement | null)[]>([]);

  const [viewIx, setViewIx] = useState(0);
  const [hud, setHud] = useState(true);
  const [spyglass, setSpyglass] = useState(false);
  const [theater, setTheater] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [xf, setXf] = useState<Xf>({ s: 1, x: 0, y: 0 });
  const audio = useAudioState();
  const playing = Object.values(audio.active).some(Boolean);
  const [turn, setTurn] = useState<Turn | null>(null);
  const turnT = useRef(0);
  const [narrateOpen, setNarrateOpen] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const narration = useNarrationState();
  const voiceList = useLiveQuery(() => getVoiceOvers(bookId), [bookId]);
  const voices = useMemo(() => new Map<number, VoiceOver>((voiceList ?? []).map((v) => [v.pageIndex, v])), [voiceList]);
  const showHintRef = useRef<(msg: string) => void>(() => {});
  const [menuOpen, setMenuOpen] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [plateOpen, setPlateOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const wind = useWindDown();
  const [strip, setStrip] = useState(false);
  const trim: TrimMargin = book?.trimMargin ?? 0;
  const pages = useAutoCrop(storedPages, trim === 'auto', book?.currentPage ?? 0);
  const lastLogged = useLiveQuery(() => lastLoggedRead(bookId), [bookId]);
  const loggedRecently = !!lastLogged && Date.now() - lastLogged < 12 * 3600 * 1000;
  // Read-Along: hands-free page turning (voice, then 1.2s, then the next page).
  type ReadAlong = 'off' | 'playing' | 'paused';
  const [readAlong, setReadAlong] = useState<ReadAlong>('off');
  const [dwellSec, setDwellSec] = useState<10 | 15 | 20>(15);
  const [dwellRun, setDwellRun] = useState<{ id: number; ms: number } | null>(null);
  const [theaterSpy, setTheaterSpy] = useState(false);
  useEffect(() => {
    void kvGet<10 | 15 | 20>('readAlongDwell', 15).then(setDwellSec);
  }, []);

  useEffect(() => {
    void kvGet('narrationAutoplay', false).then(setAutoPlay);
    return () => stopNarration();
  }, []);

  const [pagesRev, setPagesRev] = useState(0);
  useEffect(() => {
    let alive = true;
    getPages(bookId).then((p) => alive && setPages(p));
    return () => {
      alive = false;
    };
  }, [bookId, pagesRev]);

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
    return patchBook(bookId, { currentPage: pageRef.current, updatedAt: Date.now(), lastReadAt: Date.now() });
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
    if (audioOpen || narrateOpen || strip) {
      window.clearTimeout(hudT.current);
      setHud(true);
    } else pokeHud();
  }, [audioOpen, narrateOpen, strip, pokeHud]);

  // ---- navigation ------------------------------------------------------------
  const canPrev = viewIx > 0;
  const canNext = viewIx < views.length - 1;
  const reduceMotion = useMemo(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, []);
  const stageW = vp.w;
  const stageH = vp.h;
  const pad = Math.min(stageW, stageH) * 0.025;
  /** Where a view's pages sit in a w×h frame (shared with TV view so turns match). */
  const layoutPages = useCallback(
    (vpages: Page[], w: number, h: number, framePad: number): Slot[] => {
      // The cover is the first real page (a bookplate may come before it).
      const coverIx = pages?.findIndex((p) => p.kind !== 'bookplate') ?? 0;
      const isCover = coverSolo && vpages.length === 1 && vpages[0].pageIndex === coverIx;
      return layoutView(vpages, spread, isCover, pages?.length ?? 0, w, h, framePad);
    },
    [pages, spread, coverSolo],
  );
  const slotsFor = useCallback(
    (ix: number): Slot[] => {
      const vpages = (views[ix] ?? []).map((i) => pages?.[i]).filter(Boolean) as Page[];
      return layoutPages(vpages, stageW, stageH, pad);
    },
    [views, pages, layoutPages, stageW, stageH, pad],
  );

  const go = (d: number) => {
    const to = clamp(viewIx + d, 0, Math.max(0, views.length - 1));
    if (to === viewIx) return;
    setXf({ s: 1, x: 0, y: 0 });
    // Tactile 3D turn for single steps in the normal reader (not while zoomed/inspecting).
    if (!reduceMotion && !theater && !spyglass && Math.abs(to - viewIx) === 1 && xf.s <= TURN_LOCK_ZOOM) {
      window.clearTimeout(turnT.current);
      setTurn({ id: Date.now(), dir: d > 0 ? 1 : -1, from: slotsFor(viewIx), to: slotsFor(to) });
      turnT.current = window.setTimeout(() => setTurn(null), TURN_MS + TURN_FADE_MS + 40);
    } else setTurn(null);
    setViewIx(to);
  };
  useEffect(() => () => window.clearTimeout(turnT.current), []);
  const goRef = useRef(go);
  goRef.current = go;
  const turnedAt = useRef(0);
  turnedAt.current = turn ? turn.id : turnedAt.current;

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
      else if (e.key === 'r') toggleReadAlongRef.current();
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
    if (readAlongRef.current !== 'off') return; // Read-Along drives narration itself
    stopNarration();
    if (!autoPlay || narrateOpen || !viewClips.length) return;
    const t = window.setTimeout(() => void playNarration(viewClips), TURN_MS + 120);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewIx, clipKey, autoPlay]);

  // ---- Read-Along: hands-free auto-advance ------------------------------------
  const readAlongRef = useRef(readAlong);
  readAlongRef.current = readAlong;
  const pauseReadAlong = useCallback((why?: string) => {
    if (readAlongRef.current !== 'playing') return;
    setReadAlong('paused');
    stopNarration();
    if (why) showHintRef.current(why);
  }, []);
  const toggleReadAlong = () => {
    if (readAlong === 'playing') pauseReadAlong();
    else {
      setSpyglass(false);
      setNarrateOpen(false);
      setXf({ s: 1, x: 0, y: 0 });
      setReadAlong('playing');
    }
    pokeHud();
  };
  const toggleReadAlongRef = useRef(toggleReadAlong);
  toggleReadAlongRef.current = toggleReadAlong;
  const atEnd = viewIx >= views.length - 1;
  useEffect(() => {
    if (readAlong !== 'playing' || !pages) return;
    let cancelled = false;
    let timer = 0;
    const advance = () => {
      if (cancelled) return;
      if (atEnd) {
        setReadAlong('off');
        showHintRef.current('The end — sweet dreams');
        return;
      }
      goRef.current(1);
    };
    const dwell = () => {
      const ms = dwellSec * 1000;
      setDwellRun({ id: Date.now(), ms });
      timer = window.setTimeout(advance, ms);
    };
    // Let a page-turn animation land before speaking.
    const settle = Date.now() - turnedAt.current < TURN_MS + 100 ? TURN_MS + 150 : 250;
    const start = window.setTimeout(async () => {
      if (cancelled) return;
      if (!viewClips.length) return dwell();
      setDwellRun(null);
      const end = await playNarration(viewClips);
      if (cancelled) return;
      if (end === 'ended') timer = window.setTimeout(advance, 1200);
      else if (end === 'error') dwell(); // playback blocked: fall back to the page timer
    }, settle);
    return () => {
      cancelled = true;
      window.clearTimeout(start);
      window.clearTimeout(timer);
      setDwellRun(null);
      stopNarration();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readAlong, viewIx, clipKey, dwellSec, !!pages]);

  // Looking closely or recording pauses the hands-free mode.
  useEffect(() => {
    if (spyglass || theaterSpy) pauseReadAlong('Read-Along paused while the Spyglass is out');
  }, [spyglass, theaterSpy, pauseReadAlong]);
  useEffect(() => {
    if (narrateOpen) pauseReadAlong();
  }, [narrateOpen, pauseReadAlong]);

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
    // Touching or panning the page takes back control from Read-Along.
    pauseReadAlong('Read-Along paused — tap ▶ to carry on');
    e.currentTarget.setPointerCapture(e.pointerId);
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const st = g.current;
    if (ptrs.current.size === 1) {
      Object.assign(st, { mode: xf.s > TURN_LOCK_ZOOM ? 'pan' : 'swipe', sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false, startXf: xf });
    } else if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()];
      Object.assign(st, {
        mode: 'pinch',
        moved: true,
        startXf: xf,
        startDist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        startMid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      });
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!ptrs.current.has(e.pointerId)) return;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const st = g.current;
    const dx = e.clientX - st.sx;
    const dy = e.clientY - st.sy;
    if (Math.hypot(dx, dy) > 8) st.moved = true;
    // Pages stay perfectly still under a swipe; the turn happens on release.
    if (st.mode === 'pan') {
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
    if (xf.s <= TURN_LOCK_ZOOM && x < edge) {
      go(-1);
      return;
    }
    if (xf.s <= TURN_LOCK_ZOOM && x > stageW - edge) {
      go(1);
      return;
    }
    // Centre tap toggles the HUD (deferred so a double-tap can win).
    window.clearTimeout(tapT.current);
    tapT.current = window.setTimeout(() => {
      setStrip(false);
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
  showHintRef.current = showHint;
  const setTwoPages = (two: boolean) => {
    setTurn(null);
    pokeHud();
    if (!landscape) {
      showHint('↻ Turn your device sideways to see two pages side by side');
      return;
    }
    if (two && !pairable) {
      showHint('These pages are already full two-page spreads, so each one fills the screen on its own');
      return;
    }
    if (two === spread) {
      showHint(two ? 'Already showing two pages side by side' : 'Already showing one page at a time');
      return;
    }
    // On the cover (or the bookplate before it) both views look alike, because the
    // cover stands alone like a real book. Going to two pages there would seem to do
    // nothing, so open the book to its first pair of facing pages instead.
    const coverIx = Math.max(0, pages?.findIndex((p) => p.kind !== 'bookplate') ?? 0);
    const here = views[viewIx]?.[0] ?? 0;
    const firstPair = coverIx + 1;
    if (two && coverSolo && here <= coverIx && pages && firstPair < pages.length) {
      pageRef.current = firstPair;
      showHint(`The cover stands on its own, like a real book — here are pages ${firstPair + 1}–${Math.min(firstPair + 2, pages.length)}`);
    } else showHint(two ? 'Two pages side by side' : 'One page at a time');
    void patchBook(bookId, { spreadMode: two ? 'spread' : 'single' });
  };
  /** Wrong pages facing each other? Shift every pair by one page. */
  const shiftPairs = () => {
    setTurn(null);
    void patchBook(bookId, { coverSolo: !coverSolo });
    showHint(coverSolo ? 'Pages now pair 1–2, 3–4…' : 'First page now stands alone, then 2–3, 4–5…');
    pokeHud();
  };
  const setTwoRef = useRef(setTwoPages);
  setTwoRef.current = setTwoPages;

  /** Log this book in "Books Read" (from its last page or the ⋯ menu). */
  const markFinished = async () => {
    if (!book) return;
    await logBookRead(book);
    showHint(`“${book.title}” is in your Books Read log ✦`);
  };
  const setTrim = (t: TrimMargin) => {
    void patchBook(bookId, { trimMargin: t });
  };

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
    <div
      className="scope-dark h-dvh-full relative overflow-hidden bg-espresso"
      style={{ '--page-zoom': trim === 'auto' ? 1 : 1 / (1 - (2 * trim) / 100) } as React.CSSProperties}
      onPointerMove={(e) => e.pointerType === 'mouse' && !theater && pokeHud()}
    >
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
            transform: `translate3d(${xf.x}px, ${xf.y}px, 0) scale(${xf.s})`,
            transition: g.current.mode === 'none' ? 'transform 220ms ease-out' : 'none',
          }}
        >
          {/* The still pages are always drawn, so they're painted before a turn
              ends; the turn plays on top of them and then fades into them. */}
          <div className="absolute inset-0 isolate">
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
          </div>
          {turn && <PageTurnLayer key={turn.id} turn={turn} urlFor={urlFor} />}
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
            <h1 className={`truncate font-serif text-lg text-parchment ${vp.w < 400 ? 'sr-only' : ''}`}>{book?.title}</h1>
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
          {vp.w >= 480 && (
            <IconButton
              label={wind.minutes ? `Bedtime wind-down: ${wind.minutes} min` : 'Bedtime wind-down'}
              active={wind.minutes > 0}
              onClick={() => setMenuOpen(true)}
            >
              <IconSunset />
            </IconButton>
          )}
          <IconButton
            label="Fullscreen"
            className="hidden sm:grid"
            onClick={() => (document.fullscreenElement ? exitFullscreen() : requestFullscreen())}
          >
            <IconFullscreen />
          </IconButton>
          <IconButton label="More reading options" active={menuOpen} onClick={() => setMenuOpen(true)}>
            <IconMore />
          </IconButton>
        </div>
      </div>

      {/* Bottom HUD — Prev/Next stay reachable even while the spyglass locks swipes */}
      <div
        className={`absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/75 to-transparent pb-safe transition-opacity duration-300 ${
          hud || spyglass ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        {strip && pages && (
          <Filmstrip
            pages={pages}
            views={views}
            viewIx={viewIx}
            onJump={(ix) => {
              setTurn(null);
              setXf({ s: 1, x: 0, y: 0 });
              setViewIx(ix);
              setStrip(false);
            }}
          />
        )}
        <div className="px-safe flex items-center gap-2 py-2">
          <IconButton label="Previous page" disabled={!canPrev} onClick={() => { go(-1); pokeHud(); }} className="bg-black/30">
            <IconBack />
          </IconButton>
          <IconButton
            label={readAlong === 'playing' ? 'Pause Read-Along' : readAlong === 'paused' ? 'Resume Read-Along' : 'Start Read-Along (pages turn by themselves)'}
            active={readAlong !== 'off'}
            onClick={toggleReadAlong}
            className="bg-black/30"
          >
            {readAlong === 'playing' ? <IconPause /> : <IconPlay />}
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
          <button
            type="button"
            aria-expanded={strip}
            aria-label={pages ? `Page ${(views[viewIx] ?? [0]).map((i) => i + 1).join('–')} of ${pages.length} — show all pages` : 'Pages'}
            onClick={() => { setStrip((v) => !v); pokeHud(); }}
            className={`tap min-w-16 rounded-full px-2 text-center text-sm tabular-nums transition-colors ${
              strip ? 'bg-[#f2b938]/20 text-[#f2b938] ring-1 ring-[#f2b938]/60' : 'text-parchment-dim active:bg-white/10'
            }`}
          >
            {pages ? `${(views[viewIx] ?? [0]).map((i) => i + 1).join('–')} / ${pages.length}` : ''}
          </button>
          <IconButton label="Next page" disabled={!canNext} onClick={() => { go(1); pokeHud(); }} className="bg-black/30">
            <IconNext />
          </IconButton>
        </div>
      </div>

      {/* Warm "Play Narration" pill when this page has a parent's recording */}
      {!theater && !narrateOpen && !strip && ((readAlong === 'off' && viewClips.length > 0 && (hud || narration.playing)) || (atEnd && !!pages && (hud || readAlong === 'off'))) && (
        <div className="pointer-events-none fixed inset-x-0 z-30 flex flex-wrap justify-center gap-2 px-4" style={{ bottom: 'calc(max(env(safe-area-inset-bottom), 0.5rem) + 68px)' }}>
          {atEnd && pages && (
            <button
              type="button"
              onClick={() => { void markFinished(); pokeHud(); }}
              className={`tap pointer-events-auto inline-flex items-center gap-2 rounded-full px-5 text-sm font-semibold shadow-[0_8px_24px_rgba(0,0,0,0.35)] ${
                loggedRecently ? 'bg-black/60 text-[#f2b938] ring-1 ring-[#f2b938]/50' : 'wash-primary'
              }`}
            >
              <IconCheck size={16} />
              {loggedRecently ? 'Logged in Books Read · log again' : 'Mark Finished · Log Read'}
            </button>
          )}
          {readAlong === 'off' && viewClips.length > 0 && (hud || narration.playing) && (
          <button
            type="button"
            onClick={() => { toggleNarration(); pokeHud(); }}
            className="tap pointer-events-auto inline-flex items-center gap-2 rounded-full bg-amber px-5 text-sm font-semibold text-espresso shadow-[0_8px_24px_rgba(232,155,60,0.35)]"
          >
            {narration.playing ? <IconStop size={16} /> : <IconPlay size={16} />}
            {narration.playing ? 'Stop Narration' : 'Play Narration'}
          </button>
          )}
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
          readAlong={{ state: readAlong, toggle: toggleReadAlong }}
          onSpyglass={setTheaterSpy}
          layout={layoutPages}
        />
      )}

      {/* Read-Along dwell timer: a quiet amber hairline creeping along the bottom edge */}
      {dwellRun && readAlong === 'playing' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 h-[2px]" style={{ zIndex: 65 }} aria-hidden>
          <div
            key={dwellRun.id}
            className="h-full bg-amber/80 shadow-[0_0_6px_rgba(232,155,60,0.7)]"
            style={{ animation: `pl-dwell ${dwellRun.ms}ms linear forwards` }}
            data-testid="dwell-hairline"
          />
        </div>
      )}

      <ReaderMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        wind={wind}
        readAlong={readAlong}
        onToggleReadAlong={toggleReadAlong}
        dwell={dwellSec}
        onDwell={(d) => {
          setDwellSec(d);
          void kvSet('readAlongDwell', d);
        }}
        hasBookplate={!!book?.bookplate}
        trim={trim}
        onTrim={setTrim}
        onCropCheck={() => {
          setMenuOpen(false);
          pauseReadAlong();
          setCropOpen(true);
        }}
        onLogRead={() => {
          setMenuOpen(false);
          void markFinished();
        }}
        onEditPages={() => navigate({ name: 'pages', bookId })}
        onBookplate={() => {
          setMenuOpen(false);
          setPlateOpen(true);
        }}
        onShare={() => {
          setMenuOpen(false);
          setShareOpen(true);
        }}
        onVideo={() => {
          setMenuOpen(false);
          pauseReadAlong();
          setVideoOpen(true);
        }}
      />
      {book && (
        <BookplateEditor
          book={book}
          open={plateOpen}
          onClose={() => setPlateOpen(false)}
          onSaved={(msg) => {
            setPagesRev((r) => r + 1);
            showHint(msg);
          }}
        />
      )}
      {storedPages && (
        <CropCheck
          pages={storedPages}
          start={currentPage}
          auto={trim === 'auto'}
          open={cropOpen}
          onClose={() => setCropOpen(false)}
          onSaved={() => setPagesRev((r) => r + 1)}
        />
      )}
      <KeepsakeSheet book={book ?? null} open={shareOpen} onClose={() => setShareOpen(false)} />
      <VideoExportModal book={book ?? null} open={videoOpen} onClose={() => setVideoOpen(false)} />
      <WindDownOverlay />

      {hint && (
        <div className="pointer-events-none fixed inset-x-0 top-1/2 z-50 flex -translate-y-1/2 justify-center px-6" role="status">
          <span className="rounded-2xl bg-black/80 px-5 py-3 text-center text-sm text-parchment shadow-xl ring-1 ring-white/10">{hint}</span>
        </div>
      )}

      <AudioPanel open={audioOpen} onClose={() => { setAudioOpen(false); pokeHud(); }} />
    </div>
  );
}
