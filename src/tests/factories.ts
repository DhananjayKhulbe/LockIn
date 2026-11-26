import type { DateKey, DayTask, RoutineSection, RoutineTask, TabKind, Weekday } from '../types';
import { weekdayOf } from '../lib/dates';

let counter = 0;

export function makeDayTask(overrides: Partial<DayTask> = {}): DayTask {
  counter += 1;
  const date = overrides.date ?? '2026-11-25';
  return {
    id: overrides.id ?? `task_${counter}`,
    date,
    tab: 'work',
    sectionId: 'section_1',
    order: counter,
    title: `Task ${counter}`,
    optional: false,
    priority: 'medium',
    done: false,
    adHoc: false,
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

export function makeRoutineSection(overrides: Partial<RoutineSection> = {}): RoutineSection {
  counter += 1;
  return {
    id: overrides.id ?? `section_${counter}`,
    day: 1,
    tab: 'work',
    title: `Section ${counter}`,
    order: counter,
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

export function makeRoutineTask(overrides: Partial<RoutineTask> = {}): RoutineTask {
  counter += 1;
  return {
    id: overrides.id ?? `routine_${counter}`,
    day: 1,
    tab: 'work',
    sectionId: 'section_1',
    order: counter,
    enabled: true,
    title: `Routine task ${counter}`,
    optional: false,
    priority: 'medium',
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

/** Builds `count` required tasks for a date, marking the first `done` of them complete. */
export function tasksFor(
  date: DateKey,
  tab: TabKind,
  count: number,
  done: number,
): DayTask[] {
  return Array.from({ length: count }, (_, index) =>
    makeDayTask({ date, tab, done: index < done }),
  );
}

export function weekdayFor(date: DateKey): Weekday {
  return weekdayOf(date);
}
