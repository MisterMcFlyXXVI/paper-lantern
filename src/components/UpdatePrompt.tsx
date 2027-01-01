import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button, Sheet } from './ui';

/** Registers the service worker and shows an "offline ready" note or an update popup. */
export function UpdatePrompt() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    // A Home Screen app can stay open for days, so keep asking whether there's a newer one.
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      const check = () => {
        if (document.visibilityState === 'visible' && navigator.onLine) void reg.update().catch(() => {});
      };
      document.addEventListener('visibilitychange', check);
      window.setInterval(check, 30 * 60_000);
    },
  });

  // The "ready offline" note is informational: let it fade away by itself.
  useEffect(() => {
    if (!offlineReady) return;
    const t = window.setTimeout(() => setOfflineReady(false), 4000);
    return () => window.clearTimeout(t);
  }, [offlineReady, setOfflineReady]);

  if (needRefresh)
    return (
      <Sheet open onClose={() => setNeedRefresh(false)} title="An update is ready">
        <div className="grid gap-3 text-sm text-parchment">
          <p>A newer Paper Lantern has arrived. Your books stay as they are.</p>
          <Button variant="primary" onClick={() => void updateServiceWorker(true)}>
            Apply update
          </Button>
          <Button onClick={() => setNeedRefresh(false)}>Later</Button>
        </div>
      </Sheet>
    );
  if (!offlineReady) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-[60] flex justify-center p-3 pb-safe">
      <div className="flex items-center gap-3 rounded-full border border-amber/30 bg-walnut/95 py-1 pl-4 pr-1 shadow-2xl backdrop-blur">
        <span className="text-sm text-parchment">Ready to read offline ✦</span>
        <button
          type="button"
          className="tap rounded-full px-3 text-sm text-parchment-dim"
          onClick={() => setOfflineReady(false)}
        >
          Close
        </button>
      </div>
    </div>
  );
}
