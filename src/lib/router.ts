import { useSyncExternalStore } from 'react';

/** Tiny hash router — works on any static host with zero rewrites. */
export type Route =
  | { name: 'shelf' }
  | { name: 'reader'; bookId: string }
  | { name: 'scanner' }
  | { name: 'settings' }
  | { name: 'receiver' };

function parse(): Route {
  if (new URLSearchParams(location.search).has('receiver')) return { name: 'receiver' };
  const h = location.hash.replace(/^#\/?/, '');
  const [a, b] = h.split('/');
  if (a === 'read' && b) return { name: 'reader', bookId: decodeURIComponent(b) };
  if (a === 'scan') return { name: 'scanner' };
  if (a === 'settings') return { name: 'settings' };
  return { name: 'shelf' };
}

let current = parse();
const subs = new Set<() => void>();
window.addEventListener('hashchange', () => {
  current = parse();
  subs.forEach((s) => s());
});

export function useRoute(): Route {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => current,
  );
}

export function navigate(to: Route, replace = false) {
  const hash =
    to.name === 'reader' ? `#/read/${encodeURIComponent(to.bookId)}` : to.name === 'shelf' ? '#/' : `#/${to.name === 'scanner' ? 'scan' : to.name}`;
  if (replace) history.replaceState(null, '', hash);
  else history.pushState(null, '', hash);
  current = parse();
  subs.forEach((s) => s());
}

export function goBack() {
  if (history.length > 1 && location.hash && location.hash !== '#/') history.back();
  else navigate({ name: 'shelf' }, true);
}
