/**
 * The only module that talks to IndexedDB.
 *
 * Two rules keep the data model honest:
 *
 *  1. Every write is immediate — there is no "save" button anywhere in the app.
 *  2. Any mutation to a day first *materialises* that day (snapshots the weekly
 *     template into history), so editing today can never leak into future weeks and
 *     editing the template can never rewrite the past.
 *
 * Derived activity snapshots are refreshed at the end of every day-level write.
 */
import type {
  ActivitySnapshot,
  Category,
  DateKey,
  DayRecord,
  DaySection,
  DayStatus,
  DayTask,
  RoutineDayConfig,
  RoutineSection,
  RoutineTask,
  Settings,
  TabKind,
  TaskSpec,
  Weekday,
} from '../types';
import { db } from './database';
import { buildSeedData } from './seed';
import { adHocRowId, createId } from '../lib/id';
import { todayKey, weekdayOf } from '../lib/dates';
import { buildDayPlan, sliceTemplateForWeekday } from '../lib/recurrence';
import { scoreDay } from '../lib/scoring';

const SECTION_ORDER_STEP = 100;

export interface DayView {
  date: DateKey;
  /** False while the day is still a live preview of the weekly template. */
  materialized: boolean;
  record: DayRecord;
  sections: DaySection[];
  tasks: DayTask[];
}

/* ------------------------------------------------------------------ bootstrap */

export async function ensureSeeded(): Promise<void> {
  const existing = await db.settings.get('app');
  if (existing) return;
  const seed = buildSeedData();
  await db.transaction(
    'rw',
    [db.settings, db.routineDays, db.routineSections, db.routineTasks, db.categories],
    async () => {
      // Guard against two tabs racing through the first launch.
      if (await db.settings.get('app')) return;
      await db.settings.put(seed.settings);
      await db.routineDays.bulkPut(seed.routineDays);
      await db.routineSections.bulkPut(seed.sections);
      await db.routineTasks.bulkPut(seed.tasks);
      await db.categories.bulkPut(seed.categories);
    },
  );
}

export async function getSettings(): Promise<Settings> {
  const settings = await db.settings.get('app');
  if (settings) return settings;
  const fallback = buildSeedData().settings;
  await db.settings.put(fallback);
  return fallback;
}

export async function updateSettings(patch: Partial<Omit<Settings, 'id'>>): Promise<void> {
  const current = await getSettings();
  await db.settings.put({ ...current, ...patch, id: 'app' });
  if (patch.streakThreshold !== undefined || patch.includeWorkoutInScore !== undefined || patch.includeWorkInScore !== undefined) {
    await rebuildAllActivity();
  }
}

/* ------------------------------------------------------------------- template */

export async function listRoutineDays(): Promise<RoutineDayConfig[]> {
  const rows = await db.routineDays.toArray();
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return ([0, 1, 2, 3, 4, 5, 6] as Weekday[]).map(
    (day) => byDay.get(day) ?? { day, workoutRest: false, updatedAt: Date.now() },
  );
}

export async function getRoutineDay(day: Weekday): Promise<RoutineDayConfig> {
  return (
    (await db.routineDays.get(day)) ?? { day, workoutRest: false, updatedAt: Date.now() }
  );
}

export async function setWorkoutRest(day: Weekday, workoutRest: boolean): Promise<void> {
  const current = await getRoutineDay(day);
  await db.routineDays.put({ ...current, workoutRest, updatedAt: Date.now() });
}

export async function setDayLabel(day: Weekday, label: string): Promise<void> {
  const current = await getRoutineDay(day);
  const trimmed = label.trim();
  await db.routineDays.put({
    ...current,
    label: trimmed.length > 0 ? trimmed : undefined,
    updatedAt: Date.now(),
  });
}

export interface RoutineSlice {
  day: Weekday;
  tab: TabKind;
  config: RoutineDayConfig;
  sections: RoutineSection[];
  tasks: RoutineTask[];
}

export async function getRoutineSlice(day: Weekday, tab: TabKind): Promise<RoutineSlice> {
  const [config, sections, tasks] = await Promise.all([
    getRoutineDay(day),
    db.routineSections.where({ day, tab }).toArray(),
    db.routineTasks.where({ day, tab }).toArray(),
  ]);
  return {
    day,
    tab,
    config,
    sections: sections.sort((a, b) => a.order - b.order),
    tasks: tasks.sort((a, b) => a.order - b.order),
  };
}

export async function addRoutineSection(
  day: Weekday,
  tab: TabKind,
  title: string,
): Promise<RoutineSection> {
  const existing = await db.routineSections.where({ day, tab }).toArray();
  const now = Date.now();
  const section: RoutineSection = {
    id: createId('sec'),
    day,
    tab,
    title: title.trim() || 'New section',
    order: existing.length === 0 ? 0 : Math.max(...existing.map((s) => s.order)) + 1,
    createdAt: now,
    updatedAt: now,
  };
  await db.routineSections.put(section);
  return section;
}

export async function renameRoutineSection(id: string, title: string): Promise<void> {
  await db.routineSections.update(id, { title: title.trim() || 'Untitled', updatedAt: Date.now() });
}

export async function deleteRoutineSection(id: string): Promise<void> {
  await db.transaction('rw', [db.routineSections, db.routineTasks], async () => {
    await db.routineTasks.where('sectionId').equals(id).delete();
    await db.routineSections.delete(id);
  });
}

/** Persists an explicit section order (used by drag-and-drop and the move buttons). */
export async function reorderRoutineSections(orderedIds: string[]): Promise<void> {
  await db.transaction('rw', db.routineSections, async () => {
    await Promise.all(
      orderedIds.map((id, index) =>
        db.routineSections.update(id, { order: index, updatedAt: Date.now() }),
      ),
    );
  });
}

export async function addRoutineTask(
  day: Weekday,
  tab: TabKind,
  sectionId: string,
  spec: TaskSpec,
): Promise<RoutineTask> {
  const siblings = await db.routineTasks.where('sectionId').equals(sectionId).toArray();
  const section = await db.routineSections.get(sectionId);
  const now = Date.now();
  const task: RoutineTask = {
    ...spec,
    title: spec.title.trim() || 'New task',
    id: createId('tsk'),
    day,
    tab,
    sectionId,
    order:
      siblings.length === 0
        ? (section?.order ?? 0) * SECTION_ORDER_STEP
        : Math.max(...siblings.map((t) => t.order)) + 1,
    enabled: true,
    createdAt: now,
    updatedAt: now,
  };
  await db.routineTasks.put(task);
  return task;
}

export async function updateRoutineTask(
  id: string,
  patch: Partial<Omit<RoutineTask, 'id' | 'day' | 'tab'>>,
): Promise<void> {
  await db.routineTasks.update(id, { ...patch, updatedAt: Date.now() });
}

export async function deleteRoutineTask(id: string): Promise<void> {
  await db.routineTasks.delete(id);
}

export async function setRoutineTaskEnabled(id: string, enabled: boolean): Promise<void> {
  await db.routineTasks.update(id, { enabled, updatedAt: Date.now() });
}

export async function duplicateRoutineTask(id: string): Promise<RoutineTask | undefined> {
  const original = await db.routineTasks.get(id);
  if (!original) return undefined;
  const now = Date.now();
  const copy: RoutineTask = {
    ...original,
    id: createId('tsk'),
    title: `${original.title} (copy)`,
    order: original.order + 0.5,
    createdAt: now,
    updatedAt: now,
  };
  await db.routineTasks.put(copy);
  await normaliseTaskOrder(original.sectionId);
  return copy;
}

async function normaliseTaskOrder(sectionId: string): Promise<void> {
  const tasks = (await db.routineTasks.where('sectionId').equals(sectionId).toArray()).sort(
    (a, b) => a.order - b.order,
  );
  await Promise.all(
    tasks.map((task, index) =>
      task.order === index ? undefined : db.routineTasks.update(task.id, { order: index }),
    ),
  );
}

export async function reorderRoutineTasks(orderedIds: string[]): Promise<void> {
  await db.transaction('rw', db.routineTasks, async () => {
    await Promise.all(
      orderedIds.map((id, index) =>
        db.routineTasks.update(id, { order: index, updatedAt: Date.now() }),
      ),
    );
  });
}

export interface CopyRoutineOptions {
  from: Weekday;
  to: Weekday[];
  tabs: TabKind[];
  /** Also copy the recovery-day flag. */
  includeRestFlag?: boolean;
}

/**
 * Replaces the target days' routine with a copy of `from`.
 * Only the listed tabs are touched, so copying a workout never clobbers food.
 */
export async function copyRoutine(options: CopyRoutineOptions): Promise<void> {
  const targets = options.to.filter((day) => day !== options.from);
  if (targets.length === 0) return;

  await db.transaction('rw', [db.routineSections, db.routineTasks, db.routineDays], async () => {
    const source = await getRoutineDay(options.from);
    for (const tab of options.tabs) {
      const sections = (await db.routineSections.where({ day: options.from, tab }).toArray()).sort(
        (a, b) => a.order - b.order,
      );
      const tasks = (await db.routineTasks.where({ day: options.from, tab }).toArray()).sort(
        (a, b) => a.order - b.order,
      );

      for (const day of targets) {
        const oldSections = await db.routineSections.where({ day, tab }).toArray();
        await db.routineTasks.where({ day, tab }).delete();
        await db.routineSections.bulkDelete(oldSections.map((section) => section.id));

        const now = Date.now();
        const idMap = new Map<string, string>();
        const newSections = sections.map((section) => {
          const id = createId('sec');
          idMap.set(section.id, id);
          return { ...section, id, day, createdAt: now, updatedAt: now } satisfies RoutineSection;
        });
        const newTasks = tasks.map((task) => ({
          ...task,
          id: createId('tsk'),
          day,
          sectionId: idMap.get(task.sectionId) ?? task.sectionId,
          createdAt: now,
          updatedAt: now,
        }));
        await db.routineSections.bulkPut(newSections);
        await db.routineTasks.bulkPut(newTasks);

        if (options.includeRestFlag) {
          const target = await getRoutineDay(day);
          await db.routineDays.put({
            ...target,
            workoutRest: source.workoutRest,
            updatedAt: now,
          });
        }
      }
    }
  });
}

/* ------------------------------------------------------------------------ day */

/**
 * Reads a day. Days that have never been touched are returned as a *virtual* view
 * computed from the weekly template, which is what lets the user look ahead without
 * freezing a future day's plan.
 */
export async function getDayView(date: DateKey): Promise<DayView> {
  const record = await db.days.get(date);
  if (record) {
    const [sections, tasks] = await Promise.all([
      db.daySections.where('date').equals(date).toArray(),
      db.dayTasks.where('date').equals(date).toArray(),
    ]);
    return {
      date,
      materialized: true,
      record,
      sections: sections.sort((a, b) => a.order - b.order),
      tasks: tasks.sort((a, b) => a.order - b.order),
    };
  }

  const weekday = weekdayOf(date);
  const [sections, tasks, config] = await Promise.all([
    db.routineSections.where('day').equals(weekday).toArray(),
    db.routineTasks.where('day').equals(weekday).toArray(),
    getRoutineDay(weekday),
  ]);
  const plan = buildDayPlan(date, sliceTemplateForWeekday(sections, tasks, weekday), {
    workoutRest: config.workoutRest,
  });
  return { date, materialized: false, ...plan };
}

/** Writes the template snapshot for `date` if it does not exist yet. */
export async function ensureDay(date: DateKey): Promise<void> {
  if (await db.days.get(date)) return;
  const weekday = weekdayOf(date);
  const [sections, tasks, config] = await Promise.all([
    db.routineSections.where('day').equals(weekday).toArray(),
    db.routineTasks.where('day').equals(weekday).toArray(),
    getRoutineDay(weekday),
  ]);
  const plan = buildDayPlan(date, sliceTemplateForWeekday(sections, tasks, weekday), {
    workoutRest: config.workoutRest,
  });

  await db.transaction('rw', [db.days, db.daySections, db.dayTasks], async () => {
    if (await db.days.get(date)) return;
    await db.days.put(plan.record);
    await db.daySections.bulkPut(plan.sections);
    await db.dayTasks.bulkPut(plan.tasks);
  });
  await recomputeActivity(date);
}

/** Runs a day mutation, materialising the day first and refreshing its snapshot after. */
async function withDay<T>(date: DateKey, mutate: () => Promise<T>): Promise<T> {
  await ensureDay(date);
  const result = await mutate();
  await recomputeActivity(date);
  return result;
}

export async function setDayStatus(date: DateKey, status: DayStatus): Promise<void> {
  await withDay(date, async () => {
    await db.days.update(date, { status, updatedAt: Date.now() });
  });
}

export async function setDayWorkoutRest(date: DateKey, workoutRest: boolean): Promise<void> {
  await withDay(date, async () => {
    await db.days.update(date, { workoutRest, updatedAt: Date.now() });
  });
}

export async function setDayNote(date: DateKey, note: string): Promise<void> {
  await withDay(date, async () => {
    const trimmed = note.trim();
    await db.days.update(date, {
      note: trimmed.length > 0 ? trimmed : undefined,
      updatedAt: Date.now(),
    });
  });
}

export async function setTaskDone(date: DateKey, taskId: string, done: boolean): Promise<void> {
  await withDay(date, async () => {
    await db.dayTasks.update(taskId, {
      done,
      doneAt: done ? Date.now() : undefined,
      skipped: done ? false : undefined,
      updatedAt: Date.now(),
    });
  });
}

export async function toggleTask(date: DateKey, taskId: string): Promise<void> {
  await ensureDay(date);
  const task = await db.dayTasks.get(taskId);
  await setTaskDone(date, taskId, !task?.done);
}

export async function setTaskSkipped(date: DateKey, taskId: string, skipped: boolean): Promise<void> {
  await withDay(date, async () => {
    const patch: Partial<DayTask> = { skipped, updatedAt: Date.now() };
    // Skipping a task clears its completion so the two states can never disagree.
    if (skipped) patch.done = false;
    await db.dayTasks.update(taskId, patch);
  });
}

export async function updateDayTask(
  date: DateKey,
  taskId: string,
  patch: Partial<Omit<DayTask, 'id' | 'date'>>,
): Promise<void> {
  await withDay(date, async () => {
    await db.dayTasks.update(taskId, { ...patch, updatedAt: Date.now() });
  });
}

export async function deleteDayTask(date: DateKey, taskId: string): Promise<void> {
  await withDay(date, async () => {
    await db.dayTasks.delete(taskId);
  });
}

/** Adds a one-off task that exists only on this date. */
export async function addDayTask(
  date: DateKey,
  tab: TabKind,
  sectionId: string,
  spec: TaskSpec,
): Promise<DayTask> {
  return withDay(date, async () => {
    const siblings = await db.dayTasks.where('sectionId').equals(sectionId).toArray();
    const now = Date.now();
    const task: DayTask = {
      ...spec,
      title: spec.title.trim() || 'New task',
      id: adHocRowId(date),
      date,
      tab,
      sectionId,
      order: siblings.length === 0 ? 0 : Math.max(...siblings.map((t) => t.order)) + 1,
      done: false,
      adHoc: true,
      createdAt: now,
      updatedAt: now,
    };
    await db.dayTasks.put(task);
    return task;
  });
}

export async function addDaySection(
  date: DateKey,
  tab: TabKind,
  title: string,
): Promise<DaySection> {
  return withDay(date, async () => {
    const existing = await db.daySections.where({ date, tab }).toArray();
    const section: DaySection = {
      id: adHocRowId(date),
      date,
      tab,
      title: title.trim() || 'New section',
      order: existing.length === 0 ? 0 : Math.max(...existing.map((s) => s.order)) + 1,
    };
    await db.daySections.put(section);
    return section;
  });
}

export async function renameDaySection(date: DateKey, id: string, title: string): Promise<void> {
  await withDay(date, async () => {
    await db.daySections.update(id, { title: title.trim() || 'Untitled' });
  });
}

export async function deleteDaySection(date: DateKey, id: string): Promise<void> {
  await withDay(date, async () => {
    await db.dayTasks.where('sectionId').equals(id).delete();
    await db.daySections.delete(id);
  });
}

export async function reorderDayTasks(date: DateKey, orderedIds: string[]): Promise<void> {
  await withDay(date, async () => {
    await Promise.all(
      orderedIds.map((id, index) => db.dayTasks.update(id, { order: index, updatedAt: Date.now() })),
    );
  });
}

export async function reorderDaySections(date: DateKey, orderedIds: string[]): Promise<void> {
  await withDay(date, async () => {
    await Promise.all(orderedIds.map((id, index) => db.daySections.update(id, { order: index })));
  });
}

/**
 * Throws away a day's edits and re-snapshots it from the current weekly template.
 * Completion state is intentionally lost — the UI confirms before calling this.
 */
export async function resetDayFromTemplate(date: DateKey): Promise<void> {
  await db.transaction('rw', [db.days, db.daySections, db.dayTasks], async () => {
    await db.dayTasks.where('date').equals(date).delete();
    await db.daySections.where('date').equals(date).delete();
    await db.days.delete(date);
  });
  await ensureDay(date);
}

/** Copies today's plan into the weekly template for the same weekday. */
export async function promoteDayToTemplate(date: DateKey, tab: TabKind): Promise<void> {
  const view = await getDayView(date);
  const weekday = weekdayOf(date);
  await db.transaction('rw', [db.routineSections, db.routineTasks], async () => {
    const oldSections = await db.routineSections.where({ day: weekday, tab }).toArray();
    await db.routineTasks.where({ day: weekday, tab }).delete();
    await db.routineSections.bulkDelete(oldSections.map((section) => section.id));

    const now = Date.now();
    const idMap = new Map<string, string>();
    const sections = view.sections
      .filter((section) => section.tab === tab)
      .map((section, index) => {
        const id = createId('sec');
        idMap.set(section.id, id);
        return {
          id,
          day: weekday,
          tab,
          title: section.title,
          order: index,
          createdAt: now,
          updatedAt: now,
        } satisfies RoutineSection;
      });
    const tasks = view.tasks
      .filter((task) => task.tab === tab)
      .map((task, index) => ({
        id: createId('tsk'),
        day: weekday,
        tab,
        sectionId: idMap.get(task.sectionId) ?? task.sectionId,
        order: index,
        enabled: true,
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
        createdAt: now,
        updatedAt: now,
      }));
    await db.routineSections.bulkPut(sections);
    await db.routineTasks.bulkPut(tasks);
  });
}

/* -------------------------------------------------------------------- activity */

export async function recomputeActivity(date: DateKey): Promise<void> {
  const [record, settings] = await Promise.all([db.days.get(date), getSettings()]);
  if (!record) {
    await db.activity.delete(date);
    return;
  }
  const tasks = await db.dayTasks.where('date').equals(date).toArray();
  const snapshot = scoreDay(record, tasks, {
    streakThreshold: settings.streakThreshold,
    includeWorkoutInScore: settings.includeWorkoutInScore,
    includeWorkInScore: settings.includeWorkInScore,
    workoutRest: record.workoutRest,
  });
  await db.activity.put(snapshot);
}

/** Recomputes every snapshot. Used after a settings change, an import or a repair. */
export async function rebuildAllActivity(): Promise<number> {
  const [records, settings, tasks] = await Promise.all([
    db.days.toArray(),
    getSettings(),
    db.dayTasks.toArray(),
  ]);
  const byDate = new Map<DateKey, DayTask[]>();
  for (const task of tasks) {
    const list = byDate.get(task.date);
    if (list) list.push(task);
    else byDate.set(task.date, [task]);
  }
  const snapshots = records.map((record) =>
    scoreDay(record, byDate.get(record.date) ?? [], {
      streakThreshold: settings.streakThreshold,
      includeWorkoutInScore: settings.includeWorkoutInScore,
      includeWorkInScore: settings.includeWorkInScore,
      workoutRest: record.workoutRest,
    }),
  );
  await db.transaction('rw', db.activity, async () => {
    await db.activity.clear();
    await db.activity.bulkPut(snapshots);
  });
  return snapshots.length;
}

export async function listActivity(from: DateKey, to: DateKey): Promise<ActivitySnapshot[]> {
  const rows = await db.activity.where('date').between(from, to, true, true).toArray();
  return rows.sort((a, b) => (a.date < b.date ? -1 : 1));
}

export async function listDayTasksBetween(from: DateKey, to: DateKey): Promise<DayTask[]> {
  return db.dayTasks.where('date').between(from, to, true, true).toArray();
}

export async function listAllRoutineTasks(): Promise<RoutineTask[]> {
  return db.routineTasks.toArray();
}

/* ------------------------------------------------------------------ categories */

export async function listCategories(): Promise<Category[]> {
  const rows = await db.categories.toArray();
  return rows.sort((a, b) => a.order - b.order);
}

export async function addCategory(name: string, color: string): Promise<Category> {
  const existing = await db.categories.toArray();
  const category: Category = {
    id: createId('cat'),
    name: name.trim() || 'New category',
    color,
    kind: 'work',
    order: existing.length === 0 ? 0 : Math.max(...existing.map((c) => c.order)) + 1,
  };
  await db.categories.put(category);
  return category;
}

export async function updateCategory(
  id: string,
  patch: Partial<Omit<Category, 'id'>>,
): Promise<void> {
  await db.categories.update(id, patch);
}

/** Deletes a category and detaches it from any task that referenced it. */
export async function deleteCategory(id: string): Promise<void> {
  await db.transaction('rw', [db.categories, db.routineTasks, db.dayTasks], async () => {
    await db.categories.delete(id);
    const templateTasks = await db.routineTasks.toArray();
    await Promise.all(
      templateTasks
        .filter((task) => task.categoryId === id)
        .map((task) => db.routineTasks.update(task.id, { categoryId: undefined })),
    );
    const dayTasks = await db.dayTasks.toArray();
    await Promise.all(
      dayTasks
        .filter((task) => task.categoryId === id)
        .map((task) => db.dayTasks.update(task.id, { categoryId: undefined })),
    );
  });
}

/* ----------------------------------------------------------------- maintenance */

/** Wipes everything and reseeds. The UI requires a typed confirmation first. */
export async function resetEverything(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.settings,
      db.routineDays,
      db.routineSections,
      db.routineTasks,
      db.days,
      db.daySections,
      db.dayTasks,
      db.categories,
      db.activity,
    ],
    async () => {
      await Promise.all([
        db.settings.clear(),
        db.routineDays.clear(),
        db.routineSections.clear(),
        db.routineTasks.clear(),
        db.days.clear(),
        db.daySections.clear(),
        db.dayTasks.clear(),
        db.categories.clear(),
        db.activity.clear(),
      ]);
    },
  );
  await ensureSeeded();
}

/** Deletes history but keeps the weekly routine. */
export async function clearHistory(): Promise<void> {
  await db.transaction('rw', [db.days, db.daySections, db.dayTasks, db.activity], async () => {
    await Promise.all([
      db.days.clear(),
      db.daySections.clear(),
      db.dayTasks.clear(),
      db.activity.clear(),
    ]);
  });
  await updateSettings({ trackingStartDate: todayKey() });
}

export interface StorageStats {
  days: number;
  dayTasks: number;
  routineTasks: number;
  usageBytes?: number;
  quotaBytes?: number;
  persisted: boolean;
}

export async function getStorageStats(): Promise<StorageStats> {
  const [days, dayTasks, routineTasks] = await Promise.all([
    db.days.count(),
    db.dayTasks.count(),
    db.routineTasks.count(),
  ]);
  let usageBytes: number | undefined;
  let quotaBytes: number | undefined;
  let persisted = false;
  if (typeof navigator !== 'undefined' && navigator.storage) {
    if (navigator.storage.estimate) {
      const estimate = await navigator.storage.estimate();
      usageBytes = estimate.usage;
      quotaBytes = estimate.quota;
    }
    if (navigator.storage.persisted) {
      persisted = await navigator.storage.persisted();
    }
  }
  return { days, dayTasks, routineTasks, usageBytes, quotaBytes, persisted };
}
