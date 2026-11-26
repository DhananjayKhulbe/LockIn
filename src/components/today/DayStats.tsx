import { Flame, Trophy } from 'lucide-react';
import type { DateKey, DaySummary } from '../../types';
import { ProgressRing } from '../ui/ProgressRing';
import { cx } from '../../lib/cx';
import { weekdayInitial } from '../../lib/dates';
import type { StreakStats } from '../../lib/streaks';

function Stat({
  icon,
  value,
  label,
}: {
  icon: React.ReactNode;
  value: string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-raised text-accent">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-base font-semibold leading-none tabular-nums">{value}</span>
        <span className="mt-1 block text-[11px] leading-none text-ink-muted">{label}</span>
      </span>
    </div>
  );
}

/** Seven dots for the current week: filled by completion, outlined for today. */
function WeekStrip({ week, today }: { week: DaySummary[]; today: DateKey }) {
  return (
    <div className="flex items-end justify-between gap-1">
      {week.map((day) => {
        const isToday = day.date === today;
        // Upcoming days and days from before tracking started stay empty rather than
        // claiming credit the user never earned.
        const tone =
          day.kind === 'future' || day.kind === 'untracked'
            ? 'bg-raised'
            : day.status !== 'normal'
              ? 'bg-info/40'
              : day.success && day.scoredTotal > 0
                ? 'bg-accent'
                : day.overallPct > 0
                  ? 'bg-accent/40'
                  : 'bg-raised';
        return (
          <div key={day.date} className="flex flex-1 flex-col items-center gap-1">
            <span
              aria-hidden="true"
              className={cx(
                'h-2.5 w-full max-w-7 rounded-full transition-colors',
                tone,
                isToday && 'ring-1 ring-accent ring-offset-1 ring-offset-card',
              )}
            />
            <span
              className={cx(
                'text-[10px] leading-none',
                isToday ? 'font-semibold text-ink' : 'text-ink-faint',
              )}
            >
              {weekdayInitial(day.weekday)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * The dashboard summary card: today's completion ring, both streaks and the week.
 */
export function DayStats({
  completion,
  blurb,
  stats,
  week,
  today,
}: {
  /** 0..1 completion of the day's scored tasks. */
  completion: number;
  blurb: string;
  stats: StreakStats | undefined;
  week: DaySummary[];
  today: DateKey;
}) {
  return (
    <section className="card p-4" aria-label="Day summary">
      <div className="flex items-center gap-4">
        <ProgressRing
          value={completion}
          size={76}
          label={`${Math.round(completion * 100)}%`}
          caption="done"
        />
        <div className="min-w-0 flex-1 space-y-3">
          <p className="text-xs leading-relaxed text-ink-muted">{blurb}</p>
          <div className="flex items-center gap-4">
            <Stat
              icon={<Flame size={16} />}
              value={stats ? `${stats.current}` : '—'}
              label={stats?.current === 1 ? 'day streak' : 'day streak'}
            />
            <Stat
              icon={<Trophy size={16} />}
              value={stats ? `${stats.longest}` : '—'}
              label="longest"
            />
          </div>
        </div>
      </div>

      {week.length > 0 ? (
        <div className="mt-4 border-t border-line pt-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-ink-faint">
              This week
            </span>
            {stats ? (
              <span className="text-[11px] tabular-nums text-ink-muted">
                {stats.weekly.done}/{stats.weekly.planned} days on plan
              </span>
            ) : null}
          </div>
          <WeekStrip week={week} today={today} />
        </div>
      ) : null}
    </section>
  );
}
