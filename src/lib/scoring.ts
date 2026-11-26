/**
 * Completion scoring.
 *
 * Deliberate product rules encoded here:
 *  - Food is tracked but never scored. Eating an extra snack, swapping a meal or
 *    skipping an optional one has zero effect on completion or streaks.
 *  - Optional tasks are reminders, not obligations: they are excluded from the
 *    denominator entirely.
 *  - Explicitly skipped tasks are removed from the denominator rather than counted
 *    as misses, so consciously dropping a task is not a failure.
 *  - Recovery days remove workout tasks from scoring: resting *is* following the plan.
 *  - A day with nothing scheduled, or a rest/sick/off day, is "excused" and keeps a
 *    streak alive.
 */
import type { ActivitySnapshot, DayRecord, DayStatus, DayTask, Settings, TabKind } from '../types';
import { weekdayOf } from './dates';

export interface ScoreOptions {
  streakThreshold: number;
  includeWorkoutInScore: boolean;
  includeWorkInScore: boolean;
  /** True when the weekday is configured as a recovery day. */
  workoutRest: boolean;
}

export function scoreOptionsFromSettings(settings: Settings, workoutRest: boolean): ScoreOptions {
  return {
    streakThreshold: settings.streakThreshold,
    includeWorkoutInScore: settings.includeWorkoutInScore,
    includeWorkInScore: settings.includeWorkInScore,
    workoutRest,
  };
}

interface Tally {
  done: number;
  total: number;
}

function emptyTally(): Tally {
  return { done: 0, total: 0 };
}

/** A task counts towards a completion ratio only if it is required and not skipped. */
function countsTowardsScore(task: DayTask): boolean {
  return !task.optional && !task.skipped;
}

function ratio(tally: Tally): number {
  return tally.total === 0 ? 0 : tally.done / tally.total;
}

export interface TabProgress {
  done: number;
  total: number;
  /** Completion ratio over required tasks; 1 when nothing is required. */
  pct: number;
  /** Includes optional tasks, for the "3 of 5" labels in the UI. */
  allDone: number;
  allTotal: number;
}

/** Per-tab progress used by the dashboard headers. */
export function tabProgress(tasks: DayTask[], tab: TabKind): TabProgress {
  const scoped = tasks.filter((task) => task.tab === tab);
  const required = scoped.filter(countsTowardsScore);
  const done = required.filter((task) => task.done).length;
  return {
    done,
    total: required.length,
    pct: required.length === 0 ? 1 : done / required.length,
    allDone: scoped.filter((task) => task.done).length,
    allTotal: scoped.length,
  };
}

/**
 * Computes the derived activity snapshot for a materialised day.
 */
export function scoreDay(
  record: Pick<DayRecord, 'date' | 'status'>,
  tasks: DayTask[],
  options: ScoreOptions,
  now: number = Date.now(),
): ActivitySnapshot {
  const workout = emptyTally();
  const work = emptyTally();
  const food = emptyTally();
  let productiveMinutes = 0;
  let tasksDone = 0;

  for (const task of tasks) {
    if (task.done) {
      tasksDone += 1;
      if (task.tab !== 'food') {
        productiveMinutes += task.actualMinutes ?? task.durationMinutes ?? 0;
      }
    }

    const bucket = task.tab === 'workout' ? workout : task.tab === 'work' ? work : food;
    if (task.tab === 'food') {
      // Food is counted for display only; optional/skipped still excluded for sanity.
      if (countsTowardsScore(task)) {
        bucket.total += 1;
        if (task.done) bucket.done += 1;
      }
      continue;
    }
    if (!countsTowardsScore(task)) continue;
    bucket.total += 1;
    if (task.done) bucket.done += 1;
  }

  const scored = emptyTally();
  // Recovery days drop workout tasks from the score instead of demanding them.
  if (options.includeWorkoutInScore && !options.workoutRest) {
    scored.done += workout.done;
    scored.total += workout.total;
  }
  if (options.includeWorkInScore) {
    scored.done += work.done;
    scored.total += work.total;
  }

  const excused = record.status !== 'normal' || scored.total === 0;
  const overallPct = scored.total === 0 ? 1 : scored.done / scored.total;
  const success = excused || overallPct + 1e-9 >= options.streakThreshold;

  return {
    date: record.date,
    weekday: weekdayOf(record.date),
    status: record.status,
    overallPct,
    workoutPct: options.workoutRest || workout.total === 0 ? 1 : ratio(workout),
    workPct: work.total === 0 ? 1 : ratio(work),
    foodPct: food.total === 0 ? 1 : ratio(food),
    scoredDone: scored.done,
    scoredTotal: scored.total,
    workoutDone: workout.done,
    workoutTotal: options.workoutRest ? 0 : workout.total,
    workDone: work.done,
    workTotal: work.total,
    tasksDone,
    tasksTotal: tasks.length,
    productiveMinutes,
    excused,
    success,
    updatedAt: now,
  };
}

/** Human-readable label for a day status. */
export function dayStatusLabel(status: DayStatus): string {
  switch (status) {
    case 'rest':
      return 'Rest day';
    case 'sick':
      return 'Sick day';
    case 'off':
      return 'Day off';
    default:
      return 'Normal day';
  }
}

/** Supportive one-liner for the dashboard. Never guilt-inducing by design. */
export function completionBlurb(snapshot: {
  status: DayStatus;
  scoredDone: number;
  scoredTotal: number;
  success: boolean;
}): string {
  if (snapshot.status !== 'normal') return `${dayStatusLabel(snapshot.status)} — counts as on plan`;
  if (snapshot.scoredTotal === 0) return 'Nothing scheduled today';
  if (snapshot.success) return `${snapshot.scoredDone} of ${snapshot.scoredTotal} done — on plan`;
  return `${snapshot.scoredDone} of ${snapshot.scoredTotal} done`;
}
