import { useState } from 'react';
import { AlertTriangle, FileJson } from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import { importBackup, type ImportMode, type ValidationReport } from '../../db/backup';
import { cx } from '../../lib/cx';

/**
 * Shows exactly what a backup file contains before writing anything, then requires a
 * typed confirmation for the destructive "replace everything" path.
 */
export function ImportSheet({
  report,
  onClose,
}: {
  report: ValidationReport | null;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [mode, setMode] = useState<ImportMode>('merge');
  const [confirming, setConfirming] = useState(false);

  const run = async (chosen: ImportMode) => {
    if (!report?.backup) return;
    await importBackup(report.backup, chosen);
    toast(chosen === 'replace' ? 'Data restored' : 'Backup merged');
    onClose();
  };

  return (
    <>
      <Sheet
        open={report !== null}
        onClose={onClose}
        title="Import backup"
        description={report?.exportedAt ? `Exported ${new Date(report.exportedAt).toLocaleString()}` : undefined}
        footer={
          <div className="flex gap-2">
            <Button className="flex-1" onClick={onClose}>
              Cancel
            </Button>
            <Button
              className="flex-1"
              variant="primary"
              disabled={!report?.ok}
              onClick={() => {
                if (mode === 'replace') setConfirming(true);
                else void run('merge');
              }}
            >
              Import
            </Button>
          </div>
        }
      >
        {report?.errors.length ? (
          <div className="mb-4 space-y-2 rounded-xl border border-danger/40 bg-danger/10 p-3">
            {report.errors.map((error) => (
              <p key={error} className="flex items-start gap-2 text-xs text-danger">
                <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                {error}
              </p>
            ))}
          </div>
        ) : null}

        {report?.ok ? (
          <>
            <ul className="mb-4 grid grid-cols-2 gap-2">
              {Object.entries(report.counts).map(([key, count]) => (
                <li
                  key={key}
                  className="flex items-center justify-between rounded-xl border border-line bg-raised/50 px-3 py-2 text-xs"
                >
                  <span className="text-ink-muted">{key}</span>
                  <span className="tabular-nums text-ink">{count}</span>
                </li>
              ))}
            </ul>

            {report.warnings.length > 0 ? (
              <div className="mb-4 space-y-1.5 rounded-xl border border-warn/30 bg-warn/10 p-3">
                {report.warnings.map((warning) => (
                  <p key={warning} className="text-xs text-warn">
                    {warning}
                  </p>
                ))}
              </div>
            ) : null}

            <fieldset className="space-y-2">
              <legend className="mb-1 text-xs font-medium text-ink-muted">How to import</legend>
              {(
                [
                  {
                    value: 'merge' as ImportMode,
                    title: 'Merge',
                    description:
                      'Keeps what is already here and overwrites only matching entries. Safe for pulling in history from another device.',
                  },
                  {
                    value: 'replace' as ImportMode,
                    title: 'Replace everything',
                    description:
                      'Deletes all current data first, then restores the backup exactly. Use this for a full restore.',
                  },
                ] satisfies { value: ImportMode; title: string; description: string }[]
              ).map((option) => (
                <label
                  key={option.value}
                  className={cx(
                    'flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors',
                    mode === option.value
                      ? 'border-accent/60 bg-accent/10'
                      : 'border-line bg-raised/40',
                  )}
                >
                  <input
                    type="radio"
                    name="import-mode"
                    className="mt-0.5 h-4 w-4"
                    checked={mode === option.value}
                    onChange={() => setMode(option.value)}
                  />
                  <span>
                    <span className="block text-sm text-ink">{option.title}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-ink-muted">
                      {option.description}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
          </>
        ) : null}

        {!report?.ok && !report?.errors.length ? (
          <p className="flex items-center gap-2 text-sm text-ink-muted">
            <FileJson size={15} />
            Choose a LockIn backup file to continue.
          </p>
        ) : null}
      </Sheet>

      <ConfirmDialog
        open={confirming}
        title="Replace all data?"
        description="Everything currently stored on this device will be deleted and replaced with the backup. This cannot be undone."
        confirmLabel="Replace"
        confirmPhrase="replace"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          void run('replace');
        }}
      />
    </>
  );
}
