/**
 * Pure date calculations for IST (Asia/Kolkata, UTC+05:30)
 * Server-side mirror of src/utils/pureDateUtils.ts.
 */

export const IST_TIMEZONE = 'Asia/Kolkata';

export const getISTDateString = (date: Date = new Date()): string => {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
};

export const getISTYesterdayDateString = (date: Date = new Date()): string => {
  const prevDate = new Date(date.getTime() - 24 * 60 * 60 * 1000);
  return getISTDateString(prevDate);
};

export const getDayOfWeekIST = (dateStr: string): number => {
  const [year, month, day] = dateStr.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return d.getUTCDay();
};

export const isWorkingDayIST = (dateStr: string, workingDays: number[] = [1, 2, 3, 4, 5, 6]): boolean => {
  const day = getDayOfWeekIST(dateStr);
  return workingDays.includes(day);
};

export const isDateOnOrAfter = (dateStr: string, startDateStr: string): boolean => {
  return dateStr >= startDateStr;
};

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
