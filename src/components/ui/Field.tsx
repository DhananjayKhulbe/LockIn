import { useId } from 'react';
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { cx } from '../../lib/cx';

function Label({ htmlFor, children, hint }: { htmlFor: string; children: ReactNode; hint?: string }) {
  return (
    <label htmlFor={htmlFor} className="block text-xs font-medium text-ink-muted">
      {children}
      {hint ? <span className="ml-1 font-normal text-ink-faint">{hint}</span> : null}
    </label>
  );
}

const CONTROL = 'w-full px-3 py-2.5 text-sm focus:border-accent/60 transition-colors';

export function TextField({
  label,
  hint,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div className={cx('space-y-1.5', className)}>
      <Label htmlFor={id} hint={hint}>
        {label}
      </Label>
      <input id={id} className={CONTROL} {...rest} />
    </div>
  );
}

export function NumberField({
  label,
  hint,
  className,
  value,
  onValueChange,
  min = 0,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  label: string;
  hint?: string;
  value: number | undefined;
  onValueChange: (value: number | undefined) => void;
}) {
  const id = useId();
  return (
    <div className={cx('space-y-1.5', className)}>
      <Label htmlFor={id} hint={hint}>
        {label}
      </Label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        value={value ?? ''}
        onChange={(event) => {
          const next = event.target.value;
          onValueChange(next === '' ? undefined : Math.max(Number(min), Number(next)));
        }}
        className={CONTROL}
        {...rest}
      />
    </div>
  );
}

export function TextArea({
  label,
  hint,
  className,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div className={cx('space-y-1.5', className)}>
      <Label htmlFor={id} hint={hint}>
        {label}
      </Label>
      <textarea id={id} rows={3} className={cx(CONTROL, 'resize-y')} {...rest} />
    </div>
  );
}

export function SelectField({
  label,
  hint,
  className,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div className={cx('space-y-1.5', className)}>
      <Label htmlFor={id} hint={hint}>
        {label}
      </Label>
      <select id={id} className={cx(CONTROL, 'appearance-none pr-8')} {...rest}>
        {children}
      </select>
    </div>
  );
}

/** Accessible switch built on a native checkbox so it works without JS gymnastics. */
export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <label
      className={cx(
        'flex items-start justify-between gap-4 py-1',
        disabled ? 'opacity-50' : 'cursor-pointer',
      )}
    >
      <span className="min-w-0">
        <span className="block text-sm text-ink">{label}</span>
        {description ? (
          <span className="mt-0.5 block text-xs text-ink-muted">{description}</span>
        ) : null}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          className="peer h-6 w-11 cursor-pointer appearance-none rounded-full border border-line bg-raised transition-colors checked:border-accent checked:bg-accent/80 disabled:cursor-default"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-ink-muted transition-transform duration-200 peer-checked:translate-x-5 peer-checked:bg-canvas"
        />
      </span>
    </label>
  );
}
