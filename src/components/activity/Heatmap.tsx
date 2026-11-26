import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { DateKey, DaySummary, HeatmapMetric } from '../../types';
import { addDays, diffDays, formatMediumDate, monthShort, startOfWeek, weekdayInitial } from '../../lib/dates';
import { toHeatCell, type HeatCell, type HeatLevel } from '../../lib/analytics';
import { cx } from '../../lib/cx';
import { Button } from '../ui/Button';
import { dayStatusLabel } from '../../lib/scoring';

/** GitHub's contribution palette, tuned to this app's near-black surface. */
const LEVEL_COLORS: Record<HeatLevel, string> = {
  0: '#161B22',
  1: '#0E4429',
  2: '#006D32',
  3: '#26A641',
  4: '#39D353',
};

interface Column {
  weekStart: DateKey;
  cells: (HeatCell | null)[];
}

function describe(cell: HeatCell, metric: HeatmapMetric): string {
  const date = formatMediumDate(cell.day.date);
  if (cell.future) return `${date} — upcoming`;
  if (cell.day.kind === 'untracked') return `${date} — before you started tracking`;
  if (typeof metric === 'object') {
    return cell.empty
      ? `${date} — not scheduled`
      : `${date} — ${cell.level === 4 ? 'done' : 'not done'}`;
  }
  if (cell.day.status !== 'normal') {
    return `${date} — ${dayStatusLabel(cell.day.status).toLowerCase()}, counts as on plan`;
  }
  if (cell.empty) return `${date} — no record`;
  const pct =
    metric === 'workout'
      ? cell.day.workoutPct
      : metric === 'work'
        ? cell.day.workPct
        : cell.day.overallPct;
  const done = metric === 'workout' ? cell.day.workoutDone : metric === 'work' ? cell.day.workDone : cell.day.scoredDone;
  const total =
    metric === 'workout' ? cell.day.workoutTotal : metric === 'work' ? cell.day.workTotal : cell.day.scoredTotal;
  return `${date} — ${Math.round(pct * 100)}% (${done}/${total} tasks)`;
}

/**
 * GitHub-style activity calendar: 53 columns of weeks, seven rows of weekdays.
 *
 * Tapping a square selects it and reveals the day's detail below the grid (phones have
 * no hover), from which the day's dashboard can be opened. Desktop also gets a native
 * tooltip through `title`.
 */
export function Heatmap({
  series,
  metric,
  weekStartsOn,
  today,
  habitHistory,
  onOpenDay,
}: {
  series: DaySummary[];
  metric: HeatmapMetric;
  weekStartsOn: 0 | 1;
  today: DateKey;
  /** Completion by date for the selected individual habit. */
  habitHistory?: Map<DateKey, boolean>;
  onOpenDay: (date: DateKey) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<DateKey | null>(null);

  const columns = useMemo<Column[]>(() => {
    if (series.length === 0) return [];
    const byDate = new Map(series.map((day) => [day.date, day]));
    const first = series[0]!;
    const last = series[series.length - 1]!;
    const gridStart = startOfWeek(first.date, weekStartsOn);
    const weeks = Math.floor(diffDays(gridStart, last.date) / 7) + 1;

    return Array.from({ length: weeks }, (_, weekIndex) => {
      const weekStart = addDays(gridStart, weekIndex * 7);
      const cells = Array.from({ length: 7 }, (_, rowIndex) => {
        const date = addDays(weekStart, rowIndex);
        const day = byDate.get(date);
        if (!day) return null;
        return toHeatCell(day, metric, habitHistory?.get(date));
      });
      return { weekStart, cells };
    });
  }, [series, metric, weekStartsOn, habitHistory]);

  // Open on the most recent weeks, like a contribution graph does.
  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollLeft = element.scrollWidth;
  }, [columns.length]);

  const selectedCell = useMemo(() => {
    if (!selected) return undefined;
    const day = series.find((item) => item.date === selected);
    return day ? toHeatCell(day, metric, habitHistory?.get(selected)) : undefined;
  }, [selected, series, metric, habitHistory]);

  const monthLabels = useMemo(() => {
    let lastMonth = '';
    return columns.map((column) => {
      const month = monthShort(column.weekStart);
      // Label a column only when its month differs from the previous column's.
      if (month === lastMonth) return '';
      lastMonth = month;
      return month;
    });
  }, [columns]);

  return (
    <div>
      <div ref={scrollRef} className="no-scrollbar overflow-x-auto pb-1">
        <div className="inline-flex min-w-full gap-1">
          <div className="flex shrink-0 flex-col gap-[3px] pt-[18px] pr-1">
            {Array.from({ length: 7 }, (_, rowIndex) => {
              const weekday = ((weekStartsOn + rowIndex) % 7) as 0 | 1 | 2 | 3 | 4 | 5 | 6;
              return (
                <span
                  key={rowIndex}
                  className="h-[13px] text-[9px] leading-[13px] text-ink-faint"
                  aria-hidden="true"
                >
                  {rowIndex % 2 === 1 ? weekdayInitial(weekday) : ''}
                </span>
              );
            })}
          </div>

          <div className="flex gap-[3px]">
            {columns.map((column, columnIndex) => (
              <div key={column.weekStart} className="flex flex-col gap-[3px]">
                <span className="h-[15px] text-[9px] leading-none text-ink-faint" aria-hidden="true">
                  {monthLabels[columnIndex]}
                </span>
                {column.cells.map((cell, rowIndex) => {
                  if (!cell) {
                    return <span key={rowIndex} className="h-[13px] w-[13px]" aria-hidden="true" />;
                  }
                  const isSelected = selected === cell.day.date;
                  const isToday = cell.day.date === today;
                  return (
                    <button
                      key={cell.day.date}
                      type="button"
                      title={describe(cell, metric)}
                      aria-label={describe(cell, metric)}
                      onClick={() => setSelected(isSelected ? null : cell.day.date)}
                      className={cx(
                        'h-[13px] w-[13px] rounded-[3px] transition-transform',
                        cell.future && 'border border-dashed border-line',
                        cell.empty && !cell.future && 'border border-line',
                        cell.excused && 'ring-1 ring-inset ring-info/60',
                        isToday && 'ring-1 ring-accent ring-offset-1 ring-offset-card',
                        isSelected && 'scale-125',
                      )}
                      style={{
                        backgroundColor: cell.future
                          ? 'transparent'
                          : LEVEL_COLORS[cell.empty ? 0 : cell.level],
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="text-[10px] text-ink-faint">
          {series.length} days · tap a square for detail
        </p>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-ink-faint">Less</span>
          {([0, 1, 2, 3, 4] as HeatLevel[]).map((level) => (
            <span
              key={level}
              aria-hidden="true"
              className={cx('h-[11px] w-[11px] rounded-[3px]', level === 0 && 'border border-line')}
              style={{ backgroundColor: LEVEL_COLORS[level] }}
            />
          ))}
          <span className="text-[10px] text-ink-faint">More</span>
        </div>
      </div>

      {selectedCell ? (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-line bg-raised/50 px-3 py-2 animate-fade-in">
          <p className="min-w-0 text-xs leading-relaxed text-ink">
            {describe(selectedCell, metric)}
            {selectedCell.day.productiveMinutes > 0 ? (
              <span className="text-ink-muted"> · {selectedCell.day.productiveMinutes} min logged</span>
            ) : null}
          </p>
          {!selectedCell.future ? (
            <Button size="sm" variant="ghost" onClick={() => onOpenDay(selectedCell.day.date)}>
              Open
              <ArrowRight size={13} />
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
