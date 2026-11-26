/**
 * Builds the dense day-by-day series that every statistic is derived from.
 *
 * Only materialised days exist in IndexedDB, but streaks need to know about the gaps
 * too: a Tuesday the user never opened still had a planned routine, so it has to
 * surface as a miss. This module fills those gaps from the weekly template, and
 * leaves days before the user started tracking out of the picture entirely so the
 * app never retro-blames you for last year.
 */
import type { ActivitySnapshot, DateKey, DaySummary, Weekday } from '../types';
import { diffDays, eachDay, weekdayOf } from './dates';
import type { TemplateWeekdayStats } from './recurrence';

export interface SeriesOptions {
  from: DateKey;
  to: DateKey;
  snapshots: readonly ActivitySnapshot[];
  templateStats: Record<Weekday, TemplateWeekdayStats>;
  trackingStartDate: DateKey;
  today: DateKey;
}

function summaryFromSnapshot(snapshot: ActivitySnapshot): DaySummary {
  return {
    date: snapshot.date,
    weekday: snapshot.weekday,
    kind: 'tracked',
    status: snapshot.status,
    overallPct: snapshot.overallPct,
    workoutPct: snapshot.workoutPct,
    workPct: snapshot.workPct,
    foodPct: snapshot.foodPct,
    scoredDone: snapshot.scoredDone,
    scoredTotal: snapshot.scoredTotal,
    workoutDone: snapshot.workoutDone,
    workoutTotal: snapshot.workoutTotal,
    workDone: snapshot.workDone,
    workTotal: snapshot.workTotal,
    tasksDone: snapshot.tasksDone,
    tasksTotal: snapshot.tasksTotal,
    productiveMinutes: snapshot.productiveMinutes,
    excused: snapshot.excused,
    success: snapshot.success,
  };
}

function placeholderSummary(
  date: DateKey,
  kind: DaySummary['kind'],
  stats: TemplateWeekdayStats,
): DaySummary {
  const planned = stats.scoredTotal;
  // A day with nothing planned cannot be failed.
  const excused = kind !== 'missed' || planned === 0;
  return {
    date,
    weekday: weekdayOf(date),
    kind,
    status: 'normal',
    overallPct: planned === 0 ? 1 : 0,
    workoutPct: stats.workoutRest || stats.workoutTotal === 0 ? 1 : 0,
    workPct: stats.workTotal === 0 ? 1 : 0,
    foodPct: stats.foodTotal === 0 ? 1 : 0,
    scoredDone: 0,
    scoredTotal: kind === 'missed' ? planned : 0,
    workoutDone: 0,
    workoutTotal: kind === 'missed' && !stats.workoutRest ? stats.workoutTotal : 0,
    workDone: 0,
    workTotal: kind === 'missed' ? stats.workTotal : 0,
    tasksDone: 0,
    tasksTotal: 0,
    productiveMinutes: 0,
    excused,
    success: excused,
  };
}

/** Oldest-to-newest series covering every calendar day in the range. */
export function buildDaySeries(options: SeriesOptions): DaySummary[] {
  const byDate = new Map<DateKey, ActivitySnapshot>();
  for (const snapshot of options.snapshots) byDate.set(snapshot.date, snapshot);

  return eachDay(options.from, options.to).map((date) => {
    const snapshot = byDate.get(date);
    if (snapshot) {
      const summary = summaryFromSnapshot(snapshot);
      if (diffDays(options.today, date) > 0) return { ...summary, kind: 'future' };
      return summary;
    }
    const stats = options.templateStats[weekdayOf(date)];
    if (diffDays(options.today, date) > 0) return placeholderSummary(date, 'future', stats);
    if (diffDays(options.trackingStartDate, date) < 0) {
      return placeholderSummary(date, 'untracked', stats);
    }
    return placeholderSummary(date, 'missed', stats);
  });
}
