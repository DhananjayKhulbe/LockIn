import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Service worker registration and update handling.
 *
 * The worker is registered with `registerType: 'prompt'`, so a new deployment never
 * swaps itself in mid-session — the user is told and decides when to reload. That
 * matters here because a reload while editing a task would be jarring, and because a
 * silent swap can leave two versions of the app running against one database.
 */
export function useServiceWorker() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const updateRef = useRef<((reload?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    let cancelled = false;
    void import('virtual:pwa-register')
      .then(({ registerSW }) => {
        if (cancelled) return;
        updateRef.current = registerSW({
          immediate: true,
          onNeedRefresh: () => setNeedRefresh(true),
          onOfflineReady: () => setOfflineReady(true),
        });
      })
      .catch(() => {
        // Dev server and unsupported browsers simply run without a worker.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const applyUpdate = useCallback(() => {
    setNeedRefresh(false);
    void updateRef.current?.(true);
  }, []);

  const dismissUpdate = useCallback(() => setNeedRefresh(false), []);
  const dismissOfflineReady = useCallback(() => setOfflineReady(false), []);

  return { needRefresh, offlineReady, applyUpdate, dismissUpdate, dismissOfflineReady };
}
