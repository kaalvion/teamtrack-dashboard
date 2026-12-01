import {
  AccountLockDocument,
  AttendanceDocument,
  DailyUpdateDocument,
  LeaveDocument,
} from '../firebase/firebase';
import { TaskItem } from '../firebase/tasks';
import { ATTENDANCE_CONFIG } from '../config/attendance';
import { getDatesInRange, getISTDateString, isWorkingDayIST } from './pureDateUtils';
import { toDateObject } from './dateUtils';
import { isAccountCurrentlyLocked, MONTHLY_ALLOWANCE_LIMIT } from './leaveUtils';

export type DateRangePreset = 'this_month' | 'last_month' | 'custom';

export interface MemberAnalyticsRow {
  email: string;
  name: string;
  role: 'admin' | 'member';
  daysPresent: number;
  daysAbsent: number;
  leavesUsed: number;
  tasksCreated: number;
  tasksCompleted: number;
  workingHours: number;
  completionRate: number;
  timesLocked: number;
  isCurrentlyLocked: boolean;
  isAtRisk: boolean;
}

export interface DailyAttendancePoint {
  date: string;
  present: number;
  absent: number;
  leave: number;
}

/**
 * Computes YYYY-MM-DD start/end bounds in IST for This Month, Last Month, or Custom Range.
 */
export const getDateRangeBounds = (
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string,
  todayIST: string = getISTDateString()
): { startDate: string; endDate: string; error?: string } => {
  const [y, m] = todayIST.split('-').map(Number);

  if (preset === 'this_month') {
    const startDate = `${y}-${String(m).padStart(2, '0')}-01`;
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const endDate = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    return { startDate, endDate };
  }

  if (preset === 'last_month') {
    const prevY = m === 1 ? y - 1 : y;
    const prevM = m === 1 ? 12 : m - 1;
    const startDate = `${prevY}-${String(prevM).padStart(2, '0')}-01`;
    const lastDay = new Date(Date.UTC(prevY, prevM, 0)).getUTCDate();
    const endDate = `${prevY}-${String(prevM).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    return { startDate, endDate };
  }

  // Custom range
  if (!customStart || !customEnd || !/^\d{4}-\d{2}-\d{2}$/.test(customStart) || !/^\d{4}-\d{2}-\d{2}$/.test(customEnd)) {
    return { startDate: todayIST, endDate: todayIST, error: 'Please select valid start and end dates.' };
  }
  if (customStart > customEnd) {
    return { startDate: customStart, endDate: customEnd, error: 'Start date cannot be after end date.' };
  }
  return { startDate: customStart, endDate: customEnd };
};

/**
 * Converts a Firestore Timestamp/Date/string into YYYY-MM-DD in IST.
 */
export const toISTDateKey = (val: any): string | null => {
  const d = toDateObject(val);
  if (!d) return null;
  return getISTDateString(d);
};

/**
 * Computes per-member analytics for the given date range [startDate, endDate].
 */
export const computeTeamAnalytics = (params: {
  members: Array<{ email: string; name: string; role: 'admin' | 'member' }>;
  startDate: string;
  endDate: string;
  todayIST: string;
  attendance: AttendanceDocument[];
  dailyUpdates: DailyUpdateDocument[];
  leaves: LeaveDocument[];
  tasks: TaskItem[];
  locks: AccountLockDocument[];
  holidayDates: Set<string>;
}) => {
  const {
    members,
    startDate,
    endDate,
    todayIST,
    attendance,
    dailyUpdates,
    leaves,
    tasks,
    locks,
    holidayDates,
  } = params;

  const effectiveEnd = endDate > todayIST ? todayIST : endDate;
  const eligibleDates =
    startDate <= effectiveEnd
      ? getDatesInRange(startDate, effectiveEnd, 366).filter(
          (d) =>
            d >= ATTENDANCE_CONFIG.TRACKING_START_DATE &&
            isWorkingDayIST(d, ATTENDANCE_CONFIG.WORKING_DAYS) &&
            !holidayDates.has(d)
        )
      : [];

  const lockMap = new Map<string, AccountLockDocument>();
  locks.forEach((l) => lockMap.set((l.userEmail || l.id || '').toLowerCase(), l));

  const rows: MemberAnalyticsRow[] = members.map((member) => {
    const email = member.email.toLowerCase();

    // Attendance records in range
    const attByDate = new Map<string, AttendanceDocument>();
    attendance.forEach((a) => {
      if (a.userEmail?.toLowerCase() === email && a.date >= startDate && a.date <= endDate) {
        attByDate.set(a.date, a);
      }
    });

    // Approved leaves in range
    const approvedLeaveDates = new Set<string>();
    leaves.forEach((l) => {
      if (
        l.userEmail?.toLowerCase() === email &&
        l.status === 'approved' &&
        l.date >= startDate &&
        l.date <= endDate &&
        isWorkingDayIST(l.date, ATTENDANCE_CONFIG.WORKING_DAYS) &&
        !holidayDates.has(l.date)
      ) {
        approvedLeaveDates.add(l.date);
      }
    });

    let daysPresent = 0;
    let daysAbsent = 0;

    attByDate.forEach((rec) => {
      if (rec.status === 'present') daysPresent++;
      else if (rec.status === 'absent' && !approvedLeaveDates.has(rec.date)) daysAbsent++;
    });

    // Also count eligible past working days with no attendance record and no approved leave as absent
    eligibleDates.forEach((d) => {
      if (!attByDate.has(d) && !approvedLeaveDates.has(d)) {
        daysAbsent++;
      }
    });

    const leavesUsed = approvedLeaveDates.size;

    // Working hours from dailyUpdates.hoursWorked in range
    let workingHours = 0;
    dailyUpdates.forEach((u) => {
      if (
        u.userEmail?.toLowerCase() === email &&
        u.date >= startDate &&
        u.date <= endDate &&
        typeof u.hoursWorked === 'number' &&
        !isNaN(u.hoursWorked)
      ) {
        workingHours += u.hoursWorked;
      }
    });
    workingHours = Math.round(workingHours * 10) / 10;

    // Tasks created & completed in range (excluding soft-deleted tasks)
    let tasksCreated = 0;
    let tasksCompleted = 0;
    tasks.forEach((t) => {
      if (t.deleted) return;
      if ((t.assignedToEmail || '').toLowerCase() !== email) return;

      const createdKey = toISTDateKey(t.createdAt);
      if (createdKey && createdKey >= startDate && createdKey <= endDate) {
        tasksCreated++;
      }

      if (t.status === 'completed') {
        const completedKey = toISTDateKey(t.completedAt);
        if (completedKey && completedKey >= startDate && completedKey <= endDate) {
          tasksCompleted++;
        }
      }
    });

    const completionRate =
      tasksCreated > 0 ? Math.round((tasksCompleted / tasksCreated) * 100) : 0;

    // Historical lock events in range from accountLocks.lockHistory
    const lockDoc = lockMap.get(email) || null;
    const isCurrentlyLocked =
      member.role !== 'admin' && isAccountCurrentlyLocked(lockDoc);

    let timesLocked = 0;
    if (Array.isArray(lockDoc?.lockHistory)) {
      lockDoc!.lockHistory!.forEach((h) => {
        if (h.lockStartDate && h.lockStartDate >= startDate && h.lockStartDate <= endDate) {
          timesLocked++;
        }
      });
    }

    return {
      email,
      name: member.name,
      role: member.role,
      daysPresent,
      daysAbsent,
      leavesUsed,
      tasksCreated,
      tasksCompleted,
      workingHours,
      completionRate,
      timesLocked,
      isCurrentlyLocked,
      isAtRisk: member.role !== 'admin' && leavesUsed >= MONTHLY_ALLOWANCE_LIMIT,
    };
  });

  // Daily attendance trend across eligibleDates
  const trend: DailyAttendancePoint[] = eligibleDates.map((d) => {
    let present = 0;
    let absent = 0;
    let leave = 0;

    members.forEach((m) => {
      const email = m.email.toLowerCase();
      const rec = attendance.find((a) => a.userEmail?.toLowerCase() === email && a.date === d);
      const hasApprovedLeave = leaves.some(
        (l) => l.userEmail?.toLowerCase() === email && l.date === d && l.status === 'approved'
      );

      if (rec?.status === 'present') present++;
      else if (rec?.status === 'leave' || hasApprovedLeave) leave++;
      else absent++;
    });

    return { date: d, present, absent, leave };
  });

  return { rows, trend };
};

/**
 * Escapes a CSV cell and neutralizes spreadsheet formula injection (=, +, -, @, tab, CR).
 */
export const escapeCSVCell = (value: string | number): string => {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

/**
 * Generates CSV content for the per-member analytics table.
 */
export const generateAnalyticsCSV = (rows: MemberAnalyticsRow[]): string => {
  const headers = [
    'Member Name',
    'Email',
    'Days Present',
    'Days Absent',
    'Leaves Used',
    'Tasks Created',
    'Tasks Completed',
    'Working Hours',
    'Completion Rate (%)',
    'Times Locked',
  ];

  const lines = [
    headers.map(escapeCSVCell).join(','),
    ...rows.map((r) =>
      [
        r.name,
        r.email,
        r.daysPresent,
        r.daysAbsent,
        r.leavesUsed,
        r.tasksCreated,
        r.tasksCompleted,
        r.workingHours,
        `${r.completionRate}%`,
        r.timesLocked,
      ]
        .map(escapeCSVCell)
        .join(',')
    ),
  ];

  return lines.join('\r\n');
};
