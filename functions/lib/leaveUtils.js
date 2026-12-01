"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isLockRecordActive = exports.computeMonthlyCountedDays = exports.LOCK_DURATION_DAYS = exports.LOCK_TRIGGER_THRESHOLD = exports.MONTHLY_ALLOWANCE_LIMIT = void 0;
const pureDateUtils_1 = require("./pureDateUtils");
const config_1 = require("./config");
exports.MONTHLY_ALLOWANCE_LIMIT = 2;
exports.LOCK_TRIGGER_THRESHOLD = 3;
exports.LOCK_DURATION_DAYS = 7;
/**
 * Computes monthly leave/absence usage for a calendar month (YYYY-MM).
 * - Counts unique dates (no double-counting).
 * - Excludes Sundays and company holidays.
 * - Counts approved leaves and absent days.
 */
const computeMonthlyCountedDays = (params) => {
    const { month, approvedLeaveDates, absentDates, holidayDates = new Set(), workingDays = config_1.CONFIG.WORKING_DAYS, } = params;
    const approvedSet = new Set();
    const absentSet = new Set();
    const combinedSet = new Set();
    const isEligible = (dateStr) => {
        if (!dateStr || !dateStr.startsWith(`${month}-`))
            return false;
        if (!(0, pureDateUtils_1.isWorkingDayIST)(dateStr, workingDays))
            return false;
        if (holidayDates.has(dateStr))
            return false;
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
exports.computeMonthlyCountedDays = computeMonthlyCountedDays;
/**
 * Checks whether a lock record is currently active (not expired).
 */
const isLockRecordActive = (lockData, nowMs = Date.now()) => {
    if (!lockData || !lockData.isLocked || !lockData.lockExpiresAt)
        return false;
    let expiresMs = 0;
    if (typeof lockData.lockExpiresAt?.toMillis === 'function') {
        expiresMs = lockData.lockExpiresAt.toMillis();
    }
    else if (typeof lockData.lockExpiresAt?.seconds === 'number') {
        expiresMs = lockData.lockExpiresAt.seconds * 1000;
    }
    else if (lockData.lockExpiresAt instanceof Date) {
        expiresMs = lockData.lockExpiresAt.getTime();
    }
    return expiresMs > nowMs;
};
exports.isLockRecordActive = isLockRecordActive;
//# sourceMappingURL=leaveUtils.js.map