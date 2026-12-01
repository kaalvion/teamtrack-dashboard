import { describe, it, expect } from 'vitest';
import {
  getISTDateString,
  getISTYesterdayDateString,
  getDayOfWeekIST,
  isWorkingDayIST,
  isDateOnOrAfter,
  getDatesInRange,
} from '../utils/pureDateUtils';

describe('Pure Date Utils (Asia/Kolkata)', () => {
  it('correctly extracts YYYY-MM-DD in IST timezone', () => {
    // 2026-11-30 20:00:00 UTC is 2026-12-01 01:30:00 in IST (UTC+05:30)
    const utcEvening = new Date(Date.UTC(2026, 10, 30, 20, 0, 0));
    const istDate = getISTDateString(utcEvening);
    expect(istDate).toBe('2026-12-01');
  });

  it('correctly calculates yesterday in IST timezone', () => {
    const utcDate = new Date(Date.UTC(2026, 11, 1, 10, 0, 0)); // 2026-12-01 in IST
    const yesterday = getISTYesterdayDateString(utcDate);
    expect(yesterday).toBe('2026-11-30');
  });

  it('correctly identifies day of week in IST', () => {
    // 2026-11-29 is Sunday (0)
    expect(getDayOfWeekIST('2026-11-29')).toBe(0);
    // 2026-11-30 is Monday (1)
    expect(getDayOfWeekIST('2026-11-30')).toBe(1);
    // 2026-12-05 is Saturday (6)
    expect(getDayOfWeekIST('2026-12-05')).toBe(6);
  });

  it('correctly classifies working days (Mon-Sat = working, Sun = off)', () => {
    const workingDays = [1, 2, 3, 4, 5, 6];
    expect(isWorkingDayIST('2026-11-29', workingDays)).toBe(false); // Sunday
    expect(isWorkingDayIST('2026-11-30', workingDays)).toBe(true);  // Monday
    expect(isWorkingDayIST('2026-12-05', workingDays)).toBe(true);  // Saturday
  });

  it('correctly enforces tracking start date boundary', () => {
    const TRACKING_START = '2026-12-01';
    expect(isDateOnOrAfter('2026-11-30', TRACKING_START)).toBe(false);
    expect(isDateOnOrAfter('2026-12-01', TRACKING_START)).toBe(true);
    expect(isDateOnOrAfter('2026-12-02', TRACKING_START)).toBe(true);
  });

  it('generates catch-up date ranges accurately up to limit', () => {
    const range = getDatesInRange('2026-12-01', '2026-12-05', 31);
    expect(range).toEqual([
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
    ]);
  });

  it('respects safety maximum days on date ranges', () => {
    const range = getDatesInRange('2026-12-01', '2026-12-10', 3);
    expect(range.length).toBe(3);
    expect(range).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
  });
});
