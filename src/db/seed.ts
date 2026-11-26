/**
 * The routine a brand-new install starts with.
 *
 * It is a *starting point*, not a prescription: every section, task and rest day can
 * be renamed, reordered, disabled or deleted from the Routine editor.
 */
import type {
  Category,
  Priority,
  RoutineDayConfig,
  RoutineSection,
  RoutineTask,
  Settings,
  TabKind,
  Weekday,
} from '../types';
import { todayKey } from '../lib/dates';

const WEEKDAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];
const WORKDAYS: Weekday[] = [1, 2, 3, 4, 5];

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat_leetcode', name: 'LeetCode', color: '#3FB950', kind: 'work', order: 0 },
  { id: 'cat_codeforces', name: 'Codeforces', color: '#58A6FF', kind: 'work', order: 1 },
  { id: 'cat_usaco', name: 'USACO', color: '#A371F7', kind: 'work', order: 2 },
  { id: 'cat_research', name: 'Research', color: '#D29922', kind: 'work', order: 3 },
  { id: 'cat_internship', name: 'Internship', color: '#F78166', kind: 'work', order: 4 },
  { id: 'cat_school', name: 'Schoolwork', color: '#79C0FF', kind: 'work', order: 5 },
  { id: 'cat_reading', name: 'Technical reading', color: '#56D364', kind: 'work', order: 6 },
  { id: 'cat_projects', name: 'Personal projects', color: '#FF7B72', kind: 'work', order: 7 },
];

/** Weekdays that start out as recovery days. */
const DEFAULT_REST_DAYS: Weekday[] = [0];

const DAY_LABELS: Partial<Record<Weekday, string>> = {
  0: 'Recovery',
  1: 'Full body',
  2: 'Conditioning',
  3: 'Full body',
  4: 'Conditioning',
  5: 'Full body',
  6: 'Long session',
};

interface SeedTask extends Partial<Omit<RoutineTask, 'id' | 'day' | 'tab' | 'sectionId' | 'order'>> {
  title: string;
}

interface SeedSection {
  key: string;
  title: string;
  tasks: SeedTask[];
}

const FOOD_SECTIONS: SeedSection[] = [
  {
    key: 'morning',
    title: 'Morning',
    tasks: [
      { title: 'Breakfast', scheduledTime: '07:30' },
      { title: 'Coffee', scheduledTime: '08:00', optional: true },
    ],
  },
  {
    key: 'lunch',
    title: 'Lunch',
    tasks: [
      { title: 'Lunch', scheduledTime: '12:30' },
      { title: 'Fruit or protein shake', optional: true },
    ],
  },
  {
    key: 'snack',
    title: 'Afternoon snack',
    tasks: [
      { title: 'Greek yogurt bowl', scheduledTime: '16:00', optional: true },
      { title: 'Turkey slices', optional: true },
    ],
  },
  {
    key: 'dinner',
    title: 'Dinner',
    tasks: [{ title: 'Regular dinner', scheduledTime: '19:30' }],
  },
  {
    key: 'evening',
    title: 'Evening',
    tasks: [{ title: 'Optional snack or chocolate', optional: true }],
  },
];

const STRENGTH_SECTIONS: SeedSection[] = [
  {
    key: 'warmup',
    title: 'Warm-up',
    tasks: [
      { title: 'Warm-up', durationMinutes: 5, notes: 'Arm circles, leg swings, light cardio' },
      { title: 'Jump rope', sets: 3, durationMinutes: 3, notes: '60s on, 30s rest' },
    ],
  },
  {
    key: 'main',
    title: 'Main circuit',
    tasks: [
      { title: 'Push-ups', sets: 3, reps: 12 },
      { title: 'Squats', sets: 3, reps: 15 },
      { title: 'Backpack rows', sets: 3, reps: 12, notes: 'Load the backpack with books' },
      { title: 'Plank', sets: 3, durationMinutes: 1, notes: '45s hold' },
    ],
  },
  {
    key: 'cooldown',
    title: 'Cooldown',
    tasks: [{ title: 'Cooldown', durationMinutes: 5, notes: 'Stretch hips, shoulders, hamstrings' }],
  },
];

const CONDITIONING_SECTIONS: SeedSection[] = [
  {
    key: 'warmup',
    title: 'Warm-up',
    tasks: [{ title: 'Warm-up', durationMinutes: 5 }],
  },
  {
    key: 'main',
    title: 'Conditioning',
    tasks: [
      { title: 'Jump rope intervals', sets: 5, durationMinutes: 2, notes: '60s fast, 30s easy' },
      { title: 'Core circuit', sets: 3, reps: 20, notes: 'Crunches, bicycles, leg raises' },
      { title: 'Walk or easy run', durationMinutes: 20, optional: true },
    ],
  },
  {
    key: 'cooldown',
    title: 'Cooldown',
    tasks: [{ title: 'Cooldown', durationMinutes: 5 }],
  },
];

const RECOVERY_SECTIONS: SeedSection[] = [
  {
    key: 'recovery',
    title: 'Recovery',
    tasks: [
      { title: 'Mobility or stretching', durationMinutes: 10, optional: true },
      { title: 'Easy walk', durationMinutes: 20, optional: true },
    ],
  },
];

const WEEKDAY_WORK_SECTIONS: SeedSection[] = [
  {
    key: 'cp',
    title: 'Competitive programming',
    tasks: [
      {
        title: 'LeetCode: solve 2 problems',
        categoryId: 'cat_leetcode',
        targetCount: 2,
        durationMinutes: 45,
        priority: 'high',
      },
      {
        title: 'Codeforces: practice',
        categoryId: 'cat_codeforces',
        durationMinutes: 45,
        priority: 'medium',
      },
    ],
  },
  {
    key: 'deep',
    title: 'Deep work',
    tasks: [
      {
        title: 'Research',
        categoryId: 'cat_research',
        durationMinutes: 60,
        priority: 'high',
      },
      {
        title: 'Internship work',
        categoryId: 'cat_internship',
        durationMinutes: 90,
        priority: 'high',
      },
    ],
  },
  {
    key: 'learning',
    title: 'Learning',
    tasks: [
      {
        title: 'Technical reading: 10 pages',
        categoryId: 'cat_reading',
        targetCount: 10,
        durationMinutes: 20,
        priority: 'medium',
      },
      {
        title: 'Schoolwork',
        categoryId: 'cat_school',
        durationMinutes: 45,
        priority: 'medium',
      },
    ],
  },
  {
    key: 'build',
    title: 'Build',
    tasks: [
      {
        title: 'Personal project',
        categoryId: 'cat_projects',
        durationMinutes: 45,
        priority: 'low',
        optional: true,
      },
    ],
  },
];

const WEEKEND_WORK_SECTIONS: SeedSection[] = [
  {
    key: 'cp',
    title: 'Competitive programming',
    tasks: [
      {
        title: 'USACO training',
        categoryId: 'cat_usaco',
        durationMinutes: 60,
        priority: 'high',
      },
      {
        title: 'LeetCode: solve 2 problems',
        categoryId: 'cat_leetcode',
        targetCount: 2,
        durationMinutes: 45,
        priority: 'medium',
      },
    ],
  },
  {
    key: 'build',
    title: 'Build',
    tasks: [
      {
        title: 'Personal project',
        categoryId: 'cat_projects',
        durationMinutes: 60,
        priority: 'medium',
      },
      {
        title: 'Technical reading',
        categoryId: 'cat_reading',
        durationMinutes: 30,
        priority: 'low',
        optional: true,
      },
    ],
  },
];

function workoutSectionsFor(day: Weekday): SeedSection[] {
  if (DEFAULT_REST_DAYS.includes(day)) return RECOVERY_SECTIONS;
  if (day === 2 || day === 4) return CONDITIONING_SECTIONS;
  return STRENGTH_SECTIONS;
}

function workSectionsFor(day: Weekday): SeedSection[] {
  return WORKDAYS.includes(day) ? WEEKDAY_WORK_SECTIONS : WEEKEND_WORK_SECTIONS;
}

export interface SeedData {
  settings: Settings;
  routineDays: RoutineDayConfig[];
  sections: RoutineSection[];
  tasks: RoutineTask[];
  categories: Category[];
}

/** Builds the full default template. Deterministic ids keep seeding idempotent. */
export function buildSeedData(now: number = Date.now(), today = todayKey()): SeedData {
  const sections: RoutineSection[] = [];
  const tasks: RoutineTask[] = [];

  const addGroup = (day: Weekday, tab: TabKind, groups: SeedSection[]) => {
    groups.forEach((group, sectionIndex) => {
      const sectionId = `sec_${day}_${tab}_${group.key}`;
      sections.push({
        id: sectionId,
        day,
        tab,
        title: group.title,
        order: sectionIndex,
        createdAt: now,
        updatedAt: now,
      });
      group.tasks.forEach((task, taskIndex) => {
        tasks.push({
          id: `tsk_${day}_${tab}_${group.key}_${taskIndex}`,
          day,
          tab,
          sectionId,
          order: sectionIndex * 100 + taskIndex,
          enabled: true,
          title: task.title,
          notes: task.notes,
          scheduledTime: task.scheduledTime,
          optional: task.optional ?? false,
          sets: task.sets,
          reps: task.reps,
          durationMinutes: task.durationMinutes,
          targetCount: task.targetCount,
          categoryId: task.categoryId,
          priority: (task.priority ?? 'medium') as Priority,
          createdAt: now,
          updatedAt: now,
        });
      });
    });
  };

  for (const day of WEEKDAYS) {
    addGroup(day, 'food', FOOD_SECTIONS);
    addGroup(day, 'workout', workoutSectionsFor(day));
    addGroup(day, 'work', workSectionsFor(day));
  }

  return {
    settings: {
      id: 'app',
      streakThreshold: 0.7,
      includeWorkoutInScore: true,
      includeWorkInScore: true,
      trackingStartDate: today,
      backupReminderDays: 14,
      weekStartsOn: 0,
    },
    routineDays: WEEKDAYS.map((day) => ({
      day,
      workoutRest: DEFAULT_REST_DAYS.includes(day),
      label: DAY_LABELS[day],
      updatedAt: now,
    })),
    sections,
    tasks,
    categories: DEFAULT_CATEGORIES,
  };
}
