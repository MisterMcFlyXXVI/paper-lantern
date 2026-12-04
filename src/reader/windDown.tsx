/**
 * Bedtime Wind-Down: over 10, 15 or 20 minutes the screen slowly turns warmer
 * and dimmer, so the glow softens as little eyes get heavy.
 *
 * Two full-screen, pointer-transparent layers sit above everything (reader,
 * TV view, panels). Only their opacity changes, every few seconds with a
 * matching linear CSS transition, so the ramp is smooth and runs on the GPU
 * compositor without repainting the pages.
 *
 * Brightness budget at full strength (≈20% darker overall):
 *   - warm layer: amber #FF9D4D, mix-blend-mode multiply, opacity 0.25
 *     → luminance × (1 − 0.25 × (1 − 0.675)) ≈ × 0.92, and it cuts blue light most
 *   - dim layer: black, opacity 0.13 → × 0.87
 *   together ≈ × 0.80
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { kvGet, kvSet } from '../db/db';

export type WindMinutes = 0 | 10 | 15 | 20;
interface WindState {
  minutes: WindMinutes;
  startedAt: number;
}

const TICK_MS = 4000;
/** A wind-down left on for this long after it finished resets (e.g. the next evening). */
const STALE_AFTER_MS = 3 * 60 * 60 * 1000;

let state: WindState = { minutes: 0, startedAt: 0 };
const subs = new Set<() => void>();
const set = (s: WindState) => {
  state = s;
  subs.forEach((f) => f());
  void kvSet('windDown', s);
};

let loaded = false;
function load() {
  if (loaded) return;
  loaded = true;
  void kvGet<WindState>('windDown', state).then((s) => {
    const over = s.startedAt + s.minutes * 60_000;
    if (s.minutes && Date.now() - over > STALE_AFTER_MS) set({ minutes: 0, startedAt: 0 });
    else {
      state = s;
      subs.forEach((f) => f());
    }
  });
}

export function startWindDown(minutes: WindMinutes) {
  set({ minutes, startedAt: minutes ? Date.now() : 0 });
}

export function useWindDown() {
  load();
  const s = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => state,
  );
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!s.minutes) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(id);
  }, [s.minutes, s.startedAt]);
  const total = s.minutes * 60_000;
  const level = s.minutes ? Math.min(1, Math.max(0, (now - s.startedAt) / total)) : 0;
  const remainingMin = s.minutes ? Math.max(0, Math.ceil((s.startedAt + total - now) / 60_000)) : 0;
  return { minutes: s.minutes, level, remainingMin, start: startWindDown };
}

export function WindDownOverlay() {
  const { minutes, level } = useWindDown();
  // Fade in from 0 on start; afterwards each tick eases to the next step.
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(minutes ? level : 0));
    return () => cancelAnimationFrame(id);
  }, [minutes, level]);
  const layer = (style: React.CSSProperties) => (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0"
      style={{ zIndex: 70, willChange: 'opacity', transform: 'translateZ(0)', transition: `opacity ${minutes ? TICK_MS : 1200}ms linear`, ...style }}
    />
  );
  return (
    <>
      {layer({ background: '#FF9D4D', mixBlendMode: 'multiply', opacity: 0.25 * shown })}
      {layer({ background: '#000', opacity: 0.13 * shown })}
    </>
  );
}
