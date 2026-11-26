/**
 * Local-calendar date helpers.
 *
 * Every stored date is a `YYYY-MM-DD` string derived from the device's local
 * calendar. We never serialise `Date` objects or UTC timestamps for day records,
 * because "what day is it?" is a calendar question, not an instant-in-time one.
 *
 * All arithmetic goes through a noon anchor. Midnight anchors can shift to the
 * previous or next day when a daylight-saving transition happens at 00:00 in some
 * timezones; noon is always safely inside the intended day.
 */
import type { DateKey, Weekday } from '../types';

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const WEEKDAY_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const WEEKDAY_INITIAL = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function pad(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

/** Converts a `Date` to a local-calendar date key. */
export function toDateKey(date: Date): DateKey {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Today's local-calendar date key. */
export function todayKey(now: Date = new Date()): DateKey {
  return toDateKey(now);
}

export function isValidDateKey(value: unknown): value is DateKey {
  if (typeof value !== 'string' || !DAY_KEY_PATTERN.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const parsed = new Date(year, month - 1, day, 12, 0, 0, 0);
  return (
    parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day
  );
}

/** Parses a date key into a local `Date` anchored at noon. */
export function fromDateKey(key: DateKey): Date {
  const [year, month, day] = key.split('-').map(Number) as [number, number, number];
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

/** Adds (or subtracts) whole calendar days, staying DST-safe. */
export function addDays(key: DateKey, amount: number): DateKey {
  const date = fromDateKey(key);
  date.setDate(date.getDate() + amount);
  return toDateKey(date);
}

export function addMonths(key: DateKey, amount: number): DateKey {
  const date = fromDateKey(key);
  date.setMonth(date.getMonth() + amount);
  return toDateKey(date);
}

/** Whole calendar days between two keys (`b - a`). */
export function diffDays(a: DateKey, b: DateKey): number {
  const msPerDay = 86_400_000;
  // Compare UTC-normalised midnights so the difference is immune to DST offsets.
  const left = fromDateKey(a);
  const right = fromDateKey(b);
  const leftUtc = Date.UTC(left.getFullYear(), left.getMonth(), left.getDate());
  const rightUtc = Date.UTC(right.getFullYear(), right.getMonth(), right.getDate());
  return Math.round((rightUtc - leftUtc) / msPerDay);
}

export function weekdayOf(key: DateKey): Weekday {
  return fromDateKey(key).getDay() as Weekday;
}

export function compareDateKeys(a: DateKey, b: DateKey): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Inclusive list of every date key between `from` and `to`. */
export function eachDay(from: DateKey, to: DateKey): DateKey[] {
  const total = diffDays(from, to);
  if (total < 0) return [];
  const keys: DateKey[] = [];
  for (let i = 0; i <= total; i += 1) keys.push(addDays(from, i));
  return keys;
}

export function startOfWeek(key: DateKey, weekStartsOn: 0 | 1 = 0): DateKey {
  const weekday = weekdayOf(key);
  const delta = (weekday - weekStartsOn + 7) % 7;
  return addDays(key, -delta);
}

export function endOfWeek(key: DateKey, weekStartsOn: 0 | 1 = 0): DateKey {
  return addDays(startOfWeek(key, weekStartsOn), 6);
}

export function startOfMonth(key: DateKey): DateKey {
  const date = fromDateKey(key);
  return toDateKey(new Date(date.getFullYear(), date.getMonth(), 1, 12));
}

export function endOfMonth(key: DateKey): DateKey {
  const date = fromDateKey(key);
  return toDateKey(new Date(date.getFullYear(), date.getMonth() + 1, 0, 12));
}

export function weekdayLong(day: Weekday): string {
  return WEEKDAY_LONG[day];
}

export function weekdayShort(day: Weekday): string {
  return WEEKDAY_SHORT[day];
}

export function weekdayInitial(day: Weekday): string {
  return WEEKDAY_INITIAL[day];
}

export function monthShort(key: DateKey): string {
  return MONTH_SHORT[fromDateKey(key).getMonth()];
}

/** e.g. "Nov 25, 2026". */
export function formatMediumDate(key: DateKey): string {
  const date = fromDateKey(key);
  return `${MONTH_SHORT[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

/** e.g. "November 25" — the headline form used on the dashboard. */
export function formatDayAndMonth(key: DateKey): string {
  const date = fromDateKey(key);
  return `${MONTH_SHORT[date.getMonth()]} ${date.getDate()}`;
}

/** "Today", "Yesterday", "Tomorrow", or the weekday name. */
export function relativeDayLabel(key: DateKey, today: DateKey = todayKey()): string {
  const delta = diffDays(today, key);
  if (delta === 0) return 'Today';
  if (delta === -1) return 'Yesterday';
  if (delta === 1) return 'Tomorrow';
  return weekdayLong(weekdayOf(key));
}

export function isFuture(key: DateKey, today: DateKey = todayKey()): boolean {
  return diffDays(today, key) > 0;
}

export function isPast(key: DateKey, today: DateKey = todayKey()): boolean {
  return diffDays(today, key) < 0;
}

/** Ordered weekdays respecting the user's week-start preference. */
export function weekdayOrder(weekStartsOn: 0 | 1 = 0): Weekday[] {
  const days: Weekday[] = [0, 1, 2, 3, 4, 5, 6];
  return [...days.slice(weekStartsOn), ...days.slice(0, weekStartsOn)];
}

/** Formats minutes as "1h 25m" / "45m". */
export function formatDuration(minutes: number): string {
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded}m`;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/** Formats `HH:MM` as a friendly local clock time ("7:30 AM"). */
export function formatClock(time: string): string {
  const [rawHour, rawMinute] = time.split(':').map(Number);
  if (rawHour === undefined || Number.isNaN(rawHour)) return time;
  const minute = Number.isNaN(rawMinute) ? 0 : (rawMinute ?? 0);
  const suffix = rawHour >= 12 ? 'PM' : 'AM';
  const hour12 = rawHour % 12 === 0 ? 12 : rawHour % 12;
  return `${hour12}:${pad(minute)} ${suffix}`;
}
