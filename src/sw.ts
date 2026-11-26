/// <reference lib="webworker" />
/**
 * LockIn's service worker.
 *
 * Caching strategy, in full:
 *
 *  - Everything the app is made of (HTML, JS, CSS, icons, manifest) is precached at
 *    install time. The app is self-contained — no fonts, APIs or images are fetched
 *    from the network at runtime — so a complete precache means complete offline use
 *    after the first successful load.
 *  - Navigations fall back to the precached `index.html`. With hash routing that one
 *    document serves every route, which is also what makes GitHub Pages deep links work.
 *  - Caches from previous deployments are cleaned up on activation.
 *  - The worker waits instead of taking over immediately. The app shows a "new version
 *    is ready" prompt and only then sends SKIP_WAITING, so a deploy never reloads the
 *    page out from under someone mid-edit.
 *
 * User data is never cached here; it lives in IndexedDB and is untouched by updates.
 */
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope;

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

registerRoute(
  new NavigationRoute(createHandlerBoundToURL(`${import.meta.env.BASE_URL}index.html`), {
    // Let the browser handle anything that is not an app route.
    denylist: [/^\/api\//, /\.[^/]+$/],
  }),
);

self.addEventListener('message', (event: ExtendableMessageEvent) => {
  if (event.data && (event.data as { type?: string }).type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});
