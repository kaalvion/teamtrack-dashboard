import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../firebase/AuthContext';
import {
  callApplyLeave,
  callCancelLeave,
  callAdminReviewLeave,
  subscribeToLeaves,
} from '../firebase/leaves';
import {
  subscribeToAttendance,
  subscribeToCompanyHolidays,
} from '../firebase/attendance';
import {
  AttendanceDocument,
  CompanyHolidayDocument,
  LeaveDocument,
  LeaveStatus,
} from '../firebase/firebase';
import { ATTENDANCE_CONFIG } from '../config/attendance';
import { getISTDateString, isWorkingDayIST } from '../utils/pureDateUtils';
import { computeMonthlyUsage, MONTHLY_ALLOWANCE_LIMIT } from '../utils/leaveUtils';
import { useToast } from '../components/ToastContext';
import {
  CalendarOff,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Ban,
  Loader2,
  Send,
  ShieldCheck,
} from 'lucide-react';

export const LeavesPage: React.FC = () => {
  const { currentUser, userProfile } = useAuth();
  const { showToast } = useToast();

  const isAdmin = userProfile?.role === 'admin';
  const currentUserEmail = (currentUser?.email || '').toLowerCase().trim();
  const todayIST = getISTDateString();
  const currentMonth = todayIST.slice(0, 7); // YYYY-MM

  // Compute tomorrow in IST for date input min
  const tomorrowIST = useMemo(() => {
    const [y, m, d] = todayIST.split('-').map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1, 12, 0, 0));
    return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(
      next.getUTCDate()
    ).padStart(2, '0')}`;
  }, [todayIST]);

  const [leaves, setLeaves] = useState<LeaveDocument[]>([]);
  const [attendance, setAttendance] = useState<AttendanceDocument[]>([]);
  const [holidays, setHolidays] = useState<CompanyHolidayDocument[]>([]);
  const [loading, setLoading] = useState(true);

  // Member application form state
  const [leaveDate, setLeaveDate] = useState(tomorrowIST);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Action loading state (for cancel / approve / reject)
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Admin filter state
  const [statusFilter, setStatusFilter] = useState<'all' | LeaveStatus>('all');

  useEffect(() => {
    if (!currentUserEmail) return;
    setLoading(true);
    const unsub = subscribeToLeaves(
      { userEmail: currentUserEmail, isAdmin },
      (list) => {
        setLeaves(list);
        setLoading(false);
      },
      (err) => {
        showToast(err.message || 'Failed to load leave applications.', 'error');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [currentUserEmail, isAdmin, showToast]);

  useEffect(() => {
    if (!currentUserEmail) return;
    const unsub = subscribeToAttendance(
      { userEmail: currentUserEmail, isAdmin },
      (records) => setAttendance(records)
    );
    return () => unsub();
  }, [currentUserEmail, isAdmin]);

  useEffect(() => {
    const unsub = subscribeToCompanyHolidays((list) => setHolidays(list));
    return () => unsub();
  }, []);

  const holidayMap = useMemo(() => {
    const map = new Map<string, string>();
    holidays.forEach((h) => map.set(h.date, h.name));
    return map;
  }, [holidays]);

  const holidayDatesSet = useMemo(() => new Set(holidays.map((h) => h.date)), [holidays]);

  // Member's own monthly usage
  const myUsage = useMemo(() => {
    const myLeaves = leaves.filter((l) => l.userEmail.toLowerCase() === currentUserEmail);
    const myAtt = attendance.filter((a) => a.userEmail.toLowerCase() === currentUserEmail);
    return computeMonthlyUsage({
      month: currentMonth,
      leaves: myLeaves,
      attendance: myAtt,
      holidayDates: holidayDatesSet,
      workingDays: ATTENDANCE_CONFIG.WORKING_DAYS,
    });
  }, [leaves, attendance, currentUserEmail, currentMonth, holidayDatesSet]);

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!leaveDate || !/^\d{4}-\d{2}-\d{2}$/.test(leaveDate)) {
      setFormError('Please select a valid leave date.');
      return;
    }

    if (leaveDate <= todayIST) {
      setFormError('Leave can only be applied for future dates (after today).');
      return;
    }

    if (!isWorkingDayIST(leaveDate, ATTENDANCE_CONFIG.WORKING_DAYS)) {
      setFormError('Cannot apply for leave on a Sunday (non-working day).');
      return;
    }

    if (holidayMap.has(leaveDate)) {
      setFormError(`Cannot apply for leave on a company holiday (${holidayMap.get(leaveDate)}).`);
      return;
    }

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 3 || trimmedReason.length > 500) {
      setFormError('Please enter a reason between 3 and 500 characters.');
      return;
    }

    // Check local duplicate active leave
    const existing = leaves.find(
      (l) =>
        l.userEmail.toLowerCase() === currentUserEmail &&
        l.date === leaveDate &&
        (l.status === 'pending' || l.status === 'approved')
    );
    if (existing) {
      setFormError(`You already have a ${existing.status} leave application for ${leaveDate}.`);
      return;
    }

    try {
      setSubmitting(true);
      await callApplyLeave({ date: leaveDate, reason: trimmedReason });
      showToast(`Leave application submitted for ${leaveDate}.`, 'success');
      setReason('');
    } catch (err: any) {
      const msg = err?.message || 'Failed to submit leave application.';
      setFormError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelLeave = async (leave: LeaveDocument) => {
    const leaveId = leave.id || `${leave.userEmail}_${leave.date}`;
    try {
      setActionLoadingId(leaveId);
      await callCancelLeave({ leaveId });
      showToast(`Leave application for ${leave.date} cancelled.`, 'info');
    } catch (err: any) {
      showToast(err?.message || 'Failed to cancel leave application.', 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAdminReview = async (
    leave: LeaveDocument,
    decision: 'approved' | 'rejected'
  ) => {
    const leaveId = leave.id || `${leave.userEmail}_${leave.date}`;
    try {
      setActionLoadingId(leaveId);
      const res = await callAdminReviewLeave({ leaveId, decision });
      if (decision === 'approved') {
        if (res.lockedAccount) {
          showToast(
            `Leave approved. ${leave.userName} reached 3 counted days and is now locked for 7 days.`,
            'info'
          );
        } else {
          showToast(`Leave approved for ${leave.userName} (${leave.date}).`, 'success');
        }
      } else {
        showToast(`Leave rejected for ${leave.userName} (${leave.date}).`, 'info');
      }
    } catch (err: any) {
      showToast(err?.message || `Failed to ${decision} leave.`, 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const filteredLeaves = useMemo(() => {
    if (statusFilter === 'all') return leaves;
    return leaves.filter((l) => l.status === statusFilter);
  }, [leaves, statusFilter]);

  const statusBadge = (status: LeaveStatus) => {
    switch (status) {
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-200">
            <CheckCircle2 className="h-3 w-3" />
            Approved
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2.5 py-0.5 text-xs font-semibold text-rose-600 dark:text-rose-400 ring-1 ring-rose-200">
            <XCircle className="h-3 w-3" />
            Rejected
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--tt-bg-secondary)] px-2.5 py-0.5 text-xs font-medium text-[var(--tt-text-secondary)] ring-1 ring-slate-200">
            <Ban className="h-3 w-3" />
            Cancelled
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-400 ring-1 ring-amber-200">
            <Clock className="h-3 w-3" />
            Pending
          </span>
        );
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--tt-border)] pb-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#7855E9]/10 dark:bg-[#7855E9]/20 px-2.5 py-1 text-xs font-semibold text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)] ring-1 ring-indigo-500/20">
              <CalendarOff className="h-3.5 w-3.5" />
              Leave Management
            </span>
            {isAdmin && (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20">
                <ShieldCheck className="h-3.5 w-3.5" />
                Admin Approval Mode
              </span>
            )}
          </div>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-[var(--tt-text-primary)]">
            {isAdmin ? 'Team Leave Requests & Approvals' : 'Leave Applications'}
          </h2>
          <p className="mt-1 text-sm text-[var(--tt-text-secondary)]">
            {isAdmin
              ? 'Review, approve, or reject member leave requests. Approved leaves count toward monthly limits.'
              : 'Apply for leave on future working days and track your monthly allowance.'}
          </p>
        </div>

        {/* Monthly Usage Pill (shown for members) */}
        {!isAdmin && (
          <div
            className={`rounded-2xl border px-4 py-3 text-sm font-semibold shadow-2xs ${
              myUsage.countedDays >= MONTHLY_ALLOWANCE_LIMIT
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                : 'border-indigo-200 bg-[#7855E9]/10 dark:bg-[#7855E9]/20/70 text-indigo-900'
            }`}
          >
            <div>
              Monthly Leave/Absence Usage: {myUsage.countedDays}/{MONTHLY_ALLOWANCE_LIMIT}
            </div>
            <div className="text-[11px] font-normal opacity-80 mt-0.5">
              {myUsage.approvedLeaveCount} approved leave(s) • {myUsage.absentCount} absent day(s) in {currentMonth}
            </div>
          </div>
        )}
      </div>

      {/* Warning when member reaches 2/2 limit */}
      {!isAdmin && myUsage.countedDays >= MONTHLY_ALLOWANCE_LIMIT && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-300 bg-rose-500/10 p-4 text-sm text-rose-600 dark:text-rose-300 shadow-2xs">
          <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
          <div>
            <p className="font-semibold">Monthly Allowance Limit Reached</p>
            <p className="text-xs text-rose-600 dark:text-rose-300 mt-0.5">
              Warning: You have reached your monthly limit. One more leave or absence will lock your account for 7 days.
            </p>
          </div>
        </div>
      )}

      {/* Member Leave Application Form */}
      {!isAdmin && (
        <div className="rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-6 shadow-xs">
          <div className="flex items-center gap-2.5 border-b border-[var(--tt-border)] pb-4 mb-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7855E9]/10 dark:bg-[#7855E9]/20 text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)]">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[var(--tt-text-primary)]">Apply for Leave</h3>
              <p className="text-xs text-[var(--tt-text-secondary)]">
                Select a future working day (Monday–Saturday, excluding company holidays).
              </p>
            </div>
          </div>

          {formError && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleApplyLeave} className="grid grid-cols-1 gap-4 sm:grid-cols-12 items-start">
            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--tt-text-primary)]">
                Leave Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                min={tomorrowIST}
                disabled={submitting}
                value={leaveDate}
                onChange={(e) => setLeaveDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[var(--tt-border)] px-3 py-2 text-sm text-[var(--tt-text-primary)] focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600 disabled:bg-[var(--tt-bg-main)]"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--tt-text-primary)]">
                Reason <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={500}
                disabled={submitting}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Brief reason for your leave request..."
                className="mt-1.5 w-full rounded-xl border border-[var(--tt-border)] px-3 py-2 text-sm text-[var(--tt-text-primary)] placeholder:text-[var(--tt-text-secondary)] focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600 disabled:bg-[var(--tt-bg-main)]"
              />
            </div>

            <div className="sm:col-span-2 sm:pt-6">
              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-500 transition cursor-pointer disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    <span>Apply</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Leave Applications Table (History for Members, Approval Queue for Admin) */}
      <div className="overflow-hidden rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between p-4 sm:px-6 border-b border-[var(--tt-border)]">
          <h3 className="text-base font-semibold text-[var(--tt-text-primary)]">
            {isAdmin ? `All Leave Applications (${filteredLeaves.length})` : `Your Leave History (${filteredLeaves.length})`}
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'pending', 'approved', 'rejected', 'cancelled'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition cursor-pointer ${
                  statusFilter === st
                    ? 'bg-indigo-600 text-white'
                    : 'bg-[var(--tt-bg-secondary)] text-[var(--tt-text-secondary)] hover:bg-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-[var(--tt-text-secondary)] flex items-center justify-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading leave records...</span>
          </div>
        ) : filteredLeaves.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--tt-text-secondary)]">
            No leave applications found matching this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--tt-bg-main)] text-[var(--tt-text-secondary)] font-semibold border-b border-[var(--tt-border)]">
                <tr>
                  {isAdmin && <th className="py-3 px-4">Member</th>}
                  {isAdmin && <th className="py-3 px-4">Email</th>}
                  <th className="py-3 px-4">Leave Date</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--tt-border)] text-[var(--tt-text-primary)]">
                {filteredLeaves.map((leave) => {
                  const leaveId = leave.id || `${leave.userEmail}_${leave.date}`;
                  const isBusy = actionLoadingId === leaveId;
                  const canMemberCancel =
                    !isAdmin &&
                    leave.userEmail.toLowerCase() === currentUserEmail &&
                    (leave.status === 'pending' || leave.status === 'approved') &&
                    leave.date > todayIST;

                  const canAdminReview = isAdmin && leave.status === 'pending';

                  return (
                    <tr key={leaveId} className="hover:bg-[var(--tt-bg-main)]/50">
                      {isAdmin && <td className="py-3 px-4 font-semibold text-[var(--tt-text-primary)]">{leave.userName}</td>}
                      {isAdmin && <td className="py-3 px-4 font-mono text-[var(--tt-text-secondary)]">{leave.userEmail}</td>}
                      <td className="py-3 px-4 font-mono font-medium text-[var(--tt-text-primary)]">{leave.date}</td>
                      <td className="py-3 px-4 max-w-md">{leave.reason}</td>
                      <td className="py-3 px-4">{statusBadge(leave.status)}</td>
                      <td className="py-3 px-4 text-right">
                        {canAdminReview && (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAdminReview(leave, 'approved')}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 transition cursor-pointer disabled:opacity-50"
                            >
                              {isBusy ? '...' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAdminReview(leave, 'rejected')}
                              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100 transition cursor-pointer disabled:opacity-50"
                            >
                              {isBusy ? '...' : 'Reject'}
                            </button>
                          </div>
                        )}

                        {canMemberCancel && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleCancelLeave(leave)}
                            className="rounded-lg border border-[var(--tt-border)] bg-[var(--tt-bg-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--tt-text-secondary)] hover:bg-rose-500/10 hover:text-rose-600 hover:border-rose-500/30 transition cursor-pointer disabled:opacity-50"
                          >
                            {isBusy ? 'Cancelling...' : 'Cancel'}
                          </button>
                        )}

                        {!canAdminReview && !canMemberCancel && (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
