/**
 * Reactive reads.
 *
 * Dexie's `liveQuery` re-runs a query whenever any table it touched changes, so the
 * UI never has to know when to refetch and there is no client-side cache to
 * invalidate. These hooks are the only bridge between the repository and React.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo } from 'react';
import type { ActivitySnapshot, Category, DateKey, DaySummary, RangeKey, RoutineTask, Settings, TabKind, Weekday } from '../types';
import {
  ensureDay,
  getDayView,
  getRoutineSlice,
  listActivity,
  listAllRoutineTasks,
  listCategories,
  listDayTasksBetween,
  listRoutineDays,
  getSettings,
  type DayView,
  type RoutineSlice,
} from '../db/repository';
import { buildTemplateStats } from '../lib/recurrence';
import { buildDaySeries } from '../lib/series';
import { computeStreakStats, type StreakStats } from '../lib/streaks';
import { addDays, diffDays } from '../lib/dates';
import { resolveRange } from '../lib/analytics';
import { db } from '../db/database';

export function useSettings(): Settings | undefined {
  return useLiveQuery(() => getSettings(), []);
}

export function useCategories(): Category[] {
  return useLiveQuery(() => listCategories(), [], [] as Category[]);
}

export function useRoutineDays() {
  return useLiveQuery(() => listRoutineDays(), [], []);
}

export function useRoutineSlice(day: Weekday, tab: TabKind): RoutineSlice | undefined {
  return useLiveQuery(() => getRoutineSlice(day, tab), [day, tab]);
}

export function useAllRoutineTasks(): RoutineTask[] {
  return useLiveQuery(() => listAllRoutineTasks(), [], [] as RoutineTask[]);
}

/**
 * A day's plan plus its completion state.
 *
 * Only *today* is materialised just by being viewed, so that the day you are living
 * is frozen against later routine edits. Every other day stays a virtual preview of
 * the template until something is actually changed on it — browsing back through
 * history therefore never invents records, and looking ahead keeps future days in
 * sync with the routine.
 */
export function useDayView(date: DateKey, today: DateKey): DayView | undefined {
  const view = useLiveQuery(() => getDayView(date), [date]);

  useEffect(() => {
    if (!view || view.materialized || date !== today) return;
    void ensureDay(date);
  }, [view, date, today]);

  return view;
}

export function useActivity(from: DateKey, to: DateKey): ActivitySnapshot[] {
  return useLiveQuery(() => listActivity(from, to), [from, to], [] as ActivitySnapshot[]);
}

export interface SeriesResult {
  series: DaySummary[];
  from: DateKey;
  to: DateKey;
}

/** Dense day series for an arbitrary window, with template-derived gap filling. */
export function useDaySeries(from: DateKey, to: DateKey, today: DateKey): SeriesResult | undefined {
  const settings = useSettings();
  const snapshots = useActivity(from, to);
  const routineDays = useRoutineDays();
  const templateTasks = useAllRoutineTasks();

  return useMemo(() => {
    if (!settings) return undefined;
    const restDays = new Set<Weekday>(
      routineDays.filter((day) => day.workoutRest).map((day) => day.day),
    );
    const templateStats = buildTemplateStats(templateTasks, restDays, {
      includeWorkout: settings.includeWorkoutInScore,
      includeWork: settings.includeWorkInScore,
    });
    return {
      from,
      to,
      series: buildDaySeries({
        from,
        to,
        snapshots,
        templateStats,
        trackingStartDate: settings.trackingStartDate,
        today,
      }),
    };
  }, [settings, snapshots, routineDays, templateTasks, from, to, today]);
}

/** Series for one of the range-selector presets. */
export function useRangeSeries(range: RangeKey, today: DateKey): SeriesResult | undefined {
  const settings = useSettings();
  const window = useMemo(
    () =>
      settings
        ? resolveRange(range, today, settings.trackingStartDate)
        : { from: today, to: today },
    [range, today, settings],
  );
  return useDaySeries(window.from, window.to, today);
}

/** Lifetime streak statistics. Always derived, never stored. */
export function useStreakStats(today: DateKey): StreakStats | undefined {
  const settings = useSettings();
  const from = settings?.trackingStartDate ?? today;
  const series = useDaySeries(
    diffDays(from, today) < 0 ? from : today,
    today,
    today,
  );
  return useMemo(() => {
    if (!series || !settings) return undefined;
    return computeStreakStats(series.series, {
      today,
      weekStartsOn: settings.weekStartsOn,
      streakThreshold: settings.streakThreshold,
    });
  }, [series, settings, today]);
}

/** Raw day tasks for a window — used by the category and habit breakdowns. */
export function useDayTasksBetween(from: DateKey, to: DateKey) {
  return useLiveQuery(() => listDayTasksBetween(from, to), [from, to], []);
}

/** Completion history for one template task, for per-habit heatmaps and streaks. */
export function useHabitHistory(templateTaskId: string | undefined, from: DateKey, to: DateKey) {
  return useLiveQuery(
    async () => {
      if (!templateTaskId) return [];
      const rows = await db.dayTasks.where('templateTaskId').equals(templateTaskId).toArray();
      return rows.filter((task) => task.date >= from && task.date <= to);
    },
    [templateTaskId, from, to],
    [],
  );
}

/** The last 365 days window used by the heatmap. */
export function useYearWindow(today: DateKey) {
  return useMemo(() => ({ from: addDays(today, -364), to: today }), [today]);
}
