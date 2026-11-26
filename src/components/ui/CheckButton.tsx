import { Check, Minus } from 'lucide-react';
import { cx } from '../../lib/cx';

/**
 * The primary completion control. It is a real `checkbox` role with a 44px hit area
 * so it is comfortable one-handed and usable with a screen reader or keyboard.
 */
export function CheckButton({
  checked,
  skipped = false,
  onChange,
  label,
  className,
}: {
  checked: boolean;
  skipped?: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx(
        'group relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors',
        'hover:bg-hover active:bg-hover',
        className,
      )}
    >
      <span
        className={cx(
          'flex h-6 w-6 items-center justify-center rounded-lg border transition-all duration-150',
          checked
            ? 'border-accent bg-accent text-canvas scale-100'
            : skipped
              ? 'border-line bg-raised text-ink-faint'
              : 'border-line bg-transparent text-transparent group-hover:border-ink-faint',
        )}
      >
        {checked ? (
          <Check size={15} strokeWidth={3} className="animate-pop-in" />
        ) : skipped ? (
          <Minus size={14} strokeWidth={3} />
        ) : null}
      </span>
    </button>
  );
}
