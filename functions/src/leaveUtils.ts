import { isWorkingDayIST } from './pureDateUtils';
import { CONFIG } from './config';

export const MONTHLY_ALLOWANCE_LIMIT = 2;
export const LOCK_TRIGGER_THRESHOLD = 3;
export const LOCK_DURATION_DAYS = 7;

export interface MonthlyCountSummary {
  month: string;
  countedDays: number;
  approvedLeaveCount: number;
  absentCount: number;
  countedDates: string[];
}

/**
 * Computes monthly leave/absence usage for a calendar month (YYYY-MM).
 * - Counts unique dates (no double-counting).
 * - Excludes Sundays and company holidays.
 * - Counts approved leaves and absent days.
 */
export const computeMonthlyCountedDays = (params: {
  month: string;
  approvedLeaveDates: string[];
  absentDates: string[];
  holidayDates?: Set<string>;
  workingDays?: number[];
}): MonthlyCountSummary => {
  const {
    month,
    approvedLeaveDates,
    absentDates,
    holidayDates = new Set<string>(),
    workingDays = CONFIG.WORKING_DAYS,
  } = params;

  const approvedSet = new Set<string>();
  const absentSet = new Set<string>();
  const combinedSet = new Set<string>();

  const isEligible = (dateStr: string): boolean => {
    if (!dateStr || !dateStr.startsWith(`${month}-`)) return false;
    if (!isWorkingDayIST(dateStr, workingDays)) return false;
    if (holidayDates.has(dateStr)) return false;
    return true;
  };

  for (const d of approvedLeaveDates) {
    if (isEligible(d)) {
      approvedSet.add(d);
      combinedSet.add(d);
    }
  }

  for (const d of absentDates) {
    if (isEligible(d)) {
      absentSet.add(d);
      combinedSet.add(d);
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
 * Checks whether a lock record is currently active (not expired).
 */
export const isLockRecordActive = (
  lockData: { isLocked?: boolean; lockExpiresAt?: any } | undefined | null,
  nowMs: number = Date.now()
): boolean => {
  if (!lockData || !lockData.isLocked || !lockData.lockExpiresAt) return false;
  let expiresMs = 0;
  if (typeof lockData.lockExpiresAt?.toMillis === 'function') {
    expiresMs = lockData.lockExpiresAt.toMillis();
  } else if (typeof lockData.lockExpiresAt?.seconds === 'number') {
    expiresMs = lockData.lockExpiresAt.seconds * 1000;
  } else if (lockData.lockExpiresAt instanceof Date) {
    expiresMs = lockData.lockExpiresAt.getTime();
  }
  return expiresMs > nowMs;
};
