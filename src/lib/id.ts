import type { DateKey } from '../types';

/** Short, collision-resistant id. Uses `crypto.randomUUID` when available. */
export function createId(prefix = ''): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  return prefix ? `${prefix}_${random}` : random;
}

/**
 * Day rows derived from a template get deterministic ids. This lets the UI render a
 * day straight from the weekly template *before* it has been written to IndexedDB,
 * and still address the right row once the day is materialised — no id remapping.
 */
export function dayRowId(date: DateKey, templateId: string): string {
  return `${date}#${templateId}`;
}

/** Id for a row that exists only on a single day (an ad-hoc task or extra section). */
export function adHocRowId(date: DateKey): string {
  return `${date}#x-${createId()}`;
}
