import { useSyncExternalStore } from 'react';

/**
 * Interface theme: "sunlit" (Sunlit Meadow & Parchment, the default) or
 * "twilight" (Twilight Woods, for a dark bedroom). Saved in localStorage, not in
 * the book database, and applied as <html data-theme>. index.html applies it
 * before the first paint so the app never flashes the wrong colors.
 */
export type Theme = 'sunlit' | 'twilight';

const KEY = 'pl-theme';
const BAR: Record<Theme, string> = { sunlit: '#F3EBDA', twilight: '#1B221B' };
const listeners = new Set<() => void>();

function read(): Theme {
  try {
    return localStorage.getItem(KEY) === 'twilight' ? 'twilight' : 'sunlit';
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
