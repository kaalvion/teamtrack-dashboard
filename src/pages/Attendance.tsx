import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../firebase/AuthContext';
import {
  subscribeToAttendance,
  subscribeToCompanyHolidays,
  addCompanyHoliday,
  deleteCompanyHoliday,
  callAdminSetAttendance,
} from '../firebase/attendance';
import { AttendanceDocument, CompanyHolidayDocument } from '../firebase/firebase';
import { ATTENDANCE_CONFIG } from '../config/attendance';
import {
  getISTDateString,
  isWorkingDayIST,
} from '../utils/pureDateUtils';
import { ALLOWED_GOOGLE_ACCOUNTS } from '../utils/teamConstants';
import { useToast } from '../components/ToastContext';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Loader2,
  CheckCircle2,
  XCircle,
  UserCheck,
} from 'lucide-react';

export const AttendancePage: React.FC = () => {
  const { currentUser, userProfile } = useAuth();
  const { showToast } = useToast();

  const isAdmin = userProfile?.role === 'admin';
  const currentUserEmail = (currentUser?.email || '').toLowerCase().trim();
  const todayIST = getISTDateString();

  // State
  const [selectedMemberEmail, setSelectedMemberEmail] = useState<string>(
    isAdmin ? 'all' : currentUserEmail
  );

  // Month navigation: year and month (1-indexed: 1 = Jan, 12 = Dec)
  const [navYear, setNavYear] = useState<number>(() => Number(todayIST.split('-')[0]));
  const [navMonth, setNavMonth] = useState<number>(() => Number(todayIST.split('-')[1]));

  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceDocument[]>([]);
  const [holidays, setHolidays] = useState<CompanyHolidayDocument[]>([]);

  // Admin correction dialog state
  const [correctionTarget, setCorrectionTarget] = useState<{
    email: string;
    userName: string;
    date: string;
    currentStatus?: 'present' | 'absent' | null;
  } | null>(null);
  const [newStatus, setNewStatus] = useState<'present' | 'absent'>('present');
  const [correcting, setCorrecting] = useState(false);

  // Holiday modal state
  const [isHolidayModalOpen, setIsHolidayModalOpen] = useState(false);
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayName, setNewHolidayName] = useState('');
  const [savingHoliday, setSavingHoliday] = useState(false);

  // 1. Subscribe to Attendance Records
  useEffect(() => {
    if (!currentUserEmail) return;
    const unsub = subscribeToAttendance(
      { userEmail: currentUserEmail, isAdmin },
      (records) => {
        setAttendanceRecords(records);
      }
    );
    return () => unsub();
  }, [currentUserEmail, isAdmin]);

  // 2. Subscribe to Holidays
  useEffect(() => {
    const unsub = subscribeToCompanyHolidays((list) => {
      setHolidays(list);
    });
    return () => unsub();
  }, []);

  const holidayMap = useMemo(() => {
    const map = new Map<string, string>();
    holidays.forEach((h) => map.set(h.date, h.name));
    return map;
  }, [holidays]);

  // Month navigation helpers
  const handlePrevMonth = () => {
    if (navMonth === 1) {
      setNavMonth(12);
      setNavYear((y) => y - 1);
    } else {
      setNavMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (navMonth === 12) {
      setNavMonth(1);
      setNavYear((y) => y + 1);
    } else {
      setNavMonth((m) => m + 1);
    }
  };

  const monthName = new Date(navYear, navMonth - 1, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  // Calculate calendar days in month
  const calendarDays = useMemo(() => {
    const daysInMonth = new Date(navYear, navMonth, 0).getDate();
    // Day of week of 1st day of month in UTC
    const firstDayUtc = new Date(Date.UTC(navYear, navMonth - 1, 1)).getUTCDay();

    const days: Array<{
      dateStr: string;
      dayNumber: number;
      isWorking: boolean;
      isHoliday: boolean;
      holidayName?: string;
      isFuture: boolean;
      isBeforeTracking: boolean;
    }> = [];

    // Pad blank days before 1st of month (Sunday=0 to Saturday=6)
    for (let i = 0; i < firstDayUtc; i++) {
      days.push(null as any);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dayStr = String(d).padStart(2, '0');
      const monthStr = String(navMonth).padStart(2, '0');
      const dateStr = `${navYear}-${monthStr}-${dayStr}`;

      const isHoliday = holidayMap.has(dateStr);
      const isWorking = isWorkingDayIST(dateStr, ATTENDANCE_CONFIG.WORKING_DAYS);
      const isFuture = dateStr > todayIST;
      const isBeforeTracking = dateStr < ATTENDANCE_CONFIG.TRACKING_START_DATE;

      days.push({
        dateStr,
        dayNumber: d,
        isWorking,
        isHoliday,
        holidayName: holidayMap.get(dateStr),
        isFuture,
        isBeforeTracking,
      });
    }

    return days;
  }, [navYear, navMonth, holidayMap, todayIST]);

  // Attendance lookup map: `${email}_${date}` -> status
  const attendanceMap = useMemo(() => {
    const map = new Map<string, AttendanceDocument>();
    attendanceRecords.forEach((r) => {
      map.set(`${r.userEmail.toLowerCase()}_${r.date}`, r);
    });
    return map;
  }, [attendanceRecords]);

  // Monthly counts for member or selected user
  const effectiveMemberEmail = selectedMemberEmail === 'all' ? currentUserEmail : selectedMemberEmail;

  const monthStats = useMemo(() => {
    let presentCount = 0;
    let absentCount = 0;

    calendarDays.forEach((day) => {
      if (!day) return;
      const key = `${effectiveMemberEmail}_${day.dateStr}`;
      const rec = attendanceMap.get(key);
      if (rec?.status === 'present') presentCount++;
      if (rec?.status === 'absent') absentCount++;
    });

    return { presentCount, absentCount };
  }, [calendarDays, effectiveMemberEmail, attendanceMap]);

  // Admin action: Submit manual attendance correction
  const handleConfirmCorrection = async () => {
    if (!correctionTarget) return;
    try {
      setCorrecting(true);
      await callAdminSetAttendance({
        email: correctionTarget.email,
        date: correctionTarget.date,
        status: newStatus,
      });

      showToast(`Attendance updated for ${correctionTarget.userName} on ${correctionTarget.date}.`, 'success');
      setCorrectionTarget(null);
    } catch (err: any) {
      console.error('Admin attendance override failed:', {
        code: err?.code,
        message: err?.message,
        details: err?.details,
        stack: err?.stack,
      });
      const detail = err?.code ? `[${err.code}] ${err.message}` : err?.message || 'Failed to update attendance';
      showToast(detail, 'error');
    } finally {
      setCorrecting(false);
    }
  };

  // Admin action: Add holiday
  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHolidayDate || !newHolidayName.trim()) {
      showToast('Date and holiday name are required.', 'error');
      return;
    }

    try {
      setSavingHoliday(true);
      await addCompanyHoliday(newHolidayDate, newHolidayName.trim(), currentUserEmail);
      showToast(`Holiday "${newHolidayName}" added!`, 'success');
      setNewHolidayDate('');
      setNewHolidayName('');
      setIsHolidayModalOpen(false);
    } catch (err: any) {
      showToast(err.message || 'Failed to add holiday', 'error');
    } finally {
      setSavingHoliday(false);
    }
  };

  const handleDeleteHoliday = async (date: string) => {
    try {
      await deleteCompanyHoliday(date);
      showToast('Holiday deleted.', 'info');
    } catch (err: any) {
      showToast(err.message || 'Failed to delete holiday', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--tt-border)] pb-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#7855E9]/10 dark:bg-[#7855E9]/20 px-2.5 py-1 text-xs font-semibold text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)] ring-1 ring-indigo-500/20">
              <CalendarIcon className="h-3.5 w-3.5" />
              Attendance Portal (Asia/Kolkata)
            </span>
          </div>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-[var(--tt-text-primary)]">
            Attendance Tracking
          </h2>
          <p className="mt-1 text-sm text-[var(--tt-text-secondary)]">
            Monthly attendance ledger. Working days without a daily update are marked absent automatically.
          </p>
        </div>

        {/* Member Selector (Admin only) */}
        {isAdmin && (
          <div className="flex items-center gap-3">
            <label className="text-xs font-semibold uppercase tracking-wider text-[var(--tt-text-secondary)]">
              View Member:
            </label>
            <select
              value={selectedMemberEmail}
              onChange={(e) => setSelectedMemberEmail(e.target.value)}
              className="rounded-xl border border-[var(--tt-border)] py-2 px-3 text-sm text-[var(--tt-text-primary)] bg-[var(--tt-bg-card)] focus:outline-none focus:ring-1 focus:ring-indigo-600"
            >
              <option value="all">Overview (All Members)</option>
              {Object.entries(ALLOWED_GOOGLE_ACCOUNTS).map(([email, info]) => (
                <option key={email} value={email}>
                  {info.name} ({email.split('@')[0]})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Admin Today's Status Table (All 4 Members) */}
      {isAdmin && (
        <div className="overflow-hidden rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] shadow-xs">
          <div className="p-4 sm:px-6 border-b border-[var(--tt-border)] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)]" />
              <h3 className="text-sm font-semibold text-[var(--tt-text-primary)]">Today's Status Overview ({todayIST})</h3>
            </div>
            <span className="text-xs text-[var(--tt-text-secondary)]">Updates live in real-time</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--tt-bg-main)] text-[var(--tt-text-secondary)] font-semibold border-b border-[var(--tt-border)]">
                <tr>
                  <th className="py-3 px-4">Team Member</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Today's Attendance</th>
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4 text-right">Admin Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--tt-border)] text-[var(--tt-text-primary)]">
                {Object.entries(ALLOWED_GOOGLE_ACCOUNTS).map(([email, user]) => {
                  const rec = attendanceMap.get(`${email}_${todayIST}`);
                  const status = rec?.status;
                  const source = rec?.source;

                  return (
                    <tr key={email} className="hover:bg-[var(--tt-bg-main)]/50">
                      <td className="py-3 px-4 font-semibold text-[var(--tt-text-primary)]">{user.name}</td>
                      <td className="py-3 px-4 font-mono text-[var(--tt-text-secondary)]">{email}</td>
                      <td className="py-3 px-4">
                        {status === 'present' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" />
                            Present
                          </span>
                        ) : status === 'absent' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2.5 py-0.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                            <XCircle className="h-3 w-3" />
                            Absent
                          </span>
                        ) : status === 'leave' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#7855E9]/10 dark:bg-[#7855E9]/20 px-2.5 py-0.5 text-xs font-semibold text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)]">
                            On Leave
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--tt-bg-secondary)] px-2.5 py-0.5 text-xs font-medium text-[var(--tt-text-secondary)]">
                            Pending Update
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 capitalize text-[var(--tt-text-secondary)]">{source?.replace('_', ' ') || '—'}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setCorrectionTarget({
                              email,
                              userName: user.name,
                              date: todayIST,
                              currentStatus: status === 'present' || status === 'absent' ? status : null,
                            });
                            setNewStatus(status === 'present' ? 'absent' : 'present');
                          }}
                          className="rounded-lg border border-[var(--tt-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)] hover:bg-[#7855E9]/10 dark:bg-[#7855E9]/20 cursor-pointer"
                        >
                          Correct
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Month Calendar Section */}
      <div className="rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-6 shadow-xs space-y-6">
        {/* Month Navigator & KPI Counters */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--tt-border)] pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="rounded-lg p-1.5 border border-[var(--tt-border)] text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-main)] transition cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h3 className="text-base font-bold text-[var(--tt-text-primary)] w-44 text-center">{monthName}</h3>
            <button
              type="button"
              onClick={handleNextMonth}
              className="rounded-lg p-1.5 border border-[var(--tt-border)] text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-main)] transition cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Month Present / Absent Counts */}
          <div className="flex items-center gap-4 text-xs font-semibold">
            <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-xl border border-emerald-500/30/60">
              <CheckCircle2 className="h-4 w-4" />
              <span>{monthStats.presentCount} Days Present</span>
            </div>
            <div className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400 bg-rose-500/10 px-3 py-1.5 rounded-xl border border-rose-500/30/60">
              <XCircle className="h-4 w-4" />
              <span>{monthStats.absentCount} Days Absent</span>
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--tt-text-secondary)]">
          <div className="flex items-center gap-1.5">
            <div className="h-3 w-3 rounded-full bg-emerald-500" />
            <span>Present</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="h-3 w-3 rounded-full bg-rose-500" />
            <span>Absent</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="h-3 w-3 rounded-full bg-amber-400" />
            <span>Holiday</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="h-3 w-3 rounded-full bg-slate-300" />
            <span>Off Day (Sunday)</span>
          </div>
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-2">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d} className="text-center font-bold text-xs uppercase text-[var(--tt-text-secondary)] py-1">
              {d}
            </div>
          ))}

          {calendarDays.map((day, idx) => {
            if (!day) {
              return <div key={`empty-${idx}`} className="h-20 rounded-xl bg-[var(--tt-bg-main)]/50" />;
            }

            const recKey = `${effectiveMemberEmail}_${day.dateStr}`;
            const record = attendanceMap.get(recKey);
            const status = record?.status;

            let bgColor = 'bg-[var(--tt-bg-card)] border-[var(--tt-border)]';
            let badge = null;

            if (day.isFuture) {
              if (status === 'leave') {
                bgColor = 'bg-[#7855E9]/10 dark:bg-[#7855E9]/20/70 border-indigo-200 text-indigo-900';
                badge = <span className="text-[10px] font-bold text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)]">Approved Leave</span>;
              } else {
                bgColor = 'bg-[var(--tt-bg-main)]/30 border-[var(--tt-border)] text-slate-300';
              }
            } else if (day.isHoliday) {
              bgColor = 'bg-amber-500/10/70 border-amber-500/30 text-amber-900';
              badge = <span className="text-[10px] truncate block text-amber-600 dark:text-amber-400">{day.holidayName}</span>;
            } else if (!day.isWorking) {
              bgColor = 'bg-[var(--tt-bg-secondary)]/70 border-[var(--tt-border)] text-[var(--tt-text-secondary)]';
              badge = <span className="text-[10px] text-[var(--tt-text-secondary)]">Off Day</span>;
            } else if (status === 'present') {
              bgColor = 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900';
              badge = <span className="text-[10px] font-bold text-emerald-600">Present</span>;
            } else if (status === 'leave') {
              bgColor = 'bg-[#7855E9]/10 dark:bg-[#7855E9]/20/70 border-indigo-200 text-indigo-900';
              badge = <span className="text-[10px] font-bold text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)]">On Leave</span>;
            } else if (status === 'absent') {
              bgColor = 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-300';
              badge = <span className="text-[10px] font-bold text-rose-600">Absent</span>;
            } else if (day.isBeforeTracking) {
              bgColor = 'bg-[var(--tt-bg-main)] border-[var(--tt-border)] text-[var(--tt-text-secondary)]';
              badge = <span className="text-[10px] text-[var(--tt-text-secondary)]">Pre-tracking</span>;
            } else {
              bgColor = 'bg-[var(--tt-bg-card)] border-[var(--tt-border)]';
              badge = <span className="text-[10px] text-[var(--tt-text-secondary)]">Pending</span>;
            }

            return (
              <div
                key={day.dateStr}
                onClick={() => {
                  if (isAdmin) {
                    setCorrectionTarget({
                      email: effectiveMemberEmail,
                      userName: ALLOWED_GOOGLE_ACCOUNTS[effectiveMemberEmail]?.name || 'Member',
                      date: day.dateStr,
                      currentStatus: status === 'present' || status === 'absent' ? status : null,
                    });
                    setNewStatus(status === 'present' ? 'absent' : 'present');
                  }
                }}
                className={`h-20 p-2 rounded-xl border flex flex-col justify-between transition ${bgColor} ${
                  isAdmin ? 'cursor-pointer hover:shadow-xs hover:border-indigo-300' : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs">{day.dayNumber}</span>
                  {day.dateStr === todayIST && (
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" title="Today" />
                  )}
                </div>
                <div className="mt-1">{badge}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Admin Company Holidays Management Section */}
      {isAdmin && (
        <div className="rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--tt-border)] pb-4">
            <div>
              <h3 className="text-base font-semibold text-[var(--tt-text-primary)]">Company Holidays</h3>
              <p className="text-xs text-[var(--tt-text-secondary)]">Days configured as holidays are automatically skipped by the absentee job.</p>
            </div>
            <button
              type="button"
              onClick={() => setIsHolidayModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Holiday</span>
            </button>
          </div>

          {holidays.length === 0 ? (
            <p className="text-xs text-[var(--tt-text-secondary)] py-3">No company holidays scheduled.</p>
          ) : (
            <div className="divide-y divide-[var(--tt-border)]">
              {holidays.map((h) => (
                <div key={h.date} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-[var(--tt-text-primary)]">{h.name}</span>
                    <span className="text-[var(--tt-text-secondary)] ml-3 font-mono">{h.date}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteHoliday(h.date)}
                    className="p-1 text-[var(--tt-text-secondary)] hover:text-rose-600 transition cursor-pointer"
                    title="Remove Holiday"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Admin Attendance Correction Dialog */}
      {correctionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-6 shadow-xl">
            <h3 className="text-base font-semibold text-[var(--tt-text-primary)]">Admin Attendance Override</h3>
            <p className="mt-1 text-xs text-[var(--tt-text-secondary)]">
              Update attendance status for <span className="font-semibold text-[var(--tt-text-primary)]">{correctionTarget.userName}</span> on{' '}
              <span className="font-semibold text-[var(--tt-text-primary)]">{correctionTarget.date}</span>. An immutable audit record will be logged.
            </p>

            <div className="mt-4 space-y-3">
              <label className="block text-xs font-semibold uppercase text-[var(--tt-text-secondary)]">Select Status</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setNewStatus('present')}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                    newStatus === 'present'
                      ? 'bg-emerald-500/10 border-emerald-300 text-emerald-600 dark:text-emerald-300'
                      : 'border-[var(--tt-border)] text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-main)]'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Present</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewStatus('absent')}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                    newStatus === 'absent'
                      ? 'bg-rose-500/10 border-rose-300 text-rose-600 dark:text-rose-300'
                      : 'border-[var(--tt-border)] text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-main)]'
                  }`}
                >
                  <XCircle className="h-4 w-4" />
                  <span>Absent</span>
                </button>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3 border-t border-[var(--tt-border)] pt-4">
              <button
                type="button"
                onClick={() => setCorrectionTarget(null)}
                disabled={correcting}
                className="rounded-xl border border-[var(--tt-border)] px-4 py-2 text-xs font-semibold text-[var(--tt-text-primary)] hover:bg-[var(--tt-bg-main)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCorrection}
                disabled={correcting}
                className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer disabled:opacity-50"
              >
                {correcting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <span>Confirm Override</span>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Holiday Modal */}
      {isHolidayModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-6 shadow-xl">
            <h3 className="text-base font-semibold text-[var(--tt-text-primary)]">Add Company Holiday</h3>
            <form onSubmit={handleAddHoliday} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold uppercase text-[var(--tt-text-secondary)]">Date (YYYY-MM-DD)</label>
                <input
                  type="date"
                  required
                  value={newHolidayDate}
                  onChange={(e) => setNewHolidayDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--tt-border)] px-3 py-2 text-sm text-[var(--tt-text-primary)] focus:outline-none focus:ring-1 focus:ring-indigo-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[var(--tt-text-secondary)]">Holiday Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Independence Day"
                  value={newHolidayName}
                  onChange={(e) => setNewHolidayName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--tt-border)] px-3 py-2 text-sm text-[var(--tt-text-primary)] focus:outline-none focus:ring-1 focus:ring-indigo-600"
                />
              </div>

              <div className="mt-5 flex items-center justify-end gap-2 border-t border-[var(--tt-border)] pt-3">
                <button
                  type="button"
                  onClick={() => setIsHolidayModalOpen(false)}
                  className="rounded-xl border border-[var(--tt-border)] px-3 py-1.5 text-xs font-medium text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-main)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingHoliday}
                  className="rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer disabled:opacity-50"
                >
                  {savingHoliday ? 'Saving...' : 'Save Holiday'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
