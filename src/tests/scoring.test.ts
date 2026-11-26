import { describe, expect, it } from 'vitest';
import { scoreDay, tabProgress, type ScoreOptions } from '../lib/scoring';
import { makeDayTask, tasksFor } from './factories';

const DATE = '2026-11-25';

function options(overrides: Partial<ScoreOptions> = {}): ScoreOptions {
  return {
    streakThreshold: 0.7,
    includeWorkoutInScore: true,
    includeWorkInScore: true,
    workoutRest: false,
    ...overrides,
  };
}

describe('scoreDay', () => {
  it('scores completed required tasks across workout and work', () => {
    const tasks = [...tasksFor(DATE, 'workout', 4, 2), ...tasksFor(DATE, 'work', 6, 5)];
    const snapshot = scoreDay({ date: DATE, status: 'normal' }, tasks, options());

    expect(snapshot.scoredTotal).toBe(10);
    expect(snapshot.scoredDone).toBe(7);
    expect(snapshot.overallPct).toBeCloseTo(0.7);
    expect(snapshot.workoutPct).toBeCloseTo(0.5);
    expect(snapshot.workPct).toBeCloseTo(5 / 6);
    expect(snapshot.success).toBe(true);
  });

  it('never lets food affect the score', () => {
    const tasks = [
      ...tasksFor(DATE, 'work', 2, 2),
      // A full day of missed meals must not move the needle.
      ...tasksFor(DATE, 'food', 8, 0),
    ];
    const snapshot = scoreDay({ date: DATE, status: 'normal' }, tasks, options());

    expect(snapshot.scoredTotal).toBe(2);
    expect(snapshot.overallPct).toBe(1);
    expect(snapshot.success).toBe(true);
    expect(snapshot.foodPct).toBe(0);
  });

  it('excludes optional tasks from the denominator', () => {
    const tasks = [
      makeDayTask({ date: DATE, tab: 'work', done: true }),
      makeDayTask({ date: DATE, tab: 'work', optional: true, done: false }),
      makeDayTask({ date: DATE, tab: 'work', optional: true, done: false }),
    ];
    const snapshot = scoreDay({ date: DATE, status: 'normal' }, tasks, options());

    expect(snapshot.scoredTotal).toBe(1);
    expect(snapshot.overallPct).toBe(1);
  });

  it('removes skipped tasks instead of counting them as misses', () => {
    const tasks = [
      makeDayTask({ date: DATE, tab: 'work', done: true }),
      makeDayTask({ date: DATE, tab: 'work', skipped: true }),
    ];
    const snapshot = scoreDay({ date: DATE, status: 'normal' }, tasks, options());

    expect(snapshot.scoredTotal).toBe(1);
    expect(snapshot.success).toBe(true);
  });

  it('drops workout tasks from scoring on a recovery day', () => {
    const tasks = [...tasksFor(DATE, 'workout', 5, 0), ...tasksFor(DATE, 'work', 2, 2)];
    const snapshot = scoreDay(
      { date: DATE, status: 'normal' },
      tasks,
      options({ workoutRest: true }),
    );

    expect(snapshot.scoredTotal).toBe(2);
    expect(snapshot.workoutTotal).toBe(0);
    expect(snapshot.workoutPct).toBe(1);
    expect(snapshot.success).toBe(true);
  });

  it('excuses rest, sick and planned-off days regardless of completion', () => {
    const tasks = tasksFor(DATE, 'work', 5, 0);
    for (const status of ['rest', 'sick', 'off'] as const) {
      const snapshot = scoreDay({ date: DATE, status }, tasks, options());
      expect(snapshot.excused).toBe(true);
      expect(snapshot.success).toBe(true);
    }
  });

  it('excuses a day with nothing scheduled', () => {
    const snapshot = scoreDay({ date: DATE, status: 'normal' }, [], options());
    expect(snapshot.excused).toBe(true);
    expect(snapshot.success).toBe(true);
    expect(snapshot.overallPct).toBe(1);
  });

  it('fails a day that falls below the threshold', () => {
    const snapshot = scoreDay(
      { date: DATE, status: 'normal' },
      tasksFor(DATE, 'work', 10, 6),
      options(),
    );
    expect(snapshot.overallPct).toBeCloseTo(0.6);
    expect(snapshot.success).toBe(false);
    expect(snapshot.excused).toBe(false);
  });

  it('respects a threshold of exactly 100%', () => {
    const almost = scoreDay(
      { date: DATE, status: 'normal' },
      tasksFor(DATE, 'work', 4, 3),
      options({ streakThreshold: 1 }),
    );
    const all = scoreDay(
      { date: DATE, status: 'normal' },
      tasksFor(DATE, 'work', 4, 4),
      options({ streakThreshold: 1 }),
    );
    expect(almost.success).toBe(false);
    expect(all.success).toBe(true);
  });

  it('honours the per-tab scoring switches', () => {
    const tasks = [...tasksFor(DATE, 'workout', 2, 2), ...tasksFor(DATE, 'work', 2, 0)];
    const workoutOnly = scoreDay(
      { date: DATE, status: 'normal' },
      tasks,
      options({ includeWorkInScore: false }),
    );
    expect(workoutOnly.scoredTotal).toBe(2);
    expect(workoutOnly.success).toBe(true);
  });

  it('sums logged minutes from productive tabs only, preferring actuals', () => {
    const tasks = [
      makeDayTask({ date: DATE, tab: 'work', done: true, durationMinutes: 60, actualMinutes: 75 }),
      makeDayTask({ date: DATE, tab: 'workout', done: true, durationMinutes: 30 }),
      makeDayTask({ date: DATE, tab: 'work', done: false, durationMinutes: 90 }),
      makeDayTask({ date: DATE, tab: 'food', done: true, durationMinutes: 20 }),
    ];
    const snapshot = scoreDay({ date: DATE, status: 'normal' }, tasks, options());
    expect(snapshot.productiveMinutes).toBe(105);
  });
});

describe('tabProgress', () => {
  it('reports required and total counts separately', () => {
    const tasks = [
      makeDayTask({ tab: 'food', done: true }),
      makeDayTask({ tab: 'food', done: false }),
      makeDayTask({ tab: 'food', optional: true, done: true }),
      makeDayTask({ tab: 'work', done: true }),
    ];
    const food = tabProgress(tasks, 'food');

    expect(food.total).toBe(2);
    expect(food.done).toBe(1);
    expect(food.allTotal).toBe(3);
    expect(food.allDone).toBe(2);
    expect(food.pct).toBeCloseTo(0.5);
  });

  it('treats a tab with no required tasks as complete', () => {
    expect(tabProgress([], 'workout').pct).toBe(1);
  });
});
