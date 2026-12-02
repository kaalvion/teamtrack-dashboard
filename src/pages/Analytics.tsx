import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  getDocs,
} from 'firebase/firestore';
import { db, AccountLockDocument, AttendanceDocument, CompanyHolidayDocument, DailyUpdateDocument, LeaveDocument } from '../firebase/firebase';
import { TaskItem } from '../firebase/tasks';
import { useAuth } from '../firebase/AuthContext';
import { ALLOWED_GOOGLE_ACCOUNTS } from '../utils/teamConstants';
import { ATTENDANCE_CONFIG } from '../config/attendance';
import { getISTDateString, isWorkingDayIST } from '../utils/pureDateUtils';
import {
  computeTeamAnalytics,
  DateRangePreset,
  generateAnalyticsCSV,
  getDateRangeBounds,
  MemberAnalyticsRow,
  toISTDateKey,
} from '../utils/analyticsUtils';
import { isAccountCurrentlyLocked, MONTHLY_ALLOWANCE_LIMIT } from '../utils/leaveUtils';
import { AnalyticsCharts } from '../components/AnalyticsCharts';
import { formatDateTime } from '../utils/dateUtils';
import { useToast } from '../components/ToastContext';
import {
  BarChart3,
  Download,
  Users,
  UserX,
  Lock,
  AlertTriangle,
  ArrowUpDown,
  Loader2,
  X,
  Calendar,
  CheckCircle2,
  Clock,
} from 'lucide-react';

type SortKey =
  | 'name'
  | 'daysPresent'
  | 'daysAbsent'
  | 'leavesUsed'
  | 'tasksCreated'
  | 'tasksCompleted'
  | 'workingHours'
  | 'completionRate'
  | 'timesLocked';

export const AnalyticsPage: React.FC = () => {
  const { userProfile } = useAuth();
  const { showToast } = useToast();
  const todayIST = getISTDateString();

  // Filter state
  const [preset, setPreset] = useState<DateRangePreset>('this_month');
  const [customStart, setCustomStart] = useState(todayIST.slice(0, 8) + '01');
  const [customEnd, setCustomEnd] = useState(todayIST);

  // Data state
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attendance, setAttendance] = useState<AttendanceDocument[]>([]);
  const [dailyUpdates, setDailyUpdates] = useState<DailyUpdateDocument[]>([]);
  const [leaves, setLeaves] = useState<LeaveDocument[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [locks, setLocks] = useState<AccountLockDocument[]>([]);
  const [holidays, setHolidays] = useState<CompanyHolidayDocument[]>([]);

  // Sorting state
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);

  // Member detail modal
  const [selectedMember, setSelectedMember] = useState<MemberAnalyticsRow | null>(null);

  useEffect(() => {
    if (userProfile?.role !== 'admin') return;

    const loadAll = async () => {
      try {
        setLoading(true);
        setError(null);

        const [attSnap, updSnap, leaveSnap, taskSnap, lockSnap, holSnap] = await Promise.all([
          getDocs(collection(db, 'attendance')),
          getDocs(collection(db, 'dailyUpdates')),
          getDocs(collection(db, 'leaves')),
          getDocs(collection(db, 'tasks')),
          getDocs(collection(db, 'accountLocks')),
          getDocs(collection(db, 'companyHolidays')),
        ]);

        setAttendance(attSnap.docs.map((d) => ({ id: d.id, ...(d.data() as AttendanceDocument) })));
        setDailyUpdates(updSnap.docs.map((d) => ({ id: d.id, ...(d.data() as DailyUpdateDocument) })));
        setLeaves(leaveSnap.docs.map((d) => ({ id: d.id, ...(d.data() as LeaveDocument) })));
        setTasks(taskSnap.docs.map((d) => ({ ...(d.data() as Omit<TaskItem, 'id'>), id: d.id })));
        setLocks(lockSnap.docs.map((d) => ({ id: d.id, ...(d.data() as AccountLockDocument) })));
        setHolidays(holSnap.docs.map((d) => d.data() as CompanyHolidayDocument));
      } catch (err: any) {
        console.error('Analytics load error:', err);
        setError(err?.message || 'Failed to load analytics data.');
      } finally {
        setLoading(false);
      }
    };

    loadAll();
  }, [userProfile?.role]);

  const range = useMemo(
    () => getDateRangeBounds(preset, customStart, customEnd, todayIST),
    [preset, customStart, customEnd, todayIST]
  );

  const holidayDates = useMemo(() => new Set(holidays.map((h) => h.date)), [holidays]);

  const membersList = useMemo(
    () =>
      Object.entries(ALLOWED_GOOGLE_ACCOUNTS).map(([email, info]) => ({
        email,
        name: info.name,
        role: info.role,
      })),
    []
  );

  // Today's Overview KPI Cards
  const todayOverview = useMemo(() => {
    const isTodayWorking =
      isWorkingDayIST(todayIST, ATTENDANCE_CONFIG.WORKING_DAYS) && !holidayDates.has(todayIST);

    let presentToday = 0;
    let absentToday = 0;

    membersList.forEach((m) => {
      const rec = attendance.find((a) => a.userEmail?.toLowerCase() === m.email && a.date === todayIST);
      const hasApprovedLeave = leaves.some(
        (l) => l.userEmail?.toLowerCase() === m.email && l.date === todayIST && l.status === 'approved'
      );

      if (rec?.status === 'present') {
        presentToday++;
      } else if (isTodayWorking && !hasApprovedLeave && rec?.status !== 'leave') {
        absentToday++;
      }
    });

    const lockedNow = membersList.filter((m) => {
      if (m.role === 'admin') return false;
      const lockDoc = locks.find((l) => (l.userEmail || l.id || '').toLowerCase() === m.email);
      return isAccountCurrentlyLocked(lockDoc);
    }).length;

    return { presentToday, absentToday, lockedNow };
  }, [attendance, leaves, locks, membersList, holidayDates, todayIST]);

  const analytics = useMemo(() => {
    if (range.error) return { rows: [], trend: [] };
    return computeTeamAnalytics({
      members: membersList,
      startDate: range.startDate,
      endDate: range.endDate,
      todayIST,
      attendance,
      dailyUpdates,
      leaves,
      tasks,
      locks,
      holidayDates,
    });
  }, [range, membersList, todayIST, attendance, dailyUpdates, leaves, tasks, locks, holidayDates]);

  const sortedRows = useMemo(() => {
    const copy = [...analytics.rows];
    copy.sort((a, b) => {
      const valA = a[sortKey];
      const valB = b[sortKey];
      if (typeof valA === 'string' && typeof valB === 'string') {
        return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return sortAsc ? Number(valA) - Number(valB) : Number(valB) - Number(valA);
    });
    return copy;
  }, [analytics.rows, sortKey, sortAsc]);

  const taskStatusCounts = useMemo(() => {
    let pending = 0;
    let inProgress = 0;
    let completed = 0;

    tasks.forEach((t) => {
      if (t.deleted) return;
      const createdKey = toISTDateKey(t.createdAt);
      if (!createdKey || createdKey < range.startDate || createdKey > range.endDate) return;
      if (t.status === 'completed') completed++;
      else if (t.status === 'in-progress') inProgress++;
      else pending++;
    });

    return { pending, inProgress, completed };
  }, [tasks, range.startDate, range.endDate]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(key === 'name');
    }
  };

  const handleExportCSV = () => {
    if (sortedRows.length === 0) {
      showToast('No analytics data to export.', 'error');
      return;
    }
    const csv = generateAnalyticsCSV(sortedRows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `teamtrack-analytics-${range.startDate}-to-${range.endDate}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Analytics CSV exported.', 'success');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {/* Header & Date Filter */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between border-b border-[var(--tt-border)] pb-6">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#7855E9]/10 dark:bg-[#7855E9]/20 px-2.5 py-1 text-xs font-semibold text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)] ring-1 ring-indigo-500/20">
            <BarChart3 className="h-3.5 w-3.5" />
            Admin Analytics (Read-Only)
          </span>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-[var(--tt-text-primary)]">
            Team Performance & Attendance Analytics
          </h2>
          <p className="mt-1 text-xs text-[var(--tt-text-secondary)]">
            Selected Range: <span className="font-semibold text-[var(--tt-text-primary)]">{range.startDate}</span> to{' '}
            <span className="font-semibold text-[var(--tt-text-primary)]">{range.endDate}</span> (IST)
          </p>
        </div>

        {/* Date Filter Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-1 shadow-2xs">
            {(
              [
                { id: 'this_month', label: 'This Month' },
                { id: 'last_month', label: 'Last Month' },
                { id: 'custom', label: 'Custom Range' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreset(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  preset === opt.id ? 'bg-indigo-600 text-white' : 'text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-main)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-xl border border-[var(--tt-border)] px-2.5 py-1.5 text-xs text-[var(--tt-text-primary)] bg-[var(--tt-bg-card)]"
              />
              <span className="text-xs text-[var(--tt-text-secondary)]">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-xl border border-[var(--tt-border)] px-2.5 py-1.5 text-xs text-[var(--tt-text-primary)] bg-[var(--tt-bg-card)]"
              />
            </div>
          )}
        </div>
      </div>

      {range.error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
          <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
          <span>{range.error}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-600 dark:text-rose-300">
          <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Team Overview Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--tt-text-secondary)]">Present Today</p>
            <p className="mt-1 text-3xl font-bold text-emerald-600">{todayOverview.presentToday}</p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
            <Users className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--tt-text-secondary)]">Absent Today</p>
            <p className="mt-1 text-3xl font-bold text-rose-600">{todayOverview.absentToday}</p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600">
            <UserX className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--tt-text-secondary)]">Locked Now</p>
            <p className="mt-1 text-3xl font-bold text-amber-600">{todayOverview.lockedNow}</p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600">
            <Lock className="h-5 w-5" />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-12 flex items-center justify-center gap-2 text-sm text-[var(--tt-text-secondary)]">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>Loading analytics...</span>
        </div>
      ) : (
        <>
          {/* Per-Member Analytics Table */}
          <div className="overflow-hidden rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] shadow-xs">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--tt-border)] p-4 sm:px-6">
              <div>
                <h3 className="text-base font-semibold text-[var(--tt-text-primary)]">Per-Member Analytics</h3>
                <p className="text-xs text-[var(--tt-text-secondary)]">
                  Click any member name for day-by-day detail. Highlighted rows indicate 2/{MONTHLY_ALLOWANCE_LIMIT} leaves used.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] px-3.5 py-2 text-xs font-semibold text-[var(--tt-text-primary)] hover:bg-[var(--tt-bg-main)] transition cursor-pointer shadow-2xs"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--tt-bg-main)] text-[var(--tt-text-secondary)] font-semibold border-b border-[var(--tt-border)]">
                  <tr>
                    {(
                      [
                        ['name', 'Member Name'],
                        ['daysPresent', 'Days Present'],
                        ['daysAbsent', 'Days Absent'],
                        ['leavesUsed', 'Leaves Used'],
                        ['tasksCreated', 'Tasks Created'],
                        ['tasksCompleted', 'Tasks Completed'],
                        ['workingHours', 'Working Hours'],
                        ['completionRate', 'Completion Rate'],
                        ['timesLocked', 'Times Locked'],
                      ] as Array<[SortKey, string]>
                    ).map(([key, label]) => (
                      <th key={key} className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSort(key)}
                          className="inline-flex items-center gap-1 hover:text-[var(--tt-text-primary)] cursor-pointer"
                        >
                          <span>{label}</span>
                          <ArrowUpDown className="h-3 w-3 text-[var(--tt-text-secondary)]" />
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--tt-border)] text-[var(--tt-text-primary)]">
                  {sortedRows.map((row) => (
                    <tr
                      key={row.email}
                      className={row.isAtRisk ? 'bg-rose-500/10/50 hover:bg-rose-500/10' : 'hover:bg-[var(--tt-bg-main)]/50'}
                    >
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => setSelectedMember(row)}
                          className="font-semibold text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)] hover:text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)] hover:underline cursor-pointer text-left"
                        >
                          {row.name}
                        </button>
                        {row.isAtRisk && (
                          <span className="ml-2 inline-flex items-center rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                            At Risk ({row.leavesUsed}/{MONTHLY_ALLOWANCE_LIMIT})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-medium text-emerald-600 dark:text-emerald-400">{row.daysPresent}</td>
                      <td className="py-3 px-4 font-medium text-rose-600 dark:text-rose-400">{row.daysAbsent}</td>
                      <td className="py-3 px-4 font-medium">
                        {row.leavesUsed}/{MONTHLY_ALLOWANCE_LIMIT}
                      </td>
                      <td className="py-3 px-4">{row.tasksCreated}</td>
                      <td className="py-3 px-4 font-medium">{row.tasksCompleted}</td>
                      <td className="py-3 px-4">{row.workingHours} hrs</td>
                      <td className="py-3 px-4 font-semibold">{row.completionRate}%</td>
                      <td className="py-3 px-4">{row.timesLocked}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 4 Responsive Charts */}
          <AnalyticsCharts
            rows={sortedRows}
            trend={analytics.trend}
            taskStatusCounts={taskStatusCounts}
          />
        </>
      )}

      {/* Individual Member Detail Modal */}
      {selectedMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-3xl max-h-[85vh] overflow-y-auto rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-6 shadow-xl space-y-5">
            <div className="flex items-start justify-between border-b border-[var(--tt-border)] pb-4">
              <div>
                <h3 className="text-lg font-bold text-[var(--tt-text-primary)]">{selectedMember.name}</h3>
                <p className="text-xs text-[var(--tt-text-secondary)]">
                  {selectedMember.email} • Role: {selectedMember.role} • Range: {range.startDate} to {range.endDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                className="rounded-lg p-1 text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-secondary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Member Attendance & Working Hours */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--tt-text-secondary)] mb-2 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" /> Attendance & Working Hours
              </h4>
              <div className="max-h-44 overflow-y-auto rounded-xl border border-[var(--tt-border)] divide-y divide-[var(--tt-border)] text-xs">
                {attendance
                  .filter(
                    (a) =>
                      a.userEmail?.toLowerCase() === selectedMember.email &&
                      a.date >= range.startDate &&
                      a.date <= range.endDate
                  )
                  .sort((a, b) => (b.date > a.date ? 1 : -1))
                  .map((a) => {
                    const upd = dailyUpdates.find(
                      (u) => u.userEmail?.toLowerCase() === selectedMember.email && u.date === a.date
                    );
                    return (
                      <div key={a.date} className="px-3 py-2 flex items-center justify-between">
                        <span className="font-mono font-medium text-[var(--tt-text-primary)]">{a.date}</span>
                        <span className="capitalize font-semibold">{a.status}</span>
                        <span className="text-[var(--tt-text-secondary)] flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {upd?.hoursWorked !== null && upd?.hoursWorked !== undefined
                            ? `${upd.hoursWorked} hrs`
                            : '—'}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Member Leaves */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--tt-text-secondary)] mb-2">
                Leaves in Period
              </h4>
              <div className="rounded-xl border border-[var(--tt-border)] divide-y divide-[var(--tt-border)] text-xs">
                {leaves.filter(
                  (l) =>
                    l.userEmail?.toLowerCase() === selectedMember.email &&
                    l.date >= range.startDate &&
                    l.date <= range.endDate
                ).length === 0 ? (
                  <p className="p-3 text-[var(--tt-text-secondary)]">No leave applications in this period.</p>
                ) : (
                  leaves
                    .filter(
                      (l) =>
                        l.userEmail?.toLowerCase() === selectedMember.email &&
                        l.date >= range.startDate &&
                        l.date <= range.endDate
                    )
                    .map((l) => (
                      <div key={l.id || l.date} className="px-3 py-2 flex items-center justify-between gap-2">
                        <span className="font-mono text-[var(--tt-text-primary)]">{l.date}</span>
                        <span className="flex-1 truncate text-[var(--tt-text-secondary)]">{l.reason}</span>
                        <span className="capitalize font-semibold">{l.status}</span>
                      </div>
                    ))
                )}
              </div>
            </div>

            {/* Member Tasks */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--tt-text-secondary)] mb-2 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" /> Tasks Created in Period
              </h4>
              <div className="max-h-44 overflow-y-auto rounded-xl border border-[var(--tt-border)] divide-y divide-[var(--tt-border)] text-xs">
                {tasks.filter((t) => {
                  if (t.deleted || (t.assignedToEmail || '').toLowerCase() !== selectedMember.email)
                    return false;
                  const k = toISTDateKey(t.createdAt);
                  return Boolean(k && k >= range.startDate && k <= range.endDate);
                }).length === 0 ? (
                  <p className="p-3 text-[var(--tt-text-secondary)]">No tasks created in this period.</p>
                ) : (
                  tasks
                    .filter((t) => {
                      if (t.deleted || (t.assignedToEmail || '').toLowerCase() !== selectedMember.email)
                        return false;
                      const k = toISTDateKey(t.createdAt);
                      return Boolean(k && k >= range.startDate && k <= range.endDate);
                    })
                    .map((t) => (
                      <div key={t.id} className="px-3 py-2 flex items-center justify-between gap-2">
                        <span className="font-medium text-[var(--tt-text-primary)] truncate flex-1">{t.title}</span>
                        <span className="capitalize text-[var(--tt-text-secondary)]">{t.status}</span>
                        <span className="text-[11px] text-[var(--tt-text-secondary)]">
                          {t.completedAt ? `Done: ${formatDateTime(t.completedAt)}` : ''}
                        </span>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
