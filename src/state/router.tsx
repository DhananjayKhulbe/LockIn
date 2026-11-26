/**
 * A ~60 line hash router.
 *
 * Hash routing is a hard requirement on GitHub Pages: there is no server to rewrite
 * deep links, so `/LockIn/activity` would 404 on refresh while `/LockIn/#/activity`
 * always loads `index.html`. A full router library would be more than this app needs.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { isValidDateKey } from '../lib/dates';
import type { DateKey } from '../types';

export type RouteName = 'today' | 'routine' | 'activity' | 'settings';

export interface Route {
  name: RouteName;
  /** Only used by `today`, so the heatmap can deep-link into a historical day. */
  date?: DateKey;
}

const ROUTE_NAMES: RouteName[] = ['today', 'routine', 'activity', 'settings'];

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#\/?/, '').split('?')[0] ?? '';
  const [head, second] = path.split('/');
  const name = ROUTE_NAMES.find((candidate) => candidate === head) ?? 'today';
  if (name === 'today' && second && isValidDateKey(second)) return { name, date: second };
  return { name };
}

export function routeToHash(route: Route): string {
  if (route.name === 'today' && route.date) return `#/today/${route.date}`;
  return `#/${route.name}`;
}

interface RouterValue {
  route: Route;
  navigate: (route: Route, options?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterValue | undefined>(undefined);

export function RouterProvider({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    if (!window.location.hash) window.location.replace('#/today');
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback<RouterValue['navigate']>((next, options) => {
    const hash = routeToHash(next);
    if (hash === window.location.hash) {
      setRoute(next);
      return;
    }
    if (options?.replace) {
      const url = `${window.location.pathname}${window.location.search}${hash}`;
      window.history.replaceState(null, '', url);
      setRoute(next);
    } else {
      window.location.hash = hash;
    }
  }, []);

  const value = useMemo(() => ({ route, navigate }), [route, navigate]);
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterValue {
  const value = useContext(RouterContext);
  if (!value) throw new Error('useRouter must be used inside <RouterProvider>');
  return value;
}
