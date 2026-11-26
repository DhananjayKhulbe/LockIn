import { useState } from 'react';
import { Sheet } from './Sheet';
import { Button } from './Button';
import { TextField } from './Field';

/**
 * Confirmation gate for destructive actions.
 *
 * When `confirmPhrase` is set the user has to type it out, which is reserved for
 * actions that cannot be undone (wiping history, replacing the database on import).
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  confirmPhrase,
  tone = 'danger',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  confirmPhrase?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [typed, setTyped] = useState('');
  const locked = confirmPhrase !== undefined && typed.trim() !== confirmPhrase;

  const close = () => {
    setTyped('');
    onCancel();
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      title={title}
      footer={
        <div className="flex gap-2">
          <Button className="flex-1" onClick={close}>
            Cancel
          </Button>
          <Button
            className="flex-1"
            variant={tone}
            disabled={locked}
            onClick={() => {
              setTyped('');
              onConfirm();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <p className="text-sm leading-relaxed text-ink-muted">{description}</p>
      {confirmPhrase !== undefined ? (
        <div className="mt-4">
          <TextField
            label={`Type "${confirmPhrase}" to continue`}
            value={typed}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            onChange={(event) => setTyped(event.target.value)}
          />
        </div>
      ) : null}
    </Sheet>
  );
}
