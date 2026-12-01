import { isWorkingDayIST } from './pureDateUtils';
import { toDateObject } from './dateUtils';
import { AccountLockDocument, AttendanceDocument, LeaveDocument } from '../firebase/firebase';
import { ATTENDANCE_CONFIG } from '../config/attendance';

export const MONTHLY_ALLOWANCE_LIMIT = 2;
export const LOCK_TRIGGER_THRESHOLD = 3;
export const LOCK_DURATION_DAYS = 7;

export interface MonthlyUsageSummary {
  month: string; // YYYY-MM
  countedDays: number;
  approvedLeaveCount: number;
  absentCount: number;
  countedDates: string[];
}

/**
 * Computes monthly leave/absence usage for a specific calendar month (YYYY-MM).
 * Rules:
 * - Only approved leaves and absent days count.
 * - Pending, rejected, and cancelled leaves do NOT count.
 * - Sundays and company holidays do NOT count.
 * - The same date is NEVER counted twice.
 */
export const computeMonthlyUsage = (params: {
  month: string;
  leaves: LeaveDocument[];
  attendance: AttendanceDocument[];
  holidayDates?: Set<string>;
  workingDays?: number[];
}): MonthlyUsageSummary => {
  const {
    month,
    leaves,
    attendance,
    holidayDates = new Set<string>(),
    workingDays = ATTENDANCE_CONFIG.WORKING_DAYS,
  } = params;

  const approvedSet = new Set<string>();
  const absentSet = new Set<string>();
  const combinedSet = new Set<string>();

  const isEligibleDate = (dateStr: string): boolean => {
    if (!dateStr || !dateStr.startsWith(`${month}-`)) return false;
    if (!isWorkingDayIST(dateStr, workingDays)) return false;
    if (holidayDates.has(dateStr)) return false;
    return true;
  };

  for (const leave of leaves) {
    if (leave.status === 'approved' && isEligibleDate(leave.date)) {
      approvedSet.add(leave.date);
      combinedSet.add(leave.date);
    }
  }

  for (const att of attendance) {
    if (att.status === 'absent' && isEligibleDate(att.date)) {
      absentSet.add(att.date);
      combinedSet.add(att.date);
    }
  }

  return {
    month,
    countedDays: combinedSet.size,
    approvedLeaveCount: approvedSet.size,
    absentCount: absentSet.size,
    countedDates: Array.from(combinedSet).sort(),
  };
};

/**
 * Checks whether an AccountLockDocument represents an active (non-expired) lock.
 */
export const isAccountCurrentlyLocked = (
  lockDoc?: AccountLockDocument | null,
  nowMs: number = Date.now()
): boolean => {
  if (!lockDoc || !lockDoc.isLocked) return false;
  const expiresAt = toDateObject(lockDoc.lockExpiresAt);
  if (!expiresAt) return false;
  return expiresAt.getTime() > nowMs;
};

/**
 * Formats remaining time until lock expiration (e.g. "6 days, 12 hours").
 */
export const formatRemainingLockTime = (
  lockExpiresAt: any,
  nowMs: number = Date.now()
): { days: number; hours: number; minutes: number; text: string } => {
  const expiresDate = toDateObject(lockExpiresAt);
  if (!expiresDate) {
    return { days: 0, hours: 0, minutes: 0, text: '0 hours' };
  }

  const diffMs = Math.max(0, expiresDate.getTime() - nowMs);
  const totalMinutes = Math.floor(diffMs / (1000 * 60));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} ${days === 1 ? 'day' : 'days'}`);
  if (hours > 0 || days > 0) parts.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`);
  if (days === 0 && hours === 0) parts.push(`${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`);

  return {
    days,
    hours,
    minutes,
    text: parts.join(', '),
  };
};
