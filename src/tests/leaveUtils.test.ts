import { describe, it, expect } from 'vitest';
import {
  computeMonthlyUsage,
  isAccountCurrentlyLocked,
  formatRemainingLockTime,
  MONTHLY_ALLOWANCE_LIMIT,
  LOCK_TRIGGER_THRESHOLD,
} from '../utils/leaveUtils';
import { LeaveDocument, AttendanceDocument, AccountLockDocument } from '../firebase/firebase';

const makeLeave = (date: string, status: LeaveDocument['status']): LeaveDocument => ({
  userEmail: 'swayamthakur369@gmail.com',
  userName: 'Swayam Thakur',
  date,
  month: date.slice(0, 7),
  reason: 'Personal',
  status,
  createdAt: null,
  updatedAt: null,
});

const makeAbsent = (date: string): AttendanceDocument => ({
  userEmail: 'swayamthakur369@gmail.com',
  userName: 'Swayam Thakur',
  date,
  status: 'absent',
  source: 'auto_job',
  createdAt: null,
});

describe('Phase 4 Leave & Monthly Counting Logic', () => {
  it('counts only approved leaves and ignores pending, rejected, and cancelled', () => {
    const usage = computeMonthlyUsage({
      month: '2026-12',
      leaves: [
        makeLeave('2026-12-01', 'approved'),
        makeLeave('2026-12-02', 'pending'),
        makeLeave('2026-12-03', 'rejected'),
        makeLeave('2026-12-04', 'cancelled'),
      ],
      attendance: [],
    });

    expect(usage.countedDays).toBe(1);
    expect(usage.approvedLeaveCount).toBe(1);
    expect(usage.absentCount).toBe(0);
  });

  it('counts approved leaves + absent days and never double-counts the same date', () => {
    const usage = computeMonthlyUsage({
      month: '2026-12',
      leaves: [makeLeave('2026-12-01', 'approved')],
      attendance: [
        makeAbsent('2026-12-01'), // Same date should NOT be counted twice
        makeAbsent('2026-12-02'),
      ],
    });

    expect(usage.countedDays).toBe(2);
    expect(usage.countedDays).toBe(MONTHLY_ALLOWANCE_LIMIT);
  });

  it('triggers lock threshold on the 3rd counted day in the same month', () => {
    const usage = computeMonthlyUsage({
      month: '2026-12',
      leaves: [
        makeLeave('2026-12-01', 'approved'),
        makeLeave('2026-12-03', 'approved'),
      ],
      attendance: [makeAbsent('2026-12-02')],
    });

    expect(usage.countedDays).toBe(3);
    expect(usage.countedDays >= LOCK_TRIGGER_THRESHOLD).toBe(true);
  });

  it('excludes Sundays and company holidays from monthly count', () => {
    const holidays = new Set(['2026-12-25']);
    const usage = computeMonthlyUsage({
      month: '2026-12',
      leaves: [
        makeLeave('2026-12-06', 'approved'), // Sunday
        makeLeave('2026-12-25', 'approved'), // Holiday
        makeLeave('2026-12-07', 'approved'), // Monday (valid)
      ],
      attendance: [],
      holidayDates: holidays,
    });

    expect(usage.countedDays).toBe(1);
    expect(usage.countedDates).toEqual(['2026-12-07']);
  });

  it('resets monthly count for a new calendar month', () => {
    const decLeaves = [
      makeLeave('2026-12-01', 'approved'),
      makeLeave('2026-12-02', 'approved'),
      makeLeave('2026-12-03', 'approved'),
    ];
    const janUsage = computeMonthlyUsage({
      month: '2027-01',
      leaves: decLeaves,
      attendance: [],
    });

    expect(janUsage.countedDays).toBe(0);
  });

  it('evaluates active lock vs automatic expiration after 7 days', () => {
    const startMs = Date.UTC(2026, 11, 30, 12, 0, 0);
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const lockDoc: AccountLockDocument = {
      userEmail: 'swayamthakur369@gmail.com',
      userName: 'Swayam Thakur',
      isLocked: true,
      lockExpiresAt: new Date(startMs + sevenDaysMs) as any,
    };

    // Active 1 day later (even across month boundary Dec -> Jan!)
    expect(isAccountCurrentlyLocked(lockDoc, startMs + 24 * 60 * 60 * 1000)).toBe(true);

    // Expired 7 days + 1 second later
    expect(isAccountCurrentlyLocked(lockDoc, startMs + sevenDaysMs + 1000)).toBe(false);

    // Countdown formatting
    const rem = formatRemainingLockTime(lockDoc.lockExpiresAt, startMs + 12 * 60 * 60 * 1000);
    expect(rem.days).toBe(6);
    expect(rem.hours).toBe(12);
    expect(rem.text).toBe('6 days, 12 hours');
  });
});
