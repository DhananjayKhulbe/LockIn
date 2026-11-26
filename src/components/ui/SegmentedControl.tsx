import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';

export interface Segment<T extends string> {
  value: T;
  label: ReactNode;
  /** Small trailing badge, e.g. "3/5". */
  badge?: ReactNode;
}

/**
 * Accessible segmented control. Rendered as a tablist so arrow keys and screen
 * readers behave like native tabs; switching is pure state so it is instant.
 */
export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
  className,
  size = 'md',
  label,
}: {
  segments: Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  size?: 'sm' | 'md';
  label: string;
}) {
  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const next = segments[(index + delta + segments.length) % segments.length];
    if (next) onChange(next.value);
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      className={cx(
        'flex items-center gap-1 rounded-xl border border-line bg-card p-1',
        className,
      )}
    >
      {segments.map((segment, index) => {
        const active = segment.value === value;
        return (
          <button
            key={segment.value}
            role="tab"
            type="button"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(segment.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cx(
              'flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors duration-150',
              size === 'sm' ? 'h-8 px-2 text-xs' : 'h-10 px-3 text-sm',
              active ? 'bg-raised text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
            )}
          >
            <span className="truncate">{segment.label}</span>
            {segment.badge !== undefined ? (
              <span
                className={cx(
                  'rounded-full px-1.5 py-px text-[10px] tabular-nums',
                  active ? 'bg-accent/15 text-accent' : 'bg-hover text-ink-faint',
                )}
              >
                {segment.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
