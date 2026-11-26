import type { BarPoint } from '../../lib/analytics';
import { EmptyState } from '../ui/EmptyState';
import { BarChart3 } from 'lucide-react';
import { cx } from '../../lib/cx';

/**
 * Minimal completion chart. Plain divs rather than SVG so bars stay crisp at any
 * width and the labels inherit normal text rendering.
 */
export function BarChart({
  points,
  emptyLabel,
  className,
}: {
  points: BarPoint[];
  emptyLabel: string;
  className?: string;
}) {
  if (points.length === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="Not enough history yet"
        description={emptyLabel}
      />
    );
  }

  return (
    <div className={cx('flex items-end gap-1.5', className)} style={{ height: 136 }}>
      {points.map((point) => {
        const height = Math.max(3, Math.round(point.value * 100));
        return (
          <div
            key={point.key}
            className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
            title={point.caption}
          >
            <span className="text-[9px] tabular-nums text-ink-faint opacity-0 transition-opacity group-hover:opacity-100">
              {Math.round(point.value * 100)}%
            </span>
            <div className="flex w-full flex-1 items-end">
              <div
                className={cx(
                  'w-full rounded-t-[4px] transition-all duration-300',
                  point.value >= 0.7
                    ? 'bg-accent'
                    : point.value > 0
                      ? 'bg-accent/45'
                      : 'bg-raised',
                )}
                style={{ height: `${height}%` }}
                aria-hidden="true"
              />
            </div>
            <span className="w-full truncate text-center text-[9px] leading-none text-ink-faint">
              {point.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Horizontal bars for the work-category breakdown. */
export function CategoryBars({
  rows,
  emptyLabel,
}: {
  rows: { id: string; name: string; color: string; value: number; caption: string }[];
  emptyLabel: string;
}) {
  if (rows.length === 0) {
    return <EmptyState icon={BarChart3} title="Nothing logged yet" description={emptyLabel} />;
  }
  const max = Math.max(...rows.map((row) => row.value), 1);

  return (
    <ul className="space-y-2.5">
      {rows.map((row) => (
        <li key={row.id}>
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5 text-xs text-ink">
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: row.color }}
              />
              <span className="truncate">{row.name}</span>
            </span>
            <span className="shrink-0 text-[11px] tabular-nums text-ink-muted">{row.caption}</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${(row.value / max) * 100}%`, backgroundColor: row.color }}
              aria-hidden="true"
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
