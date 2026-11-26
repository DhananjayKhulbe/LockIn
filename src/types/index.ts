/**
 * Domain model for LockIn.
 *
 * The data is split into two independent halves on purpose:
 *
 *  - Templates (`RoutineDayConfig`, `RoutineSection`, `RoutineTask`) describe the
 *    recurring weekly routine. Editing them only affects days that have not been
 *    materialised yet, which is what makes "change future weeks without rewriting
 *    history" possible.
 *  - History (`DayRecord`, `DaySection`, `DayTask`) is an immutable-by-default
 *    snapshot of one calendar day. Editing a day never touches the template.
 *
 * `ActivitySnapshot` is a derived cache over history, recomputed on every write so
 * the heatmap and analytics screens never have to scan thousands of task rows.
 */

/** 0 = Sunday … 6 = Saturday, matching `Date.prototype.getDay()`. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type TabKind = 'food' | 'workout' | 'work';

export type Priority = 'low' | 'medium' | 'high';

/**
 * How a day was lived. Anything other than `normal` is "excused": it keeps a streak
 * alive instead of breaking it, because rest and illness are part of a real routine.
 */
export type DayStatus = 'normal' | 'rest' | 'sick' | 'off';

/** A `YYYY-MM-DD` key built from the *local* calendar date, never from a UTC timestamp. */
export type DateKey = string;

export interface RoutineDayConfig {
  day: Weekday;
  /** Marks the weekday as a recovery day: following the routine means *not* training. */
  workoutRest: boolean;
  /** Optional free-text label, e.g. "Push day" or "Light". */
  label?: string;
  updatedAt: number;
}

export interface RoutineSection {
  id: string;
  day: Weekday;
  tab: TabKind;
  title: string;
  order: number;
  createdAt: number;
  updatedAt: number;
}

/** Fields shared by a template task and its materialised daily copy. */
export interface TaskSpec {
  title: string;
  notes?: string;
  /** `HH:MM` in local time. Purely informational — nothing is enforced. */
  scheduledTime?: string;
  /** Optional tasks never count towards completion scores or streaks. */
  optional: boolean;
  sets?: number;
  reps?: number;
  /** Target duration in minutes. */
  durationMinutes?: number;
  /** Target count, e.g. "2 problems" or "10 pages". */
  targetCount?: number;
  categoryId?: string;
  priority: Priority;
}

export interface RoutineTask extends TaskSpec {
  id: string;
  day: Weekday;
  tab: TabKind;
  sectionId: string;
  order: number;
  /** Disabled template tasks stay in the editor but stop being scheduled. */
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface DayRecord {
  date: DateKey;
  status: DayStatus;
  /**
   * Snapshot of the weekday's recovery-day flag. Stored per day so that changing
   * which weekdays are rest days later never rewrites how past days were scored.
   */
  workoutRest: boolean;
  note?: string;
  /** When the weekly template was snapshotted into this day. */
  materializedAt: number;
  createdAt: number;
  updatedAt: number;
}

export interface DaySection {
  id: string;
  date: DateKey;
  tab: TabKind;
  title: string;
  order: number;
  templateSectionId?: string;
}

export interface DayTask extends TaskSpec {
  id: string;
  date: DateKey;
  tab: TabKind;
  sectionId: string;
  order: number;
  /** Links back to the template task so per-habit streaks can be computed. */
  templateTaskId?: string;
  done: boolean;
  doneAt?: number;
  actualMinutes?: number;
  actualCount?: number;
  /** Consciously skipped. Removed from the denominator instead of counting as a miss. */
  skipped?: boolean;
  /** Added to this day only, without touching the recurring routine. */
  adHoc: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  kind: TabKind;
  order: number;
}

export interface Settings {
  id: 'app';
  /** Fraction of planned, non-optional workout + work tasks needed for a day to count. */
  streakThreshold: number;
  includeWorkoutInScore: boolean;
  includeWorkInScore: boolean;
  /** First day that counts towards streaks; days before it are "untracked", not missed. */
  trackingStartDate: DateKey;
  backupReminderDays: number;
  lastBackupAt?: number;
  backupReminderDismissedAt?: number;
  weekStartsOn: 0 | 1;
  persistentStorageGranted?: boolean;
}

export interface ActivitySnapshot {
  date: DateKey;
  weekday: Weekday;
  status: DayStatus;
  /** Completion of the scored (workout + work) tasks, 0..1. */
  overallPct: number;
  workoutPct: number;
  workPct: number;
  /** Food completion is tracked for reference but deliberately excluded from scoring. */
  foodPct: number;
  scoredDone: number;
  scoredTotal: number;
  workoutDone: number;
  workoutTotal: number;
  workDone: number;
  workTotal: number;
  tasksDone: number;
  tasksTotal: number;
  productiveMinutes: number;
  /** True for rest/sick/off days and for days with nothing scheduled. */
  excused: boolean;
  /** True when the day met the streak threshold, or was excused. */
  success: boolean;
  updatedAt: number;
}

/** A single day in the dense series the streak engine walks over. */
export interface DaySummary {
  date: DateKey;
  weekday: Weekday;
  /** `tracked` days have a record; `missed` days were planned but never opened. */
  kind: 'tracked' | 'missed' | 'untracked' | 'future';
  status: DayStatus;
  overallPct: number;
  workoutPct: number;
  workPct: number;
  foodPct: number;
  scoredDone: number;
  scoredTotal: number;
  workoutDone: number;
  workoutTotal: number;
  workDone: number;
  workTotal: number;
  tasksDone: number;
  tasksTotal: number;
  productiveMinutes: number;
  excused: boolean;
  success: boolean;
}

export type HeatmapMetric = 'overall' | 'workout' | 'work' | { habitId: string };

export type RangeKey = '7d' | '30d' | '90d' | '1y' | 'all';

/** Shape of an exported backup file. */
export interface BackupFile {
  app: 'lockin';
  formatVersion: number;
  exportedAt: string;
  counts: Record<string, number>;
  data: {
    settings: Settings[];
    routineDays: RoutineDayConfig[];
    routineSections: RoutineSection[];
    routineTasks: RoutineTask[];
    days: DayRecord[];
    daySections: DaySection[];
    dayTasks: DayTask[];
    categories: Category[];
  };
}
