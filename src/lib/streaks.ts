/**
 * Streak engine.
 *
 * Streaks are *always* recomputed from the historical series — there is no stored
 * counter to drift, double-count after a midnight rollover, or go stale when the
 * user edits a day from last week.
 *
 * A day keeps the streak alive when it is "satisfied": it either met the completion
 * threshold or was excused (rest, sick, day off, or nothing scheduled). Today is
 * never counted as a miss while it is still in progress.
 */
import type { DateKey, DaySummary } from '../types';
import { diffDays, startOfMonth, startOfWeek } from './dates';

export interface StreakRange {
  from: DateKey;
  to: DateKey;
  length: number;
}

export interface ConsistencyStat {
  done: number;
  planned: number;
  pct: number;
}

export interface StreakStats {
  current: number;
  currentFrom?: DateKey;
  longest: number;
  longestRange?: StreakRange;
  totalCompletedTasks: number;
  totalProductiveDays: number;
  totalWorkoutsCompleted: number;
  productiveMinutes: number;
  weekly: ConsistencyStat;
  monthly: ConsistencyStat;
}

function isSatisfied(day: DaySummary): boolean {
  if (day.kind === 'future' || day.kind === 'untracked') return false;
  return day.success;
}

/** Days outside the tracked window neither extend nor break a run. */
function isCountable(day: DaySummary): boolean {
  return day.kind === 'tracked' || day.kind === 'missed';
}

/**
 * Length of the run ending at `today`, walking backwards.
 * Today only counts once it is satisfied; an unfinished today is skipped rather than
 * treated as a broken streak.
 */
export function currentStreak(
  series: readonly DaySummary[],
  today: DateKey,
): { length: number; from?: DateKey } {
  const upToToday = series.filter((day) => diffDays(day.date, today) >= 0);
  let index = upToToday.length - 1;
  if (index < 0) return { length: 0 };

  const last = upToToday[index];
  if (last && last.date === today && !isSatisfied(last)) index -= 1;

  let length = 0;
  let from: DateKey | undefined;
  for (; index >= 0; index -= 1) {
    const day = upToToday[index];
    if (!day || !isCountable(day) || !isSatisfied(day)) break;
    length += 1;
    from = day.date;
  }
  return from ? { length, from } : { length };
}

export function longestStreak(series: readonly DaySummary[]): StreakRange | undefined {
  let best: StreakRange | undefined;
  let runLength = 0;
  let runStart: DateKey | undefined;

  for (const day of series) {
    if (day.kind === 'future') break;
    if (!isCountable(day) || !isSatisfied(day)) {
      runLength = 0;
      runStart = undefined;
      continue;
    }
    runLength += 1;
    runStart ??= day.date;
    if (!best || runLength > best.length) {
      best = { from: runStart, to: day.date, length: runLength };
    }
  }
  return best;
}

function consistency(days: readonly DaySummary[]): ConsistencyStat {
  const relevant = days.filter((day) => isCountable(day));
  const planned = relevant.filter((day) => day.scoredTotal > 0 || day.kind === 'tracked').length;
  const done = relevant.filter((day) => isSatisfied(day)).length;
  return { done, planned, pct: planned === 0 ? 0 : done / planned };
}

export interface StreakStatsOptions {
  today: DateKey;
  weekStartsOn: 0 | 1;
  /** A workout counts as completed once this fraction of its required items is done. */
  streakThreshold: number;
}

export function computeStreakStats(
  series: readonly DaySummary[],
  options: StreakStatsOptions,
): StreakStats {
  const current = currentStreak(series, options.today);
  const longest = longestStreak(series);

  const past = series.filter((day) => isCountable(day));
  const weekStart = startOfWeek(options.today, options.weekStartsOn);
  const monthStart = startOfMonth(options.today);

  const totals = past.reduce(
    (acc, day) => {
      acc.tasks += day.tasksDone;
      acc.minutes += day.productiveMinutes;
      if (day.success && day.scoredDone > 0) acc.productiveDays += 1;
      return acc;
    },
    { tasks: 0, minutes: 0, productiveDays: 0 },
  );

  return {
    current: current.length,
    currentFrom: current.from,
    longest: longest?.length ?? 0,
    longestRange: longest,
    totalCompletedTasks: totals.tasks,
    totalProductiveDays: totals.productiveDays,
    totalWorkoutsCompleted: past.filter(
      (day) =>
        day.kind === 'tracked' &&
        day.workoutTotal > 0 &&
        day.workoutPct + 1e-9 >= options.streakThreshold,
    ).length,
    productiveMinutes: totals.minutes,
    weekly: consistency(past.filter((day) => diffDays(weekStart, day.date) >= 0)),
    monthly: consistency(past.filter((day) => diffDays(monthStart, day.date) >= 0)),
  };
}

export interface HabitDay {
  date: DateKey;
  done: boolean;
}

export interface HabitStreak {
  current: number;
  longest: number;
  completionRate: number;
  plannedDays: number;
  completedDays: number;
}

/**
 * Per-habit streak. Days where the habit was not scheduled are neutral: they neither
 * extend nor break the run, so a Monday-only habit can hold a streak across weeks.
 */
export function computeHabitStreak(days: readonly HabitDay[], today: DateKey): HabitStreak {
  const history = days
    .filter((day) => diffDays(day.date, today) >= 0)
    .slice()
    .sort((a, b) => (a.date < b.date ? -1 : 1));

  let longest = 0;
  let run = 0;
  for (const day of history) {
    if (day.done) {
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
  }

  let index = history.length - 1;
  const last = history[index];
  if (last && last.date === today && !last.done) index -= 1;
  let current = 0;
  for (; index >= 0; index -= 1) {
    const day = history[index];
    if (!day || !day.done) break;
    current += 1;
  }

  const completedDays = history.filter((day) => day.done).length;
  return {
    current,
    longest,
    completionRate: history.length === 0 ? 0 : completedDays / history.length,
    plannedDays: history.length,
    completedDays,
  };
}
