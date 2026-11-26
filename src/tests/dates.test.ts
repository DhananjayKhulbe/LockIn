import { describe, expect, it } from 'vitest';
import {
  addDays,
  diffDays,
  eachDay,
  endOfMonth,
  formatClock,
  formatDuration,
  fromDateKey,
  isValidDateKey,
  relativeDayLabel,
  startOfMonth,
  startOfWeek,
  toDateKey,
  weekdayOf,
  weekdayOrder,
} from '../lib/dates';

describe('date keys', () => {
  it('derives the key from the local calendar, not UTC', () => {
    // 11pm local on the 25th is already the 26th in UTC; the key must stay the 25th.
    const lateEvening = new Date(2026, 10, 25, 23, 30);
    expect(toDateKey(lateEvening)).toBe('2026-11-25');
  });

  it('round-trips a key through a Date', () => {
    const key = '2026-02-28';
    const date = fromDateKey(key);
    expect(toDateKey(date)).toBe(key);
    // Anchored at noon so no timezone offset can push it into a neighbouring day.
    expect(date.getHours()).toBe(12);
  });

  it('validates keys, rejecting impossible calendar dates', () => {
    expect(isValidDateKey('2026-11-25')).toBe(true);
    expect(isValidDateKey('2024-02-29')).toBe(true);
    expect(isValidDateKey('2026-02-29')).toBe(false);
    expect(isValidDateKey('2026-13-01')).toBe(false);
    expect(isValidDateKey('2026-1-1')).toBe(false);
    expect(isValidDateKey('nope')).toBe(false);
    expect(isValidDateKey(20261125)).toBe(false);
  });
});

describe('arithmetic', () => {
  it('adds and subtracts calendar days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
  });

  it('stays correct across a spring-forward DST transition', () => {
    // US DST begins 2026-03-08. Stepping day by day must not skip or repeat a date.
    const days = eachDay('2026-03-06', '2026-03-10');
    expect(days).toEqual([
      '2026-03-06',
      '2026-03-07',
      '2026-03-08',
      '2026-03-09',
      '2026-03-10',
    ]);
    expect(diffDays('2026-03-06', '2026-03-10')).toBe(4);
  });

  it('stays correct across a fall-back DST transition', () => {
    // US DST ends 2026-11-01.
    expect(addDays('2026-10-31', 2)).toBe('2026-11-02');
    expect(diffDays('2026-10-31', '2026-11-02')).toBe(2);
    expect(eachDay('2026-10-31', '2026-11-02')).toHaveLength(3);
  });

  it('measures signed differences', () => {
    expect(diffDays('2026-11-25', '2026-11-25')).toBe(0);
    expect(diffDays('2026-11-25', '2026-11-26')).toBe(1);
    expect(diffDays('2026-11-26', '2026-11-25')).toBe(-1);
    expect(diffDays('2025-11-25', '2026-11-25')).toBe(365);
  });

  it('returns an empty range when the window is inverted', () => {
    expect(eachDay('2026-11-26', '2026-11-25')).toEqual([]);
  });
});

describe('week and month boundaries', () => {
  it('finds the start of the week for both week-start preferences', () => {
    // 2026-11-25 is a Wednesday.
    expect(weekdayOf('2026-11-25')).toBe(3);
    expect(startOfWeek('2026-11-25', 0)).toBe('2026-11-22');
    expect(startOfWeek('2026-11-25', 1)).toBe('2026-11-23');
  });

  it('treats a week-start day as its own week start', () => {
    expect(startOfWeek('2026-11-22', 0)).toBe('2026-11-22');
    expect(startOfWeek('2026-11-23', 1)).toBe('2026-11-23');
  });

  it('finds month boundaries including leap February', () => {
    expect(startOfMonth('2026-11-25')).toBe('2026-11-01');
    expect(endOfMonth('2026-11-25')).toBe('2026-11-30');
    expect(endOfMonth('2024-02-10')).toBe('2024-02-29');
    expect(endOfMonth('2026-02-10')).toBe('2026-02-28');
  });

  it('orders weekdays from the configured start', () => {
    expect(weekdayOrder(0)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(weekdayOrder(1)).toEqual([1, 2, 3, 4, 5, 6, 0]);
  });
});

describe('formatting', () => {
  it('labels nearby days relatively', () => {
    expect(relativeDayLabel('2026-11-25', '2026-11-25')).toBe('Today');
    expect(relativeDayLabel('2026-11-24', '2026-11-25')).toBe('Yesterday');
    expect(relativeDayLabel('2026-11-26', '2026-11-25')).toBe('Tomorrow');
    expect(relativeDayLabel('2026-11-20', '2026-11-25')).toBe('Friday');
  });

  it('formats durations and clock times', () => {
    expect(formatDuration(45)).toBe('45m');
    expect(formatDuration(60)).toBe('1h');
    expect(formatDuration(85)).toBe('1h 25m');
    expect(formatClock('07:30')).toBe('7:30 AM');
    expect(formatClock('12:05')).toBe('12:05 PM');
    expect(formatClock('00:00')).toBe('12:00 AM');
    expect(formatClock('19:30')).toBe('7:30 PM');
  });
});
