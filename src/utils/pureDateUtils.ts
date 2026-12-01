/**
 * Pure date calculations for IST (Asia/Kolkata, UTC+05:30)
 * Usable seamlessly on both client and Node.js Cloud Functions.
 */

export const IST_TIMEZONE = 'Asia/Kolkata';

/**
 * Returns today's date formatted as YYYY-MM-DD in Asia/Kolkata timezone.
 */
export const getISTDateString = (date: Date = new Date()): string => {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date); // en-CA outputs YYYY-MM-DD
};

/**
 * Returns yesterday's date formatted as YYYY-MM-DD in Asia/Kolkata timezone.
 */
export const getISTYesterdayDateString = (date: Date = new Date()): string => {
  // Move 24 hours back
  const prevDate = new Date(date.getTime() - 24 * 60 * 60 * 1000);
  return getISTDateString(prevDate);
};

/**
 * Gets day of week for a YYYY-MM-DD date in IST (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
 */
export const getDayOfWeekIST = (dateStr: string): number => {
  const [year, month, day] = dateStr.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return d.getUTCDay();
};

/**
 * Checks if a date string is a working day (Monday to Saturday; Sunday = 0 is off)
 */
export const isWorkingDayIST = (dateStr: string, workingDays: number[] = [1, 2, 3, 4, 5, 6]): boolean => {
  const day = getDayOfWeekIST(dateStr);
  return workingDays.includes(day);
};

/**
 * Checks if dateStr is on or after startDateStr (YYYY-MM-DD lexical comparison).
 */
export const isDateOnOrAfter = (dateStr: string, startDateStr: string): boolean => {
  return dateStr >= startDateStr;
};

/**
 * Generates an array of dates from startDateStr up to endDateStr inclusive (YYYY-MM-DD).
 * Limited by maxDays safety guard.
 */
export const getDatesInRange = (startDateStr: string, endDateStr: string, maxDays: number = 31): string[] => {
  if (startDateStr > endDateStr) return [];
  const results: string[] = [];
  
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
