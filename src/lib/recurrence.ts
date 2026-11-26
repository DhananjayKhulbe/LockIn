/**
 * Turns the recurring weekly template into a concrete plan for one calendar date.
 *
 * This is a pure function so recurrence is trivially testable: given the template
 * rows for a weekday, it produces the day's sections and tasks. The repository calls
 * it both to preview a day (no writes) and to materialise one (writes the result).
 */
import type {
  DateKey,
  DayRecord,
  DaySection,
  DayTask,
  RoutineSection,
  RoutineTask,
  Weekday,
} from '../types';
import { dayRowId } from './id';
import { weekdayOf } from './dates';

export interface DayPlan {
  record: DayRecord;
  sections: DaySection[];
  tasks: DayTask[];
}

export interface TemplateSlice {
  sections: RoutineSection[];
  tasks: RoutineTask[];
}

/** Narrows a full template to the rows that belong to one weekday. */
export function sliceTemplateForWeekday(
  sections: RoutineSection[],
  tasks: RoutineTask[],
  weekday: Weekday,
): TemplateSlice {
  return {
    sections: sections.filter((section) => section.day === weekday),
    tasks: tasks.filter((task) => task.day === weekday),
  };
}

/**
 * Builds the plan for `date` from the weekly template.
 *
 * Disabled template tasks are skipped, and sections that end up empty are dropped so
 * the dashboard never shows a hollow "Afternoon snack" header with nothing under it.
 */
export function buildDayPlan(
  date: DateKey,
  template: TemplateSlice,
  options: { workoutRest: boolean },
  now: number = Date.now(),
): DayPlan {
  const activeTasks = template.tasks.filter((task) => task.enabled);
  const usedSectionIds = new Set(activeTasks.map((task) => task.sectionId));

  const sections: DaySection[] = template.sections
    .filter((section) => usedSectionIds.has(section.id))
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((section) => ({
      id: dayRowId(date, section.id),
      date,
      tab: section.tab,
      title: section.title,
      order: section.order,
      templateSectionId: section.id,
    }));

  const tasks: DayTask[] = activeTasks
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((task) => ({
      id: dayRowId(date, task.id),
      date,
      tab: task.tab,
      sectionId: dayRowId(date, task.sectionId),
      order: task.order,
      templateTaskId: task.id,
      title: task.title,
      notes: task.notes,
      scheduledTime: task.scheduledTime,
      optional: task.optional,
      sets: task.sets,
      reps: task.reps,
      durationMinutes: task.durationMinutes,
      targetCount: task.targetCount,
      categoryId: task.categoryId,
      priority: task.priority,
      done: false,
      adHoc: false,
      createdAt: now,
      updatedAt: now,
    }));

  return {
    record: {
      date,
      status: 'normal',
      workoutRest: options.workoutRest,
      materializedAt: now,
      createdAt: now,
      updatedAt: now,
    },
    sections,
    tasks,
  };
}

/**
 * Counts, per weekday, what the template schedules. The streak engine uses this to
 * reconstruct days the user never opened: those days still had a plan, so they count
 * as missed rather than silently disappearing.
 */
export interface TemplateWeekdayStats {
  scoredTotal: number;
  workoutTotal: number;
  workTotal: number;
  foodTotal: number;
  workoutRest: boolean;
}

export function buildTemplateStats(
  tasks: RoutineTask[],
  restDays: ReadonlySet<Weekday>,
  options: { includeWorkout: boolean; includeWork: boolean },
): Record<Weekday, TemplateWeekdayStats> {
  const stats = {} as Record<Weekday, TemplateWeekdayStats>;
  for (const day of [0, 1, 2, 3, 4, 5, 6] as Weekday[]) {
    stats[day] = {
      scoredTotal: 0,
      workoutTotal: 0,
      workTotal: 0,
      foodTotal: 0,
      workoutRest: restDays.has(day),
    };
  }

  for (const task of tasks) {
    if (!task.enabled) continue;
    const bucket = stats[task.day];
    if (task.tab === 'food') {
      bucket.foodTotal += 1;
      continue;
    }
    if (task.optional) continue;
    if (task.tab === 'workout') {
      if (bucket.workoutRest) continue;
      bucket.workoutTotal += 1;
      if (options.includeWorkout) bucket.scoredTotal += 1;
    } else {
      bucket.workTotal += 1;
      if (options.includeWork) bucket.scoredTotal += 1;
    }
  }

  return stats;
}

/** Weekday stats for a single date key. */
export function templateStatsForDate(
  stats: Record<Weekday, TemplateWeekdayStats>,
  date: DateKey,
): TemplateWeekdayStats {
  return stats[weekdayOf(date)];
}

