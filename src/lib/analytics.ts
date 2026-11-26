/**
 * Aggregations behind the Activity screen. Everything here is a pure function over a
 * `DaySummary[]` series (plus raw day tasks where per-task detail is required), which
 * keeps the charts trivially testable and independent of IndexedDB.
 */
import type {
  Category,
  DateKey,
  DaySummary,
  DayTask,
  HeatmapMetric,
  RangeKey,
  RoutineTask,
} from '../types';
import { addDays, diffDays, formatMediumDate, monthShort, startOfMonth, startOfWeek } from './dates';
import { computeHabitStreak, type HabitStreak } from './streaks';

export const RANGE_LABELS: Record<RangeKey, string> = {
  '7d': '7 days',
  '30d': '30 days',
  '90d': '90 days',
  '1y': 'Year',
  all: 'All time',
};

export const RANGE_ORDER: RangeKey[] = ['7d', '30d', '90d', '1y', 'all'];

/** Inclusive date window for a range selector value. */
export function resolveRange(
  range: RangeKey,
  today: DateKey,
  trackingStartDate: DateKey,
): { from: DateKey; to: DateKey } {
  switch (range) {
    case '7d':
      return { from: addDays(today, -6), to: today };
    case '30d':
      return { from: addDays(today, -29), to: today };
    case '90d':
      return { from: addDays(today, -89), to: today };
    case '1y':
      return { from: addDays(today, -364), to: today };
    case 'all':
    default:
      return {
        from: diffDays(trackingStartDate, today) < 0 ? today : trackingStartDate,
        to: today,
      };
  }
}

export interface BarPoint {
  key: string;
  label: string;
  /** 0..1 completion for the bucket. */
  value: number;
  done: number;
  planned: number;
  caption: string;
}

function bucketStat(days: readonly DaySummary[]): { done: number; planned: number; pct: number } {
  const relevant = days.filter((day) => day.kind === 'tracked' || day.kind === 'missed');
  const planned = relevant.filter((day) => day.scoredTotal > 0 || day.kind === 'tracked').length;
  const done = relevant.filter((day) => day.success).length;
  return { done, planned, pct: planned === 0 ? 0 : done / planned };
}

/** Week-by-week completion, oldest first. */
export function weeklyCompletion(
  series: readonly DaySummary[],
  weekStartsOn: 0 | 1,
  maxWeeks = 12,
): BarPoint[] {
  const buckets = new Map<DateKey, DaySummary[]>();
  for (const day of series) {
    if (day.kind === 'future' || day.kind === 'untracked') continue;
    const key = startOfWeek(day.date, weekStartsOn);
    const list = buckets.get(key);
    if (list) list.push(day);
    else buckets.set(key, [day]);
  }

  return [...buckets.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .slice(-maxWeeks)
    .map(([key, days]) => {
      const stat = bucketStat(days);
      return {
        key,
        label: monthShort(key) + ' ' + String(Number(key.slice(8, 10))),
        value: stat.pct,
        done: stat.done,
        planned: stat.planned,
        caption: `Week of ${formatMediumDate(key)} · ${stat.done}/${stat.planned} days on plan`,
      };
    });
}

/** Month-by-month completion, oldest first. */
export function monthlyCompletion(series: readonly DaySummary[], maxMonths = 12): BarPoint[] {
  const buckets = new Map<DateKey, DaySummary[]>();
  for (const day of series) {
    if (day.kind === 'future' || day.kind === 'untracked') continue;
    const key = startOfMonth(day.date);
    const list = buckets.get(key);
    if (list) list.push(day);
    else buckets.set(key, [day]);
  }

  return [...buckets.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .slice(-maxMonths)
    .map(([key, days]) => {
      const stat = bucketStat(days);
      return {
        key,
        label: monthShort(key),
        value: stat.pct,
        done: stat.done,
        planned: stat.planned,
        caption: `${monthShort(key)} ${key.slice(0, 4)} · ${stat.done}/${stat.planned} days on plan`,
      };
    });
}

export type HeatLevel = 0 | 1 | 2 | 3 | 4;

export interface HeatCell {
  day: DaySummary;
  level: HeatLevel;
  /** Nothing recorded and nothing to record — rendered as an empty slot. */
  empty: boolean;
  future: boolean;
  excused: boolean;
}

function metricValue(day: DaySummary, metric: HeatmapMetric): number {
  if (metric === 'workout') return day.workoutPct;
  if (metric === 'work') return day.workPct;
  return day.overallPct;
}

function metricPlanned(day: DaySummary, metric: HeatmapMetric): boolean {
  if (metric === 'workout') return day.workoutTotal > 0;
  if (metric === 'work') return day.workTotal > 0;
  return day.scoredTotal > 0;
}

/** Maps a completion ratio onto the five GitHub-style shades. */
export function ratioToLevel(ratio: number): HeatLevel {
  if (ratio <= 0) return 0;
  if (ratio < 0.4) return 1;
  if (ratio < 0.7) return 2;
  if (ratio < 1) return 3;
  return 4;
}

export function toHeatCell(
  day: DaySummary,
  metric: HeatmapMetric,
  habitDone?: boolean | undefined,
): HeatCell {
  const future = day.kind === 'future';
  if (typeof metric === 'object') {
    const planned = habitDone !== undefined;
    return {
      day,
      level: habitDone ? 4 : 0,
      empty: !planned,
      future,
      excused: false,
    };
  }
  const planned = metricPlanned(day, metric);
  const tracked = day.kind === 'tracked';
  const empty = future || day.kind === 'untracked' || (!planned && !tracked);
  const excused = !future && !empty && day.excused && day.status !== 'normal';
  return {
    day,
    level: empty ? 0 : excused ? 2 : ratioToLevel(metricValue(day, metric)),
    empty,
    future,
    excused,
  };
}

export interface CategoryStat {
  id: string;
  name: string;
  color: string;
  tasksDone: number;
  tasksPlanned: number;
  minutes: number;
  pct: number;
}

/** Work-category breakdown over the selected range. */
export function categoryBreakdown(tasks: readonly DayTask[], categories: readonly Category[]): CategoryStat[] {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const stats = new Map<string, CategoryStat>();

  for (const task of tasks) {
    if (task.tab !== 'work') continue;
    const id = task.categoryId ?? 'uncategorised';
    const category = byId.get(id);
    const entry =
      stats.get(id) ??
      ({
        id,
        name: category?.name ?? 'Uncategorised',
        color: category?.color ?? '#8B949E',
        tasksDone: 0,
        tasksPlanned: 0,
        minutes: 0,
        pct: 0,
      } satisfies CategoryStat);
    entry.tasksPlanned += 1;
    if (task.done) {
      entry.tasksDone += 1;
      entry.minutes += task.actualMinutes ?? task.durationMinutes ?? 0;
    }
    stats.set(id, entry);
  }

  return [...stats.values()]
    .map((entry) => ({
      ...entry,
      pct: entry.tasksPlanned === 0 ? 0 : entry.tasksDone / entry.tasksPlanned,
    }))
    .sort((a, b) => b.minutes - a.minutes || b.tasksDone - a.tasksDone);
}

export interface HabitStat extends HabitStreak {
  templateTaskId: string;
  title: string;
  tab: 'workout' | 'work' | 'food';
}

/**
 * Per-habit consistency, ordered by completion rate. Food habits are included for
 * reference but flagged so the UI can keep them out of competitive framing.
 */
export function habitConsistency(
  tasks: readonly DayTask[],
  templates: readonly RoutineTask[],
  today: DateKey,
  options: { minDays?: number } = {},
): HabitStat[] {
  const minDays = options.minDays ?? 3;
  const titleById = new Map<string, RoutineTask>();
  for (const template of templates) titleById.set(template.id, template);

  const grouped = new Map<string, { date: DateKey; done: boolean }[]>();
  for (const task of tasks) {
    if (!task.templateTaskId) continue;
    const list = grouped.get(task.templateTaskId);
    const entry = { date: task.date, done: task.done };
    if (list) list.push(entry);
    else grouped.set(task.templateTaskId, [entry]);
  }

  const stats: HabitStat[] = [];
  for (const [templateTaskId, days] of grouped) {
    if (days.length < minDays) continue;
    const template = titleById.get(templateTaskId);
    if (!template) continue;
    stats.push({
      templateTaskId,
      title: template.title,
      tab: template.tab,
      ...computeHabitStreak(days, today),
    });
  }

  return stats.sort(
    (a, b) => b.completionRate - a.completionRate || b.plannedDays - a.plannedDays,
  );
}

export interface RangeTotals {
  daysTracked: number;
  daysOnPlan: number;
  tasksCompleted: number;
  productiveMinutes: number;
  workoutsCompleted: number;
  avgCompletion: number;
}

export function rangeTotals(
  series: readonly DaySummary[],
  streakThreshold: number,
): RangeTotals {
  const relevant = series.filter((day) => day.kind === 'tracked' || day.kind === 'missed');
  const tracked = relevant.filter((day) => day.kind === 'tracked');
  const scored = relevant.filter((day) => day.scoredTotal > 0);
  return {
    daysTracked: tracked.length,
    daysOnPlan: relevant.filter((day) => day.success).length,
    tasksCompleted: relevant.reduce((sum, day) => sum + day.tasksDone, 0),
    productiveMinutes: relevant.reduce((sum, day) => sum + day.productiveMinutes, 0),
    workoutsCompleted: tracked.filter(
      (day) => day.workoutTotal > 0 && day.workoutPct + 1e-9 >= streakThreshold,
    ).length,
    avgCompletion:
      scored.length === 0
        ? 0
        : scored.reduce((sum, day) => sum + day.overallPct, 0) / scored.length,
  };
}
