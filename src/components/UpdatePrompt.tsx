import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

/** Registers the service worker and shows a gentle "ready offline / update" toast. */
export function UpdatePrompt() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({ immediate: true });

  // The "ready offline" note is informational: let it fade away by itself.
  useEffect(() => {
    if (!offlineReady || needRefresh) return;
    const t = window.setTimeout(() => setOfflineReady(false), 4000);
    return () => window.clearTimeout(t);
  }, [offlineReady, needRefresh, setOfflineReady]);

  if (!offlineReady && !needRefresh) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-[60] flex justify-center p-3 pb-safe">
      <div className="flex items-center gap-3 rounded-full border border-amber/30 bg-walnut/95 py-1 pl-4 pr-1 shadow-2xl backdrop-blur">
        <span className="text-sm text-parchment">{needRefresh ? 'A cosier version is ready.' : 'Ready to read offline ✦'}</span>
        {needRefresh && (
          <button type="button" className="tap rounded-full bg-amber px-4 text-sm font-semibold text-espresso" onClick={() => updateServiceWorker(true)}>
            Update
          </button>
        )}
        <button
          type="button"
          className="tap rounded-full px-3 text-sm text-parchment-dim"
          onClick={() => {
            setOfflineReady(false);
            setNeedRefresh(false);
          }}
        >
          Close
        </button>
      </div>
    </div>
  );
}
