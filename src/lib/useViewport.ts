import { useSyncExternalStore } from 'react';

/**
 * Live window size, shared by every component.
 *
 * iPhone/iPad (especially installed to the Home Screen) are unreliable here:
 * `resize` / `orientationchange` can fire before innerWidth/innerHeight hold the
 * new size, or not fire at all, which left the reader thinking it was still in
 * portrait after a rotation (so the 1 | 2 pages switch did nothing until the
 * app was reopened). So we listen to several independent signals — layout
 * (ResizeObserver), the orientation media query, screen.orientation, returning
 * to the app — and re-measure a few times after each one until the size settles.
 */
type VP = { w: number; h: number };

const read = (): VP => ({ w: window.innerWidth, h: window.innerHeight });
let current: VP = typeof window === 'undefined' ? { w: 0, h: 0 } : read();
const subs = new Set<() => void>();
let timers: number[] = [];
let stopListening: (() => void) | null = null;

function measure() {
  const next = read();
  if (next.w === current.w && next.h === current.h) return;
  current = next;
  subs.forEach((f) => f());
}

/** Measure now, then again as late-arriving size changes settle. */
function poke() {
  measure();
  timers.forEach((t) => window.clearTimeout(t));
  requestAnimationFrame(measure);
  timers = [60, 150, 350, 700, 1200].map((ms) => window.setTimeout(measure, ms));
}

function listen() {
  const offs: (() => void)[] = [];
  const on = (t: EventTarget | null | undefined, type: string) => {
    if (!t) return;
    t.addEventListener(type, poke);
    offs.push(() => t.removeEventListener(type, poke));
  };
  on(window, 'resize');
  on(window, 'orientationchange');
  on(window, 'pageshow');
  on(document, 'visibilitychange');
  on(window.visualViewport, 'resize');
  on(screen.orientation, 'change');
  const mq = window.matchMedia?.('(orientation: landscape)');
  on(mq, 'change');
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(poke);
    ro.observe(document.documentElement);
    offs.push(() => ro.disconnect());
  }
  return () => {
    offs.forEach((f) => f());
    timers.forEach((t) => window.clearTimeout(t));
    timers = [];
  };
}

function subscribe(cb: () => void) {
  subs.add(cb);
  if (!stopListening) stopListening = listen();
  measure();
  return () => {
    subs.delete(cb);
    if (!subs.size && stopListening) {
      stopListening();
      stopListening = null;
    }
  };
}

export function useViewport(): VP {
  return useSyncExternalStore(subscribe, () => current);
}
