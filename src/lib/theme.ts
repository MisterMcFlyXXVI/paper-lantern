import { useSyncExternalStore } from 'react';

/**
 * Interface theme: "sunlit" (Shire Meadow, the default), "twilight" (Midnight
 * Woods, for a dark bedroom), "greenroom" (The Great Green Room, mid-century
 * gouache picture-book colors) or "circus" (Circus McGurkus, vintage circus
 * posters on newsprint). Saved in localStorage, not in
 * the book database, and applied as <html data-theme>. index.html applies it
 * before the first paint so the app never flashes the wrong colors.
 */
export type Theme = 'sunlit' | 'twilight' | 'greenroom' | 'circus';

export const THEMES: { id: Theme; name: string; blurb: string; swatch: string[] }[] = [
  { id: 'sunlit', name: 'Shire Meadow', blurb: 'Sunlit parchment, moss and honey oak', swatch: ['#F3EBDA', '#567850', '#C97A34', '#C49660'] },
  { id: 'twilight', name: 'Midnight Woods', blurb: 'Deep pine and lantern amber, for a dark room', swatch: ['#1B221B', '#262E24', '#E89B3C', '#9C6F3E'] },
  { id: 'greenroom', name: 'The Great Green Room', blurb: 'Velvety gouache green, a night window, hearth red', swatch: ['#1E5E3B', '#17243E', '#C44332', '#E8AE34'] },
  { id: 'circus', name: 'Circus McGurkus', blurb: 'Vintage circus posters on vanilla newsprint', swatch: ['#FAF0D7', '#D63A2C', '#1B858F', '#F0B429'] },
];

const KEY = 'pl-theme';
const BAR: Record<Theme, string> = { sunlit: '#F3EBDA', twilight: '#1B221B', greenroom: '#1E5E3B', circus: '#FAF0D7' };
const listeners = new Set<() => void>();

function read(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'twilight' || v === 'greenroom' || v === 'circus' ? v : 'sunlit';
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
