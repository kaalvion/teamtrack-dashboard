"use strict";
/**
 * Pure date calculations for IST (Asia/Kolkata, UTC+05:30)
 * Server-side mirror of src/utils/pureDateUtils.ts.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDatesInRange = exports.isDateOnOrAfter = exports.isWorkingDayIST = exports.getDayOfWeekIST = exports.getISTYesterdayDateString = exports.getISTDateString = exports.IST_TIMEZONE = void 0;
exports.IST_TIMEZONE = 'Asia/Kolkata';
const getISTDateString = (date = new Date()) => {
    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: exports.IST_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    });
    return formatter.format(date);
};
exports.getISTDateString = getISTDateString;
const getISTYesterdayDateString = (date = new Date()) => {
    const prevDate = new Date(date.getTime() - 24 * 60 * 60 * 1000);
    return (0, exports.getISTDateString)(prevDate);
};
exports.getISTYesterdayDateString = getISTYesterdayDateString;
const getDayOfWeekIST = (dateStr) => {
    const [year, month, day] = dateStr.split('-').map(Number);
    const d = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    return d.getUTCDay();
};
exports.getDayOfWeekIST = getDayOfWeekIST;
const isWorkingDayIST = (dateStr, workingDays = [1, 2, 3, 4, 5, 6]) => {
    const day = (0, exports.getDayOfWeekIST)(dateStr);
    return workingDays.includes(day);
};
exports.isWorkingDayIST = isWorkingDayIST;
const isDateOnOrAfter = (dateStr, startDateStr) => {
    return dateStr >= startDateStr;
};
exports.isDateOnOrAfter = isDateOnOrAfter;
const getDatesInRange = (startDateStr, endDateStr, maxDays = 31) => {
    if (startDateStr > endDateStr)
        return [];
    const results = [];
    let [currY, currM, currD] = startDateStr.split('-').map(Number);
    let currentUtc = new Date(Date.UTC(currY, currM - 1, currD, 12, 0, 0));
    const [endY, endM, endD] = endDateStr.split('-').map(Number);
    const endUtc = new Date(Date.UTC(endY, endM - 1, endD, 12, 0, 0));
    while (currentUtc <= endUtc && results.length < maxDays) {
        const y = currentUtc.getUTCFullYear();
        const m = String(currentUtc.getUTCMonth() + 1).padStart(2, '0');
        const d = String(currentUtc.getUTCDate()).padStart(2, '0');
        results.push(`${y}-${m}-${d}`);
        currentUtc = new Date(currentUtc.getTime() + 24 * 60 * 60 * 1000);
    }
    return results;
};
exports.getDatesInRange = getDatesInRange;
//# sourceMappingURL=pureDateUtils.js.map