import { describe, expect, it } from 'vitest';
import {
  buildDayPlan,
  buildTemplateStats,
  sliceTemplateForWeekday,
  templateStatsForDate,
} from '../lib/recurrence';
import { makeRoutineSection, makeRoutineTask } from './factories';
import type { Weekday } from '../types';
import { dayRowId } from '../lib/id';

const WEDNESDAY = '2026-11-25';

function template() {
  const warmup = makeRoutineSection({ id: 'sec_warmup', day: 3, tab: 'workout', title: 'Warm-up', order: 0 });
  const main = makeRoutineSection({ id: 'sec_main', day: 3, tab: 'workout', title: 'Main', order: 1 });
  const empty = makeRoutineSection({ id: 'sec_empty', day: 3, tab: 'workout', title: 'Empty', order: 2 });
  const otherDay = makeRoutineSection({ id: 'sec_other', day: 1, tab: 'workout', title: 'Monday', order: 0 });

  return {
    sections: [main, warmup, empty, otherDay],
    tasks: [
      makeRoutineTask({ id: 'tsk_b', day: 3, tab: 'workout', sectionId: 'sec_main', title: 'Push-ups', order: 1 }),
      makeRoutineTask({ id: 'tsk_a', day: 3, tab: 'workout', sectionId: 'sec_warmup', title: 'Jump rope', order: 0 }),
      makeRoutineTask({
        id: 'tsk_off',
        day: 3,
        tab: 'workout',
        sectionId: 'sec_main',
        title: 'Disabled',
        order: 2,
        enabled: false,
      }),
      makeRoutineTask({ id: 'tsk_monday', day: 1, tab: 'workout', sectionId: 'sec_other', order: 0 }),
    ],
  };
}

describe('sliceTemplateForWeekday', () => {
  it('keeps only the requested weekday', () => {
    const { sections, tasks } = template();
    const slice = sliceTemplateForWeekday(sections, tasks, 3);
    expect(slice.sections.map((section) => section.id)).toEqual([
      'sec_main',
      'sec_warmup',
      'sec_empty',
    ]);
    expect(slice.tasks.map((task) => task.id)).toEqual(['tsk_b', 'tsk_a', 'tsk_off']);
  });
});

describe('buildDayPlan', () => {
  it('materialises enabled tasks in template order with deterministic ids', () => {
    const { sections, tasks } = template();
    const plan = buildDayPlan(
      WEDNESDAY,
      sliceTemplateForWeekday(sections, tasks, 3),
      { workoutRest: false },
      1000,
    );

    expect(plan.tasks.map((task) => task.title)).toEqual(['Jump rope', 'Push-ups']);
    expect(plan.tasks[0]?.id).toBe(dayRowId(WEDNESDAY, 'tsk_a'));
    expect(plan.tasks[0]?.sectionId).toBe(dayRowId(WEDNESDAY, 'sec_warmup'));
    expect(plan.tasks[0]?.templateTaskId).toBe('tsk_a');
    expect(plan.tasks.every((task) => task.done === false)).toBe(true);
    expect(plan.tasks.every((task) => task.adHoc === false)).toBe(true);
  });

  it('drops sections that would end up empty', () => {
    const { sections, tasks } = template();
    const plan = buildDayPlan(WEDNESDAY, sliceTemplateForWeekday(sections, tasks, 3), {
      workoutRest: false,
    });

    expect(plan.sections.map((section) => section.title)).toEqual(['Warm-up', 'Main']);
  });

  it('snapshots the recovery-day flag onto the day record', () => {
    const { sections, tasks } = template();
    const slice = sliceTemplateForWeekday(sections, tasks, 3);
    expect(buildDayPlan(WEDNESDAY, slice, { workoutRest: true }).record.workoutRest).toBe(true);
    expect(buildDayPlan(WEDNESDAY, slice, { workoutRest: false }).record.workoutRest).toBe(false);
  });

  it('is deterministic, so the same day always produces the same ids', () => {
    const { sections, tasks } = template();
    const slice = sliceTemplateForWeekday(sections, tasks, 3);
    const first = buildDayPlan(WEDNESDAY, slice, { workoutRest: false }, 1);
    const second = buildDayPlan(WEDNESDAY, slice, { workoutRest: false }, 2);
    expect(first.tasks.map((task) => task.id)).toEqual(second.tasks.map((task) => task.id));
  });

  it('produces an empty plan for a weekday with no template', () => {
    const { sections, tasks } = template();
    const plan = buildDayPlan(WEDNESDAY, sliceTemplateForWeekday(sections, tasks, 5), {
      workoutRest: false,
    });
    expect(plan.sections).toEqual([]);
    expect(plan.tasks).toEqual([]);
  });
});

describe('buildTemplateStats', () => {
  const tasks = [
    makeRoutineTask({ day: 1, tab: 'workout' }),
    makeRoutineTask({ day: 1, tab: 'workout' }),
    makeRoutineTask({ day: 1, tab: 'work' }),
    makeRoutineTask({ day: 1, tab: 'work', optional: true }),
    makeRoutineTask({ day: 1, tab: 'food' }),
    makeRoutineTask({ day: 1, tab: 'work', enabled: false }),
    makeRoutineTask({ day: 0, tab: 'workout' }),
  ];

  it('counts required tasks per weekday, skipping optional and disabled ones', () => {
    const stats = buildTemplateStats(tasks, new Set<Weekday>(), {
      includeWorkout: true,
      includeWork: true,
    });

    expect(stats[1].workoutTotal).toBe(2);
    expect(stats[1].workTotal).toBe(1);
    expect(stats[1].foodTotal).toBe(1);
    expect(stats[1].scoredTotal).toBe(3);
  });

  it('removes workout tasks from a recovery weekday', () => {
    const stats = buildTemplateStats(tasks, new Set<Weekday>([1]), {
      includeWorkout: true,
      includeWork: true,
    });

    expect(stats[1].workoutRest).toBe(true);
    expect(stats[1].workoutTotal).toBe(0);
    expect(stats[1].scoredTotal).toBe(1);
  });

  it('honours the per-tab scoring switches', () => {
    const stats = buildTemplateStats(tasks, new Set<Weekday>(), {
      includeWorkout: false,
      includeWork: true,
    });
    expect(stats[1].scoredTotal).toBe(1);
    expect(stats[1].workoutTotal).toBe(2);
  });

  it('looks up stats by calendar date', () => {
    const stats = buildTemplateStats(tasks, new Set<Weekday>(), {
      includeWorkout: true,
      includeWork: true,
    });
    // 2026-11-23 is a Monday.
    expect(templateStatsForDate(stats, '2026-11-23').scoredTotal).toBe(3);
    expect(templateStatsForDate(stats, '2026-11-24').scoredTotal).toBe(0);
  });
});
