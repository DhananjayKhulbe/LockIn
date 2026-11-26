import { Download, RefreshCw, X } from 'lucide-react';
import { Button } from '../ui/Button';

/** Offered when a new deployment has been downloaded by the service worker. */
export function UpdateBanner({
  onReload,
  onDismiss,
}: {
  onReload: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-50 px-safe"
      style={{ paddingTop: 'var(--safe-top)' }}
    >
      <div className="mx-auto flex max-w-2xl items-center gap-2 border-b border-line bg-card px-4 py-2.5 shadow-lg animate-slide-up">
        <RefreshCw size={15} className="shrink-0 text-accent" />
        <p className="min-w-0 flex-1 text-xs text-ink">A new version of LockIn is ready.</p>
        <Button size="sm" variant="primary" onClick={onReload}>
          Reload
        </Button>
        <Button size="sm" variant="ghost" icon aria-label="Dismiss" onClick={onDismiss}>
          <X size={14} />
        </Button>
      </div>
    </div>
  );
}

/**
 * Gentle nudge to export a backup. Phrased as a safety net rather than a warning,
 * and dismissible for a full reminder interval.
 */
export function BackupReminder({
  onExport,
  onDismiss,
}: {
  onExport: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="mb-3 flex items-start gap-2.5 rounded-xl border border-line bg-card px-3 py-2.5">
      <Download size={15} className="mt-0.5 shrink-0 text-ink-muted" />
      <div className="min-w-0 flex-1">
        <p className="text-xs leading-relaxed text-ink">
          Your data lives only on this device. Save a backup file to keep it safe.
        </p>
        <div className="mt-2 flex gap-2">
          <Button size="sm" variant="primary" onClick={onExport}>
            Export now
          </Button>
          <Button size="sm" variant="ghost" onClick={onDismiss}>
            Later
          </Button>
        </div>
      </div>
    </div>
  );
}
