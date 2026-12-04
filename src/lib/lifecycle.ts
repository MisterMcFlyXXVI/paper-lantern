/**
 * Persist-on-hide registry. iOS may kill a backgrounded PWA without warning, so
 * anything worth keeping (reading progress, audio settings, scan drafts) is
 * flushed to IndexedDB on `visibilitychange` → hidden and on `pagehide`.
 */
type Flush = () => void | Promise<void>;
const flushers = new Set<Flush>();

export function onPersist(fn: Flush): () => void {
  flushers.add(fn);
  return () => flushers.delete(fn);
}

export function flushAll() {
  for (const f of flushers) {
    try {
      void f();
    } catch {
      /* keep flushing others */
    }
  }
}

let installed = false;
export function installLifecycle() {
  if (installed) return;
  installed = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushAll();
  });
  window.addEventListener('pagehide', flushAll);
}
