import { useMemo, useState } from 'react';
import { Activity, CheckCircle2, Clock, Dumbbell, Flame, Trophy } from 'lucide-react';
import type { DateKey, HeatmapMetric, RangeKey } from '../types';
import { Page, PageTitle, SectionLabel } from '../components/layout/Page';
import { Card, CardHeader } from '../components/ui/Card';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { Heatmap } from '../components/activity/Heatmap';
import { BarChart, CategoryBars } from '../components/activity/BarChart';
import { EmptyState } from '../components/ui/EmptyState';
import { useRouter } from '../state/router';
import {
  useAllRoutineTasks,
  useCategories,
  useDaySeries,
  useDayTasksBetween,
  useHabitHistory,
  useRangeSeries,
  useSettings,
  useStreakStats,
  useYearWindow,
} from '../state/useData';
import {
  RANGE_LABELS,
  RANGE_ORDER,
  categoryBreakdown,
  habitConsistency,
  monthlyCompletion,
  rangeTotals,
  resolveRange,
  weeklyCompletion,
} from '../lib/analytics';
import { formatDuration } from '../lib/dates';
import { cx } from '../lib/cx';

type MetricChoice = 'overall' | 'workout' | 'work' | 'habit';

function StatCard({
  icon: Icon,
  value,
  label,
  hint,
}: {
  icon: typeof Flame;
  value: string;
  label: string;
  hint?: string;
}) {
  return (
    <div className="card p-3">
      <div className="flex items-center gap-2 text-accent">
        <Icon size={15} />
        <span className="text-[11px] font-medium uppercase tracking-wider text-ink-faint">
          {label}
        </span>
      </div>
      <p className="mt-2 text-xl font-semibold tabular-nums leading-none">{value}</p>
      {hint ? <p className="mt-1 text-[11px] text-ink-muted">{hint}</p> : null}
    </div>
  );
}

/** Analytics: the heatmap, completion charts and lifetime totals. */
export function ActivityPage({ today }: { today: DateKey }) {
  const { navigate } = useRouter();
  const settings = useSettings();
  const categories = useCategories();
  const templates = useAllRoutineTasks();

  const [range, setRange] = useState<RangeKey>('30d');
  const [metricChoice, setMetricChoice] = useState<MetricChoice>('overall');
  const [habitId, setHabitId] = useState<string>('');

  const weekStartsOn = settings?.weekStartsOn ?? 0;
  const threshold = settings?.streakThreshold ?? 0.7;

  const year = useYearWindow(today);
  const heatmapSeries = useDaySeries(year.from, year.to, today);
  const rangeSeries = useRangeSeries(range, today);
  const stats = useStreakStats(today);

  const window = useMemo(
    () => resolveRange(range, today, settings?.trackingStartDate ?? today),
    [range, today, settings?.trackingStartDate],
  );
  const rangeTasks = useDayTasksBetween(window.from, window.to);
  const habitRows = useHabitHistory(habitId || undefined, year.from, year.to);

  const habitOptions = useMemo(
    () =>
      templates
        .filter((task) => task.tab !== 'food' && task.enabled)
        .map((task) => ({ id: task.id, label: task.title }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [templates],
  );

  const metric: HeatmapMetric =
    metricChoice === 'habit' && habitId ? { habitId } : metricChoice === 'habit' ? 'overall' : metricChoice;

  const habitHistory = useMemo(() => {
    const map = new Map<DateKey, boolean>();
    for (const row of habitRows) map.set(row.date, row.done);
    return map;
  }, [habitRows]);

  const totals = useMemo(
    () => (rangeSeries ? rangeTotals(rangeSeries.series, threshold) : undefined),
    [rangeSeries, threshold],
  );

  const weekly = useMemo(
    () => (rangeSeries ? weeklyCompletion(rangeSeries.series, weekStartsOn) : []),
    [rangeSeries, weekStartsOn],
  );
  const monthly = useMemo(
    () => (rangeSeries ? monthlyCompletion(rangeSeries.series) : []),
    [rangeSeries],
  );

  const categoryRows = useMemo(
    () =>
      categoryBreakdown(rangeTasks, categories).map((row) => ({
        id: row.id,
        name: row.name,
        color: row.color,
        value: row.minutes > 0 ? row.minutes : row.tasksDone,
        caption:
          row.minutes > 0
            ? `${formatDuration(row.minutes)} · ${row.tasksDone}/${row.tasksPlanned}`
            : `${row.tasksDone}/${row.tasksPlanned} done`,
      })),
    [rangeTasks, categories],
  );

  const habits = useMemo(
    () => habitConsistency(rangeTasks, templates, today).slice(0, 6),
    [rangeTasks, templates, today],
  );

  return (
    <Page>
      <PageTitle title="Activity" subtitle="Everything is calculated from your history" />

      <SegmentedControl
        label="Time range"
        size="sm"
        value={range}
        onChange={setRange}
        segments={RANGE_ORDER.map((key) => ({ value: key, label: RANGE_LABELS[key] }))}
      />

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <StatCard
          icon={Flame}
          label="Current"
          value={stats ? `${stats.current}` : '—'}
          hint={stats?.current === 1 ? 'day' : 'days'}
        />
        <StatCard
          icon={Trophy}
          label="Longest"
          value={stats ? `${stats.longest}` : '—'}
          hint="days in a row"
        />
        <StatCard
          icon={Activity}
          label="On plan"
          value={totals ? `${totals.daysOnPlan}` : '—'}
          hint={totals ? `of ${totals.daysTracked} tracked days` : undefined}
        />
        <StatCard
          icon={Dumbbell}
          label="Workouts"
          value={totals ? `${totals.workoutsCompleted}` : '—'}
          hint="completed"
        />
        <StatCard
          icon={Clock}
          label="Focused"
          value={totals ? formatDuration(totals.productiveMinutes) : '—'}
          hint="logged time"
        />
        <StatCard
          icon={CheckCircle2}
          label="Tasks"
          value={totals ? `${totals.tasksCompleted}` : '—'}
          hint="completed"
        />
      </div>

      <SectionLabel>Last 365 days</SectionLabel>
      <Card className="p-3">
        <div className="mb-3 space-y-2">
          <SegmentedControl
            label="Heatmap filter"
            size="sm"
            value={metricChoice}
            onChange={setMetricChoice}
            segments={[
              { value: 'overall', label: 'Overall' },
              { value: 'workout', label: 'Workout' },
              { value: 'work', label: 'Work' },
              { value: 'habit', label: 'Habit' },
            ]}
          />
          {metricChoice === 'habit' ? (
            <select
              aria-label="Choose a habit"
              value={habitId}
              onChange={(event) => setHabitId(event.target.value)}
              className="w-full px-3 py-2 text-sm"
            >
              <option value="">Select a habit…</option>
              {habitOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        {heatmapSeries ? (
          <Heatmap
            series={heatmapSeries.series}
            metric={metric}
            weekStartsOn={weekStartsOn}
            today={today}
            habitHistory={metricChoice === 'habit' ? habitHistory : undefined}
            onOpenDay={(date) => navigate({ name: 'today', date })}
          />
        ) : (
          <div className="h-28 animate-pulse rounded-xl bg-raised" />
        )}

        <p className="mt-3 text-[11px] leading-relaxed text-ink-faint">
          Food is intentionally left out of this chart and of every streak. Rest, sick and
          planned-off days are outlined in blue and count as on plan.
        </p>
      </Card>

      <SectionLabel>Weekly completion</SectionLabel>
      <Card className="p-3">
        {rangeSeries ? (
          <BarChart
            points={weekly}
            emptyLabel="Track a few days and your weekly completion will show up here."
          />
        ) : (
          <div className="h-32 animate-pulse rounded-xl bg-raised" />
        )}
      </Card>

      <SectionLabel>Monthly completion</SectionLabel>
      <Card className="p-3">
        {rangeSeries ? (
          <BarChart
            points={monthly}
            emptyLabel="Once you have a month of history this chart fills in."
          />
        ) : (
          <div className="h-32 animate-pulse rounded-xl bg-raised" />
        )}
      </Card>

      <SectionLabel>Work categories</SectionLabel>
      <Card className="p-3">
        <CategoryBars
          rows={categoryRows}
          emptyLabel="Complete some work tasks with a category to see where your time goes."
        />
      </Card>

      <SectionLabel>Most consistent habits</SectionLabel>
      <Card>
        {habits.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="Not enough history yet"
            description="After a habit has been scheduled a few times, its consistency shows up here."
          />
        ) : (
          <ul className="divide-y divide-line/60">
            {habits.map((habit) => (
              <li key={habit.templateTaskId} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-ink">{habit.title}</p>
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    {habit.completedDays}/{habit.plannedDays} days
                    {habit.current > 0 ? ` · ${habit.current} in a row` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <div className="h-1.5 w-16 overflow-hidden rounded-full bg-raised">
                    <div
                      className={cx(
                        'h-full rounded-full',
                        habit.completionRate >= 0.7 ? 'bg-accent' : 'bg-accent/40',
                      )}
                      style={{ width: `${Math.round(habit.completionRate * 100)}%` }}
                      aria-hidden="true"
                    />
                  </div>
                  <span className="w-9 text-right text-xs tabular-nums text-ink-muted">
                    {Math.round(habit.completionRate * 100)}%
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <SectionLabel>Consistency</SectionLabel>
      <Card className="divide-y divide-line/60">
        <CardHeader
          title="This week"
          subtitle={
            stats ? `${stats.weekly.done} of ${stats.weekly.planned} days on plan` : 'Loading…'
          }
          action={
            <span className="text-sm font-semibold tabular-nums text-accent">
              {stats ? `${Math.round(stats.weekly.pct * 100)}%` : '—'}
            </span>
          }
        />
        <CardHeader
          title="This month"
          subtitle={
            stats ? `${stats.monthly.done} of ${stats.monthly.planned} days on plan` : 'Loading…'
          }
          action={
            <span className="text-sm font-semibold tabular-nums text-accent">
              {stats ? `${Math.round(stats.monthly.pct * 100)}%` : '—'}
            </span>
          }
        />
        <CardHeader
          title="Productive days"
          subtitle="Days where you met your threshold with real work done"
          action={
            <span className="text-sm font-semibold tabular-nums text-accent">
              {stats ? stats.totalProductiveDays : '—'}
            </span>
          }
        />
        <CardHeader
          title="Tasks completed"
          subtitle="All time"
          action={
            <span className="text-sm font-semibold tabular-nums text-accent">
              {stats ? stats.totalCompletedTasks : '—'}
            </span>
          }
        />
      </Card>
    </Page>
  );
}
