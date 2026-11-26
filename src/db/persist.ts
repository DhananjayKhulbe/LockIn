/**
 * Storage durability helpers.
 *
 * Browsers may evict IndexedDB for "best-effort" origins when the device runs low on
 * space. Asking for persistent storage upgrades the origin so the data survives until
 * the user explicitly clears it. Safari grants it implicitly for installed PWAs;
 * Chrome grants it based on engagement heuristics. Either way the request is cheap
 * and silent, so we make it once per launch.
 */

export type PersistResult = 'granted' | 'denied' | 'unsupported';

export async function requestPersistentStorage(): Promise<PersistResult> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return 'unsupported';
  try {
    if (navigator.storage.persisted && (await navigator.storage.persisted())) return 'granted';
    return (await navigator.storage.persist()) ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

export async function isStoragePersisted(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persisted) return false;
  try {
    return await navigator.storage.persisted();
  } catch {
    return false;
  }
}

export function formatBytes(bytes: number | undefined): string {
  if (bytes === undefined) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['kB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unitIndex]}`;
}
