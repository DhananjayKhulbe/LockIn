import { describe, expect, it } from 'vitest';
import type { ActivitySnapshot, DaySummary, Weekday } from '../types';
import { buildDaySeries } from '../lib/series';
import { computeHabitStreak, computeStreakStats, currentStreak, longestStreak } from '../lib/streaks';
import { addDays, weekdayOf } from '../lib/dates';
import type { TemplateWeekdayStats } from '../lib/recurrence';

const TODAY = '2026-11-25';

function summary(date: string, overrides: Partial<DaySummary> = {}): DaySummary {
  return {
    date,
    weekday: weekdayOf(date),
    kind: 'tracked',
    status: 'normal',
    overallPct: 1,
    workoutPct: 1,
    workPct: 1,
    foodPct: 1,
    scoredDone: 3,
    scoredTotal: 3,
    workoutDone: 1,
    workoutTotal: 1,
    workDone: 2,
    workTotal: 2,
    tasksDone: 3,
    tasksTotal: 3,
    productiveMinutes: 60,
    excused: false,
    success: true,
    ...overrides,
  };
}

/** Builds a run of consecutive days ending at `TODAY`. */
function run(length: number, overrides: (index: number) => Partial<DaySummary> = () => ({})) {
  return Array.from({ length }, (_, index) => {
    const date = addDays(TODAY, index - (length - 1));
    return summary(date, overrides(index));
  });
}

describe('currentStreak', () => {
  it('counts consecutive satisfied days ending today', () => {
    expect(currentStreak(run(5), TODAY).length).toBe(5);
  });

  it('does not punish a today that is still in progress', () => {
    const series = run(4);
    const last = series[series.length - 1]!;
    series[series.length - 1] = summary(last.date, {
      success: false,
      scoredDone: 0,
      overallPct: 0,
    });
    // Yesterday and before still count: the streak is alive, just not extended yet.
    expect(currentStreak(series, TODAY).length).toBe(3);
  });

  it('breaks on a missed day', () => {
    const series = run(6);
    series[2] = summary(series[2]!.date, { success: false, overallPct: 0.2 });
    expect(currentStreak(series, TODAY).length).toBe(3);
  });

  it('keeps the streak alive through rest, sick and off days', () => {
    const series = run(5, (index) =>
      index === 2
        ? { status: 'sick', excused: true, success: true, scoredDone: 0, overallPct: 0 }
        : {},
    );
    expect(currentStreak(series, TODAY).length).toBe(5);
  });

  it('stops at the edge of the tracked window', () => {
    const series = [
      summary(addDays(TODAY, -3), { kind: 'untracked', success: false }),
      summary(addDays(TODAY, -2)),
      summary(addDays(TODAY, -1)),
      summary(TODAY),
    ];
    expect(currentStreak(series, TODAY).length).toBe(3);
  });

  it('reports zero on an empty history', () => {
    expect(currentStreak([], TODAY).length).toBe(0);
  });
});

describe('longestStreak', () => {
  it('finds the best historical run and its range', () => {
    const series = run(10, (index) => (index === 4 ? { success: false, overallPct: 0 } : {}));
    const best = longestStreak(series);
    expect(best?.length).toBe(5);
    expect(best?.to).toBe(TODAY);
    expect(best?.from).toBe(addDays(TODAY, -4));
  });

  it('ignores future days', () => {
    const series = [
      ...run(3),
      summary(addDays(TODAY, 1), { kind: 'future' }),
      summary(addDays(TODAY, 2), { kind: 'future' }),
    ];
    expect(longestStreak(series)?.length).toBe(3);
  });
});

describe('computeStreakStats', () => {
  it('aggregates totals, workouts and consistency', () => {
    const series = run(7, (index) => ({
      tasksDone: 4,
      productiveMinutes: 30,
      workoutTotal: index % 2 === 0 ? 1 : 0,
      workoutPct: index % 2 === 0 ? 1 : 1,
    }));
    const stats = computeStreakStats(series, {
      today: TODAY,
      weekStartsOn: 0,
      streakThreshold: 0.7,
    });

    expect(stats.current).toBe(7);
    expect(stats.longest).toBe(7);
    expect(stats.totalCompletedTasks).toBe(28);
    expect(stats.productiveMinutes).toBe(210);
    expect(stats.totalProductiveDays).toBe(7);
    expect(stats.totalWorkoutsCompleted).toBe(4);
    // 2026-11-25 is a Wednesday, so a Sunday-start week holds 4 tracked days.
    expect(stats.weekly.planned).toBe(4);
    expect(stats.weekly.pct).toBe(1);
  });
});

describe('series building', () => {
  const templateStats: Record<Weekday, TemplateWeekdayStats> = {
    0: { scoredTotal: 0, workoutTotal: 0, workTotal: 0, foodTotal: 2, workoutRest: true },
    1: { scoredTotal: 4, workoutTotal: 2, workTotal: 2, foodTotal: 2, workoutRest: false },
    2: { scoredTotal: 4, workoutTotal: 2, workTotal: 2, foodTotal: 2, workoutRest: false },
    3: { scoredTotal: 4, workoutTotal: 2, workTotal: 2, foodTotal: 2, workoutRest: false },
    4: { scoredTotal: 4, workoutTotal: 2, workTotal: 2, foodTotal: 2, workoutRest: false },
    5: { scoredTotal: 4, workoutTotal: 2, workTotal: 2, foodTotal: 2, workoutRest: false },
    6: { scoredTotal: 4, workoutTotal: 2, workTotal: 2, foodTotal: 2, workoutRest: false },
  };

  function snapshot(date: string, overrides: Partial<ActivitySnapshot> = {}): ActivitySnapshot {
    return {
      date,
      weekday: weekdayOf(date),
      status: 'normal',
      overallPct: 1,
      workoutPct: 1,
      workPct: 1,
      foodPct: 1,
      scoredDone: 4,
      scoredTotal: 4,
      workoutDone: 2,
      workoutTotal: 2,
      workDone: 2,
      workTotal: 2,
      tasksDone: 6,
      tasksTotal: 6,
      productiveMinutes: 90,
      excused: false,
      success: true,
      updatedAt: 0,
      ...overrides,
    };
  }

  it('fills days that were never opened as misses derived from the template', () => {
    // Monday to Wednesday: all three weekdays have a plan in this template.
    const series = buildDaySeries({
      from: addDays(TODAY, -2),
      to: TODAY,
      snapshots: [snapshot(TODAY), snapshot(addDays(TODAY, -1))],
      templateStats,
      trackingStartDate: addDays(TODAY, -2),
      today: TODAY,
    });

    expect(series).toHaveLength(3);
    expect(series[0]?.kind).toBe('missed');
    expect(series[0]?.scoredTotal).toBe(4);
    expect(series[0]?.workoutTotal).toBe(2);
    expect(series[0]?.success).toBe(false);
    expect(series[2]?.kind).toBe('tracked');
  });

  it('marks days before tracking started as untracked, never as failures', () => {
    const series = buildDaySeries({
      from: addDays(TODAY, -5),
      to: TODAY,
      snapshots: [snapshot(TODAY)],
      templateStats,
      trackingStartDate: addDays(TODAY, -1),
      today: TODAY,
    });

    expect(series[0]?.kind).toBe('untracked');
    expect(series[0]?.success).toBe(true);
    expect(series[0]?.scoredTotal).toBe(0);
  });

  it('marks future days as future', () => {
    const series = buildDaySeries({
      from: TODAY,
      to: addDays(TODAY, 2),
      snapshots: [snapshot(TODAY)],
      templateStats,
      trackingStartDate: TODAY,
      today: TODAY,
    });

    expect(series.map((day) => day.kind)).toEqual(['tracked', 'future', 'future']);
  });

  it('excuses a missed weekday that had nothing scheduled', () => {
    // Sunday (weekday 0) has no scored tasks in this template.
    const sunday = '2026-11-22';
    const series = buildDaySeries({
      from: sunday,
      to: sunday,
      snapshots: [],
      templateStats,
      trackingStartDate: sunday,
      today: TODAY,
    });

    expect(series[0]?.kind).toBe('missed');
    expect(series[0]?.excused).toBe(true);
    expect(series[0]?.success).toBe(true);
  });

  it('keeps a streak intact across weeks when only scheduled days are tracked', () => {
    const snapshots = [0, 1, 2, 3, 4, 5, 6].map((offset) =>
      snapshot(addDays(TODAY, -offset)),
    );
    const series = buildDaySeries({
      from: addDays(TODAY, -6),
      to: TODAY,
      snapshots,
      templateStats,
      trackingStartDate: addDays(TODAY, -6),
      today: TODAY,
    });
    expect(currentStreak(series, TODAY).length).toBe(7);
  });
});

describe('computeHabitStreak', () => {
  it('treats unscheduled days as neutral rather than broken', () => {
    const days = [
      { date: '2026-11-04', done: true },
      { date: '2026-11-11', done: true },
      { date: '2026-11-18', done: true },
      { date: '2026-11-25', done: true },
    ];
    const streak = computeHabitStreak(days, TODAY);
    expect(streak.current).toBe(4);
    expect(streak.longest).toBe(4);
    expect(streak.completionRate).toBe(1);
  });

  it('does not count an unfinished today against the habit', () => {
    const days = [
      { date: '2026-11-23', done: true },
      { date: '2026-11-24', done: true },
      { date: TODAY, done: false },
    ];
    expect(computeHabitStreak(days, TODAY).current).toBe(2);
  });

  it('resets after a missed scheduled day', () => {
    const days = [
      { date: '2026-11-21', done: true },
      { date: '2026-11-22', done: false },
      { date: '2026-11-23', done: true },
      { date: '2026-11-24', done: true },
      { date: TODAY, done: true },
    ];
    const streak = computeHabitStreak(days, TODAY);
    expect(streak.current).toBe(3);
    expect(streak.longest).toBe(3);
    expect(streak.completedDays).toBe(4);
    expect(streak.plannedDays).toBe(5);
  });

  it('ignores days in the future', () => {
    const days = [
      { date: TODAY, done: true },
      { date: addDays(TODAY, 1), done: false },
    ];
    expect(computeHabitStreak(days, TODAY).current).toBe(1);
  });
});
