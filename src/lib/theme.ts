import { useSyncExternalStore } from 'react';

/**
 * Interface theme: "sunlit" (Shire Meadow, the default), "twilight" (Midnight
 * Woods, for a dark bedroom) or "greenroom" (The Great Green Room, mid-century
 * gouache picture-book colors). Saved in localStorage, not in
 * the book database, and applied as <html data-theme>. index.html applies it
 * before the first paint so the app never flashes the wrong colors.
 */
export type Theme = 'sunlit' | 'twilight' | 'greenroom';

export const THEMES: { id: Theme; name: string; blurb: string; swatch: string[] }[] = [
  { id: 'sunlit', name: 'Shire Meadow', blurb: 'Sunlit parchment, moss and honey oak', swatch: ['#F3EBDA', '#567850', '#C97A34', '#C49660'] },
  { id: 'twilight', name: 'Midnight Woods', blurb: 'Deep pine and lantern amber, for a dark room', swatch: ['#1B221B', '#262E24', '#E89B3C', '#9C6F3E'] },
  { id: 'greenroom', name: 'The Great Green Room', blurb: 'Bold gouache greens, night-sky blue, hearth red', swatch: ['#1C633B', '#15223B', '#C93E2B', '#F2B938'] },
];

const KEY = 'pl-theme';
const BAR: Record<Theme, string> = { sunlit: '#F3EBDA', twilight: '#1B221B', greenroom: '#1C633B' };
const listeners = new Set<() => void>();

function read(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'twilight' || v === 'greenroom' ? v : 'sunlit';
  } catch {
    return 'sunlit';
  }
}

let current: Theme = typeof window === 'undefined' ? 'sunlit' : read();

function apply(t: Theme) {
  const root = document.documentElement;
  root.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[t]);
}

if (typeof document !== 'undefined') apply(current);

export function setTheme(t: Theme) {
  current = t;
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* private mode: the choice lasts for this visit */
  }
  apply(t);
  listeners.forEach((l) => l());
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => 'sunlit',
  );
}
