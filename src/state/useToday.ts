import { useEffect, useState } from 'react';
import { todayKey } from '../lib/dates';
import type { DateKey } from '../types';

/**
 * Today's local date, kept correct across midnight rollovers, timezone changes and
 * daylight-saving transitions.
 *
 * The value is always recomputed from `new Date()` rather than incremented, so a
 * device that travels across timezones or sleeps through midnight still lands on the
 * right calendar day. A 20 second poll handles a PWA left open overnight; the focus
 * and visibility listeners handle one resumed from the background.
 */
export function useToday(): DateKey {
  const [today, setToday] = useState<DateKey>(() => todayKey());

  useEffect(() => {
    const sync = () => {
      const next = todayKey();
      setToday((current) => (current === next ? current : next));
    };
    const interval = window.setInterval(sync, 20_000);
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  return today;
}
