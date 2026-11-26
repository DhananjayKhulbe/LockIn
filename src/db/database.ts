/**
 * IndexedDB access through Dexie.
 *
 * Migration policy
 * ----------------
 * Schema changes are expressed as an append-only ladder in `SCHEMA_VERSIONS`. Dexie
 * replays every version in order for an existing database, so upgrading the app
 * never recreates (and never wipes) a user's data. To change the schema:
 *
 *   1. Append a new entry with `version: <previous + 1>`.
 *   2. List the *complete* store definition for that version.
 *   3. Add an `upgrade` function if existing rows need backfilling.
 *
 * Never edit an already-released entry.
 */
import Dexie, { type Transaction, type Table } from 'dexie';
import type {
  ActivitySnapshot,
  Category,
  DayRecord,
  DaySection,
  DayTask,
  RoutineDayConfig,
  RoutineSection,
  RoutineTask,
  Settings,
} from '../types';

interface SchemaVersion {
  version: number;
  stores: Record<string, string>;
  upgrade?: (tx: Transaction) => Promise<void> | void;
}

const SCHEMA_VERSIONS: SchemaVersion[] = [
  {
    version: 1,
    stores: {
      settings: 'id',
      routineDays: 'day',
      routineSections: 'id, day, [day+tab]',
      routineTasks: 'id, day, sectionId, [day+tab]',
      days: 'date, status',
      daySections: 'id, date, [date+tab]',
      dayTasks: 'id, date, sectionId, templateTaskId, [date+tab]',
      categories: 'id, kind, order',
      activity: 'date, weekday, success',
    },
  },
];

export const CURRENT_SCHEMA_VERSION = SCHEMA_VERSIONS[SCHEMA_VERSIONS.length - 1]!.version;

export class LockInDatabase extends Dexie {
  settings!: Table<Settings, 'app'>;
  routineDays!: Table<RoutineDayConfig, number>;
  routineSections!: Table<RoutineSection, string>;
  routineTasks!: Table<RoutineTask, string>;
  days!: Table<DayRecord, string>;
  daySections!: Table<DaySection, string>;
  dayTasks!: Table<DayTask, string>;
  categories!: Table<Category, string>;
  activity!: Table<ActivitySnapshot, string>;

  constructor(name = 'lockin') {
    super(name);
    for (const entry of SCHEMA_VERSIONS) {
      const version = this.version(entry.version).stores(entry.stores);
      if (entry.upgrade) version.upgrade(entry.upgrade);
    }
  }
}

export const db = new LockInDatabase();

/** Every table in a stable order — used by export, import and reset. */
export const TABLE_NAMES = [
  'settings',
  'routineDays',
  'routineSections',
  'routineTasks',
  'days',
  'daySections',
  'dayTasks',
  'categories',
  'activity',
] as const;

export type TableName = (typeof TABLE_NAMES)[number];
