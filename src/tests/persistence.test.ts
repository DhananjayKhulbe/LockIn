import { beforeEach, describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION, LockInDatabase, db } from '../db/database';
import {
  addDayTask,
  addRoutineTask,
  copyRoutine,
  deleteRoutineTask,
  ensureDay,
  ensureSeeded,
  getDayView,
  getRoutineSlice,
  listActivity,
  promoteDayToTemplate,
  rebuildAllActivity,
  resetDayFromTemplate,
  setDayStatus,
  setTaskDone,
  setWorkoutRest,
  updateSettings,
} from '../db/repository';
import { exportBackup, importBackup, needsBackupReminder, parseBackup } from '../db/backup';
import { todayKey, weekdayOf } from '../lib/dates';
import type { Settings } from '../types';

const DATE = '2026-11-25';
const WEEKDAY = weekdayOf(DATE);

beforeEach(async () => {
  await db.delete();
  await db.open();
  await ensureSeeded();
});

describe('seeding', () => {
  it('creates the starter routine exactly once', async () => {
    const firstCount = await db.routineTasks.count();
    expect(firstCount).toBeGreaterThan(0);

    await ensureSeeded();
    expect(await db.routineTasks.count()).toBe(firstCount);
  });

  it('seeds all seven weekdays with their own configuration', async () => {
    const days = await db.routineDays.toArray();
    expect(days).toHaveLength(7);
    for (const weekday of [0, 1, 2, 3, 4, 5, 6]) {
      expect(await db.routineTasks.where('day').equals(weekday).count()).toBeGreaterThan(0);
    }
  });

  it('starts tracking from today so earlier days are never counted as missed', async () => {
    const settings = await db.settings.get('app');
    expect(settings?.trackingStartDate).toBe(todayKey());
    expect(settings?.streakThreshold).toBe(0.7);
  });
});

describe('day materialisation', () => {
  it('previews an untouched day from the template without writing anything', async () => {
    const view = await getDayView(DATE);
    expect(view.materialized).toBe(false);
    expect(view.tasks.length).toBeGreaterThan(0);
    expect(await db.days.count()).toBe(0);
  });

  it('writes the snapshot on first edit and keeps the task id stable', async () => {
    const preview = await getDayView(DATE);
    const target = preview.tasks.find((task) => task.tab === 'work');
    expect(target).toBeDefined();

    // The preview id must still address the row once the day is materialised.
    await setTaskDone(DATE, target!.id, true);

    const view = await getDayView(DATE);
    expect(view.materialized).toBe(true);
    expect(view.tasks.find((task) => task.id === target!.id)?.done).toBe(true);
  });

  it('is idempotent', async () => {
    await ensureDay(DATE);
    const count = await db.dayTasks.where('date').equals(DATE).count();
    await ensureDay(DATE);
    expect(await db.dayTasks.where('date').equals(DATE).count()).toBe(count);
  });

  it('refreshes the derived activity snapshot on every write', async () => {
    await ensureDay(DATE);
    const before = (await listActivity(DATE, DATE))[0];
    expect(before?.scoredDone).toBe(0);

    const view = await getDayView(DATE);
    const workTask = view.tasks.find((task) => task.tab === 'work' && !task.optional);
    await setTaskDone(DATE, workTask!.id, true);

    const after = (await listActivity(DATE, DATE))[0];
    expect(after?.scoredDone).toBe(1);
    expect(after?.scoredTotal).toBe(before?.scoredTotal);
  });

  it('excuses a day that is marked as rest', async () => {
    await setDayStatus(DATE, 'rest');
    const snapshot = (await listActivity(DATE, DATE))[0];
    expect(snapshot?.excused).toBe(true);
    expect(snapshot?.success).toBe(true);
  });
});

describe('template and history isolation', () => {
  it('does not change a materialised day when the template changes', async () => {
    await ensureDay(DATE);
    const before = await db.dayTasks.where('date').equals(DATE).count();

    const slice = await getRoutineSlice(WEEKDAY, 'work');
    await addRoutineTask(WEEKDAY, 'work', slice.sections[0]!.id, {
      title: 'Brand new habit',
      optional: false,
      priority: 'medium',
    });

    expect(await db.dayTasks.where('date').equals(DATE).count()).toBe(before);
    const view = await getDayView(DATE);
    expect(view.tasks.some((task) => task.title === 'Brand new habit')).toBe(false);
  });

  it('does change a day that has not been materialised yet', async () => {
    const slice = await getRoutineSlice(WEEKDAY, 'work');
    await addRoutineTask(WEEKDAY, 'work', slice.sections[0]!.id, {
      title: 'Brand new habit',
      optional: false,
      priority: 'medium',
    });

    const view = await getDayView(DATE);
    expect(view.tasks.some((task) => task.title === 'Brand new habit')).toBe(true);
  });

  it('keeps an ad-hoc task on its day only', async () => {
    const view = await getDayView(DATE);
    const sectionId = view.sections.find((section) => section.tab === 'work')!.id;
    await addDayTask(DATE, 'work', sectionId, {
      title: 'One-off errand',
      optional: false,
      priority: 'low',
    });

    const today = await getDayView(DATE);
    expect(today.tasks.some((task) => task.title === 'One-off errand')).toBe(true);
    expect(
      (await db.routineTasks.toArray()).some((task) => task.title === 'One-off errand'),
    ).toBe(false);
  });

  it('keeps history after a template task is deleted', async () => {
    await ensureDay(DATE);
    const view = await getDayView(DATE);
    const task = view.tasks.find((item) => item.tab === 'work')!;
    await setTaskDone(DATE, task.id, true);
    await deleteRoutineTask(task.templateTaskId!);

    const after = await getDayView(DATE);
    expect(after.tasks.find((item) => item.id === task.id)?.done).toBe(true);
  });

  it('promotes a day back into the weekly template on request', async () => {
    const view = await getDayView(DATE);
    const sectionId = view.sections.find((section) => section.tab === 'work')!.id;
    await addDayTask(DATE, 'work', sectionId, {
      title: 'Promoted task',
      optional: false,
      priority: 'high',
    });
    await promoteDayToTemplate(DATE, 'work');

    const slice = await getRoutineSlice(WEEKDAY, 'work');
    expect(slice.tasks.some((task) => task.title === 'Promoted task')).toBe(true);
    // Other tabs are untouched by a work-only promotion.
    expect((await getRoutineSlice(WEEKDAY, 'food')).tasks.length).toBeGreaterThan(0);
  });

  it('resets a day from the template, discarding its edits', async () => {
    await ensureDay(DATE);
    const view = await getDayView(DATE);
    await setTaskDone(DATE, view.tasks[0]!.id, true);
    await resetDayFromTemplate(DATE);

    const after = await getDayView(DATE);
    expect(after.materialized).toBe(true);
    expect(after.tasks.every((task) => !task.done)).toBe(true);
  });
});

describe('copyRoutine', () => {
  it('replaces the target days and leaves other tabs alone', async () => {
    const source = await getRoutineSlice(1, 'workout');
    await copyRoutine({ from: 1, to: [2], tabs: ['workout'], includeRestFlag: true });

    const target = await getRoutineSlice(2, 'workout');
    expect(target.tasks.map((task) => task.title)).toEqual(
      source.tasks.map((task) => task.title),
    );
    // Fresh ids, so editing Tuesday later cannot change Monday.
    expect(target.tasks.every((task) => !source.tasks.some((item) => item.id === task.id))).toBe(
      true,
    );
    expect((await getRoutineSlice(2, 'food')).tasks.length).toBeGreaterThan(0);
  });

  it('copies the recovery-day flag when asked', async () => {
    await setWorkoutRest(1, true);
    await copyRoutine({ from: 1, to: [2, 3], tabs: ['workout'], includeRestFlag: true });
    expect((await db.routineDays.get(2))?.workoutRest).toBe(true);
    expect((await db.routineDays.get(3))?.workoutRest).toBe(true);
  });

  it('never copies a day onto itself', async () => {
    const before = await getRoutineSlice(1, 'workout');
    await copyRoutine({ from: 1, to: [1], tabs: ['workout'] });
    const after = await getRoutineSlice(1, 'workout');
    expect(after.tasks.map((task) => task.id)).toEqual(before.tasks.map((task) => task.id));
  });
});

describe('durability', () => {
  it('survives closing and reopening the database', async () => {
    await ensureDay(DATE);
    const view = await getDayView(DATE);
    await setTaskDone(DATE, view.tasks[0]!.id, true);
    db.close();

    // A second connection stands in for a browser restart or a relaunched PWA.
    const reopened = new LockInDatabase();
    await reopened.open();
    expect(reopened.verno).toBe(CURRENT_SCHEMA_VERSION);
    const stored = await reopened.dayTasks.get(view.tasks[0]!.id);
    expect(stored?.done).toBe(true);
    expect(await reopened.routineTasks.count()).toBeGreaterThan(0);
    reopened.close();

    await db.open();
    expect((await db.dayTasks.get(view.tasks[0]!.id))?.done).toBe(true);
  });

  it('recomputes every snapshot when settings change the scoring rules', async () => {
    await ensureDay(DATE);
    const view = await getDayView(DATE);
    const workoutTasks = view.tasks.filter((task) => task.tab === 'workout' && !task.optional);
    for (const task of workoutTasks) await setTaskDone(DATE, task.id, true);

    const withWorkout = (await listActivity(DATE, DATE))[0]!;
    await updateSettings({ includeWorkoutInScore: false });
    const withoutWorkout = (await listActivity(DATE, DATE))[0]!;

    expect(withoutWorkout.scoredTotal).toBe(withWorkout.scoredTotal - workoutTasks.length);
  });

  it('rebuilds snapshots from the stored task rows', async () => {
    await ensureDay(DATE);
    await db.activity.clear();
    const count = await rebuildAllActivity();
    expect(count).toBe(1);
    expect((await listActivity(DATE, DATE))[0]?.date).toBe(DATE);
  });
});

describe('backup', () => {
  it('round-trips a full export through import', async () => {
    await ensureDay(DATE);
    const view = await getDayView(DATE);
    await setTaskDone(DATE, view.tasks[0]!.id, true);
    await setDayStatus(DATE, 'sick');

    const exported = await exportBackup();
    const report = parseBackup(JSON.stringify(exported));
    expect(report.ok).toBe(true);
    expect(report.errors).toEqual([]);
    expect(report.counts.dayTasks).toBe(view.tasks.length);

    await db.delete();
    await db.open();
    await importBackup(report.backup!, 'replace');

    const restored = await getDayView(DATE);
    expect(restored.materialized).toBe(true);
    expect(restored.record.status).toBe('sick');
    expect(restored.tasks.find((task) => task.id === view.tasks[0]!.id)?.done).toBe(true);
    expect((await listActivity(DATE, DATE))[0]?.excused).toBe(true);
  });

  it('merges a backup without deleting local-only days', async () => {
    await ensureDay(DATE);
    const exported = await exportBackup();

    const otherDay = '2026-11-26';
    await ensureDay(otherDay);

    await importBackup(parseBackup(JSON.stringify(exported)).backup!, 'merge');
    expect(await db.days.get(otherDay)).toBeDefined();
    expect(await db.days.get(DATE)).toBeDefined();
  });

  it('rejects files that are not LockIn backups', () => {
    expect(parseBackup('not json').ok).toBe(false);
    expect(parseBackup('{}').ok).toBe(false);
    expect(parseBackup(JSON.stringify({ app: 'other', data: {} })).ok).toBe(false);
    expect(
      parseBackup(JSON.stringify({ app: 'lockin', formatVersion: 99, data: {} })).errors.join(' '),
    ).toContain('newer version');
  });

  it('skips malformed rows instead of importing them', async () => {
    const exported = await exportBackup();
    const tampered = {
      ...exported,
      data: {
        ...exported.data,
        routineTasks: [
          ...exported.data.routineTasks,
          { id: 'broken', day: 99, tab: 'nonsense' },
          { title: 'no id at all' },
        ],
        days: [...exported.data.days, { date: '2026-02-30' }],
      },
    };

    const report = parseBackup(JSON.stringify(tampered));
    expect(report.ok).toBe(true);
    expect(report.skipped.routineTasks).toBe(2);
    expect(report.skipped.days).toBe(1);
    expect(report.counts.routineTasks).toBe(exported.data.routineTasks.length);
    expect(report.warnings.some((warning) => warning.includes('invalid'))).toBe(true);
  });

  it('drops day rows that reference a day it does not have', async () => {
    await ensureDay(DATE);
    const exported = await exportBackup();
    const orphaned = {
      ...exported,
      data: { ...exported.data, days: [] },
    };
    const report = parseBackup(JSON.stringify(orphaned));
    expect(report.counts.dayTasks).toBe(0);
    expect(report.counts.daySections).toBe(0);
  });
});

describe('backup reminders', () => {
  const base: Settings = {
    id: 'app',
    streakThreshold: 0.7,
    includeWorkoutInScore: true,
    includeWorkInScore: true,
    trackingStartDate: DATE,
    backupReminderDays: 14,
    weekStartsOn: 0,
  };
  const now = Date.UTC(2026, 10, 25);
  const day = 86_400_000;

  it('leaves a fresh install alone', () => {
    expect(needsBackupReminder(base, now)).toBe(false);
  });

  it('asks for a first backup once the app has been used for an interval', () => {
    expect(needsBackupReminder(base, now + 20 * day)).toBe(true);
  });

  it('stays quiet right after an export', () => {
    expect(needsBackupReminder({ ...base, lastBackupAt: now - day }, now)).toBe(false);
  });

  it('asks again once the interval has passed', () => {
    expect(needsBackupReminder({ ...base, lastBackupAt: now - 20 * day }, now)).toBe(true);
  });

  it('respects a dismissal for a full interval', () => {
    expect(
      needsBackupReminder({ ...base, backupReminderDismissedAt: now - 2 * day }, now),
    ).toBe(false);
    expect(
      needsBackupReminder(
        { ...base, lastBackupAt: now - 30 * day, backupReminderDismissedAt: now - 20 * day },
        now,
      ),
    ).toBe(true);
  });

  it('can be switched off entirely', () => {
    expect(needsBackupReminder({ ...base, backupReminderDays: 0 }, now)).toBe(false);
  });
});
