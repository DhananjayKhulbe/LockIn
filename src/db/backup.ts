/**
 * JSON export / import.
 *
 * The backup file is the user's escape hatch: browser-local storage is private and
 * fast, but it does not sync between devices and disappears if site data is cleared.
 * Import is defensive — every row is validated and bad rows are reported rather than
 * silently written, because a corrupt import is worse than a failed one.
 */
import type {
  BackupFile,
  Category,
  DayRecord,
  DaySection,
  DayTask,
  Priority,
  RoutineDayConfig,
  RoutineSection,
  RoutineTask,
  Settings,
  TabKind,
  Weekday,
} from '../types';
import { db } from './database';
import { fromDateKey, isValidDateKey, todayKey } from '../lib/dates';
import { buildSeedData } from './seed';
import { rebuildAllActivity } from './repository';

export const BACKUP_FORMAT_VERSION = 1;

const TABS: TabKind[] = ['food', 'workout', 'work'];
const PRIORITIES: Priority[] = ['low', 'medium', 'high'];

export async function exportBackup(): Promise<BackupFile> {
  const [settings, routineDays, routineSections, routineTasks, days, daySections, dayTasks, categories] =
    await Promise.all([
      db.settings.toArray(),
      db.routineDays.toArray(),
      db.routineSections.toArray(),
      db.routineTasks.toArray(),
      db.days.toArray(),
      db.daySections.toArray(),
      db.dayTasks.toArray(),
      db.categories.toArray(),
    ]);

  const data = {
    settings,
    routineDays,
    routineSections,
    routineTasks,
    days,
    daySections,
    dayTasks,
    categories,
  };

  return {
    app: 'lockin',
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    counts: Object.fromEntries(Object.entries(data).map(([key, rows]) => [key, rows.length])),
    data,
  };
}

export function backupFileName(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `lockin-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

/** Triggers a browser download of the current database. */
export async function downloadBackup(): Promise<void> {
  const backup = await exportBackup();
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = backupFileName();
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  const current = await db.settings.get('app');
  if (current) await db.settings.put({ ...current, lastBackupAt: Date.now() });
}

/* ------------------------------------------------------------------ validation */

type Row = Record<string, unknown>;

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(row: Row, key: string): string | undefined {
  const value = row[key];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function optionalStr(row: Row, key: string): string | undefined {
  const value = row[key];
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}

function num(row: Row, key: string): number | undefined {
  const value = row[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function bool(row: Row, key: string, fallback = false): boolean {
  const value = row[key];
  return typeof value === 'boolean' ? value : fallback;
}

function weekday(row: Row, key: string): Weekday | undefined {
  const value = num(row, key);
  return value !== undefined && Number.isInteger(value) && value >= 0 && value <= 6
    ? (value as Weekday)
    : undefined;
}

function tab(row: Row, key: string): TabKind | undefined {
  const value = row[key];
  return typeof value === 'string' && TABS.includes(value as TabKind) ? (value as TabKind) : undefined;
}

function priority(row: Row): Priority {
  const value = row.priority;
  return typeof value === 'string' && PRIORITIES.includes(value as Priority)
    ? (value as Priority)
    : 'medium';
}

function dateKey(row: Row, key: string): string | undefined {
  const value = row[key];
  return isValidDateKey(value) ? value : undefined;
}

function taskSpecFields(row: Row) {
  return {
    notes: optionalStr(row, 'notes'),
    scheduledTime: optionalStr(row, 'scheduledTime'),
    optional: bool(row, 'optional'),
    sets: num(row, 'sets'),
    reps: num(row, 'reps'),
    durationMinutes: num(row, 'durationMinutes'),
    targetCount: num(row, 'targetCount'),
    categoryId: optionalStr(row, 'categoryId'),
    priority: priority(row),
  };
}

export interface ValidatedBackup {
  settings: Settings;
  routineDays: RoutineDayConfig[];
  routineSections: RoutineSection[];
  routineTasks: RoutineTask[];
  days: DayRecord[];
  daySections: DaySection[];
  dayTasks: DayTask[];
  categories: Category[];
}

export interface ValidationReport {
  ok: boolean;
  errors: string[];
  warnings: string[];
  counts: Record<string, number>;
  skipped: Record<string, number>;
  exportedAt?: string;
  backup?: ValidatedBackup;
}

/**
 * Parses and validates a backup file. Returns a report instead of throwing so the UI
 * can show exactly what will be imported before anything is written.
 */
export function parseBackup(text: string): ValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const skipped: Record<string, number> = {};

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['The file is not valid JSON.'], warnings, counts: {}, skipped };
  }

  if (!isRow(parsed)) {
    return { ok: false, errors: ['The file does not contain a backup object.'], warnings, counts: {}, skipped };
  }
  if (parsed.app !== 'lockin') {
    errors.push('This file was not exported from LockIn.');
  }
  const formatVersion = num(parsed, 'formatVersion') ?? 0;
  if (formatVersion > BACKUP_FORMAT_VERSION) {
    errors.push(
      `The backup was created by a newer version of LockIn (format ${formatVersion}). Update the app first.`,
    );
  }
  const data = parsed.data;
  if (!isRow(data)) {
    errors.push('The backup has no data section.');
  }
  if (errors.length > 0) {
    return { ok: false, errors, warnings, counts: {}, skipped };
  }

  const source = data as Row;
  const rowsOf = (key: string): Row[] => {
    const value = source[key];
    if (value === undefined) {
      warnings.push(`No "${key}" in the backup — it will be left empty.`);
      return [];
    }
    if (!Array.isArray(value)) {
      warnings.push(`"${key}" is not a list and was ignored.`);
      return [];
    }
    return value.filter(isRow);
  };

  const countSkip = (key: string) => {
    skipped[key] = (skipped[key] ?? 0) + 1;
  };

  const defaults = buildSeedData().settings;
  const settingsRow = rowsOf('settings')[0];
  const settings: Settings = {
    id: 'app',
    streakThreshold: clamp(num(settingsRow ?? {}, 'streakThreshold') ?? defaults.streakThreshold, 0.1, 1),
    includeWorkoutInScore: bool(settingsRow ?? {}, 'includeWorkoutInScore', true),
    includeWorkInScore: bool(settingsRow ?? {}, 'includeWorkInScore', true),
    trackingStartDate: dateKey(settingsRow ?? {}, 'trackingStartDate') ?? todayKey(),
    backupReminderDays: num(settingsRow ?? {}, 'backupReminderDays') ?? defaults.backupReminderDays,
    lastBackupAt: num(settingsRow ?? {}, 'lastBackupAt'),
    backupReminderDismissedAt: num(settingsRow ?? {}, 'backupReminderDismissedAt'),
    weekStartsOn: num(settingsRow ?? {}, 'weekStartsOn') === 1 ? 1 : 0,
  };

  const routineDays: RoutineDayConfig[] = [];
  for (const row of rowsOf('routineDays')) {
    const day = weekday(row, 'day');
    if (day === undefined) {
      countSkip('routineDays');
      continue;
    }
    routineDays.push({
      day,
      workoutRest: bool(row, 'workoutRest'),
      label: optionalStr(row, 'label'),
      updatedAt: num(row, 'updatedAt') ?? Date.now(),
    });
  }

  const routineSections: RoutineSection[] = [];
  for (const row of rowsOf('routineSections')) {
    const id = str(row, 'id');
    const day = weekday(row, 'day');
    const kind = tab(row, 'tab');
    if (!id || day === undefined || !kind) {
      countSkip('routineSections');
      continue;
    }
    routineSections.push({
      id,
      day,
      tab: kind,
      title: str(row, 'title') ?? 'Untitled',
      order: num(row, 'order') ?? 0,
      createdAt: num(row, 'createdAt') ?? Date.now(),
      updatedAt: num(row, 'updatedAt') ?? Date.now(),
    });
  }

  const sectionIds = new Set(routineSections.map((section) => section.id));
  const routineTasks: RoutineTask[] = [];
  for (const row of rowsOf('routineTasks')) {
    const id = str(row, 'id');
    const day = weekday(row, 'day');
    const kind = tab(row, 'tab');
    const sectionId = str(row, 'sectionId');
    if (!id || day === undefined || !kind || !sectionId || !sectionIds.has(sectionId)) {
      countSkip('routineTasks');
      continue;
    }
    routineTasks.push({
      id,
      day,
      tab: kind,
      sectionId,
      order: num(row, 'order') ?? 0,
      enabled: bool(row, 'enabled', true),
      title: str(row, 'title') ?? 'Untitled',
      createdAt: num(row, 'createdAt') ?? Date.now(),
      updatedAt: num(row, 'updatedAt') ?? Date.now(),
      ...taskSpecFields(row),
    });
  }

  const days: DayRecord[] = [];
  for (const row of rowsOf('days')) {
    const date = dateKey(row, 'date');
    if (!date) {
      countSkip('days');
      continue;
    }
    const status = row.status;
    days.push({
      date,
      status:
        status === 'rest' || status === 'sick' || status === 'off' ? status : 'normal',
      workoutRest: bool(row, 'workoutRest'),
      note: optionalStr(row, 'note'),
      materializedAt: num(row, 'materializedAt') ?? Date.now(),
      createdAt: num(row, 'createdAt') ?? Date.now(),
      updatedAt: num(row, 'updatedAt') ?? Date.now(),
    });
  }

  const dayDates = new Set(days.map((day) => day.date));
  const daySections: DaySection[] = [];
  for (const row of rowsOf('daySections')) {
    const id = str(row, 'id');
    const date = dateKey(row, 'date');
    const kind = tab(row, 'tab');
    if (!id || !date || !kind || !dayDates.has(date)) {
      countSkip('daySections');
      continue;
    }
    daySections.push({
      id,
      date,
      tab: kind,
      title: str(row, 'title') ?? 'Untitled',
      order: num(row, 'order') ?? 0,
      templateSectionId: optionalStr(row, 'templateSectionId'),
    });
  }

  const daySectionIds = new Set(daySections.map((section) => section.id));
  const dayTasks: DayTask[] = [];
  for (const row of rowsOf('dayTasks')) {
    const id = str(row, 'id');
    const date = dateKey(row, 'date');
    const kind = tab(row, 'tab');
    const sectionId = str(row, 'sectionId');
    if (!id || !date || !kind || !sectionId || !dayDates.has(date) || !daySectionIds.has(sectionId)) {
      countSkip('dayTasks');
      continue;
    }
    dayTasks.push({
      id,
      date,
      tab: kind,
      sectionId,
      order: num(row, 'order') ?? 0,
      templateTaskId: optionalStr(row, 'templateTaskId'),
      done: bool(row, 'done'),
      doneAt: num(row, 'doneAt'),
      actualMinutes: num(row, 'actualMinutes'),
      actualCount: num(row, 'actualCount'),
      skipped: bool(row, 'skipped') || undefined,
      adHoc: bool(row, 'adHoc'),
      title: str(row, 'title') ?? 'Untitled',
      createdAt: num(row, 'createdAt') ?? Date.now(),
      updatedAt: num(row, 'updatedAt') ?? Date.now(),
      ...taskSpecFields(row),
    });
  }

  const categories: Category[] = [];
  for (const row of rowsOf('categories')) {
    const id = str(row, 'id');
    if (!id) {
      countSkip('categories');
      continue;
    }
    categories.push({
      id,
      name: str(row, 'name') ?? 'Untitled',
      color: str(row, 'color') ?? '#8B949E',
      kind: tab(row, 'kind') ?? 'work',
      order: num(row, 'order') ?? 0,
    });
  }

  for (const [key, count] of Object.entries(skipped)) {
    warnings.push(`${count} invalid ${key} row${count === 1 ? '' : 's'} will be skipped.`);
  }

  const backup: ValidatedBackup = {
    settings,
    routineDays,
    routineSections,
    routineTasks,
    days,
    daySections,
    dayTasks,
    categories,
  };

  if (routineTasks.length === 0 && dayTasks.length === 0) {
    errors.push('The backup contains no routine or history rows.');
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    counts: {
      routineDays: routineDays.length,
      routineSections: routineSections.length,
      routineTasks: routineTasks.length,
      days: days.length,
      daySections: daySections.length,
      dayTasks: dayTasks.length,
      categories: categories.length,
    },
    skipped,
    exportedAt: optionalStr(parsed, 'exportedAt'),
    backup,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export type ImportMode = 'replace' | 'merge';

/**
 * Writes a validated backup.
 *
 *  - `replace` wipes the database first (a full restore).
 *  - `merge` keeps existing rows and overwrites only matching ids, which is what you
 *    want when pulling history from a second device.
 */
export async function importBackup(backup: ValidatedBackup, mode: ImportMode): Promise<void> {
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
      if (mode === 'replace') {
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
      }
      await db.settings.put(backup.settings);
      await db.routineDays.bulkPut(backup.routineDays);
      await db.routineSections.bulkPut(backup.routineSections);
      await db.routineTasks.bulkPut(backup.routineTasks);
      await db.days.bulkPut(backup.days);
      await db.daySections.bulkPut(backup.daySections);
      await db.dayTasks.bulkPut(backup.dayTasks);
      await db.categories.bulkPut(backup.categories);
    },
  );
  // Snapshots are derived, so they are always recomputed rather than imported.
  await rebuildAllActivity();
}

/**
 * True when it has been longer than the reminder interval since the last export.
 *
 * With no export yet, the interval is measured from the day tracking started, so a
 * fresh install is never nagged about backing up an empty database.
 */
export function needsBackupReminder(settings: Settings, now: number = Date.now()): boolean {
  if (settings.backupReminderDays <= 0) return false;
  const interval = settings.backupReminderDays * 86_400_000;
  const dismissedRecently =
    settings.backupReminderDismissedAt !== undefined &&
    now - settings.backupReminderDismissedAt < interval;
  if (dismissedRecently) return false;
  const anchor = settings.lastBackupAt ?? fromDateKey(settings.trackingStartDate).getTime();
  return now - anchor > interval;
}
