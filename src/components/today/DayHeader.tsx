import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import type { DateKey, DayStatus } from '../../types';
import {
  addDays,
  diffDays,
  formatMediumDate,
  relativeDayLabel,
  weekdayLong,
  weekdayOf,
} from '../../lib/dates';
import { Button } from '../ui/Button';
import { dayStatusLabel } from '../../lib/scoring';
import { cx } from '../../lib/cx';

const STATUS_TONE: Record<DayStatus, string> = {
  normal: 'hidden',
  rest: 'text-info border-info/30 bg-info/10',
  sick: 'text-warn border-warn/30 bg-warn/10',
  off: 'text-ink-muted',
};

/** Day-of-week headline with previous / next navigation and a jump back to today. */
export function DayHeader({
  date,
  today,
  status,
  onChangeDate,
}: {
  date: DateKey;
  today: DateKey;
  status: DayStatus;
  onChangeDate: (date: DateKey) => void;
}) {
  const offset = diffDays(today, date);
  const isToday = offset === 0;

  return (
    <header className="mb-4 flex items-center justify-between gap-2">
      <Button
        variant="ghost"
        size="md"
        icon
        aria-label="Previous day"
        onClick={() => onChangeDate(addDays(date, -1))}
      >
        <ChevronLeft size={20} />
      </Button>

      <div className="min-w-0 flex-1 text-center">
        <div className="flex items-center justify-center gap-2">
          <h1 className="truncate text-xl font-semibold tracking-tight">
            {weekdayLong(weekdayOf(date))}
          </h1>
          {status !== 'normal' ? (
            <span className={cx('pill', STATUS_TONE[status])}>{dayStatusLabel(status)}</span>
          ) : null}
        </div>
        <p className="mt-0.5 text-sm text-ink-muted">
          {formatMediumDate(date)}
          {!isToday ? (
            <span className="ml-1.5 text-ink-faint">· {relativeDayLabel(date, today)}</span>
          ) : null}
        </p>
      </div>

      {isToday ? (
        <Button
          variant="ghost"
          size="md"
          icon
          aria-label="Next day"
          onClick={() => onChangeDate(addDays(date, 1))}
        >
          <ChevronRight size={20} />
        </Button>
      ) : (
        <div className="flex items-center">
          <Button
            variant="ghost"
            size="md"
            icon
            aria-label="Next day"
            onClick={() => onChangeDate(addDays(date, 1))}
          >
            <ChevronRight size={20} />
          </Button>
          <Button
            variant="ghost"
            size="md"
            icon
            aria-label="Jump to today"
            onClick={() => onChangeDate(today)}
          >
            <CalendarDays size={18} />
          </Button>
        </div>
      )}
    </header>
  );
}
