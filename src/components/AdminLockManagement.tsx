import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldAlert,
  Lock,
  Unlock,
  CheckCircle2,
  Loader2,
  History,
  X,
} from 'lucide-react';
import { ALLOWED_GOOGLE_ACCOUNTS, getInitials, getMemberColors } from '../utils/teamConstants';
import {
  AccountLockDocument,
  AttendanceDocument,
  CompanyHolidayDocument,
  LeaveDocument,
} from '../firebase/firebase';
import {
  callAdminUnlockMember,
  subscribeToAllAccountLocks,
  subscribeToLeaves,
} from '../firebase/leaves';
import {
  subscribeToAttendance,
  subscribeToCompanyHolidays,
} from '../firebase/attendance';
import { ATTENDANCE_CONFIG } from '../config/attendance';
import { getISTDateString } from '../utils/pureDateUtils';
import {
  computeMonthlyUsage,
  isAccountCurrentlyLocked,
  MONTHLY_ALLOWANCE_LIMIT,
} from '../utils/leaveUtils';
import { toDateObject, formatDateTime } from '../utils/dateUtils';
import { useToast } from './ToastContext';

export const AdminLockManagement: React.FC<{ adminEmail: string }> = ({ adminEmail }) => {
  const { showToast } = useToast();
  const todayIST = getISTDateString();
  const currentMonth = todayIST.slice(0, 7);

  const [locks, setLocks] = useState<AccountLockDocument[]>([]);
  const [leaves, setLeaves] = useState<LeaveDocument[]>([]);
  const [attendance, setAttendance] = useState<AttendanceDocument[]>([]);
  const [holidays, setHolidays] = useState<CompanyHolidayDocument[]>([]);

  const [unlockTarget, setUnlockTarget] = useState<{ email: string; name: string } | null>(null);
  const [unlockReason, setUnlockReason] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  useEffect(() => {
    const unsubLocks = subscribeToAllAccountLocks(setLocks);
    const unsubLeaves = subscribeToLeaves({ userEmail: adminEmail, isAdmin: true }, setLeaves);
    const unsubAtt = subscribeToAttendance({ userEmail: adminEmail, isAdmin: true }, setAttendance);
    const unsubHol = subscribeToCompanyHolidays(setHolidays);

    return () => {
      unsubLocks();
      unsubLeaves();
      unsubAtt();
      unsubHol();
    };
  }, [adminEmail]);

  const holidayDatesSet = useMemo(() => new Set(holidays.map((h) => h.date)), [holidays]);

  const lockMap = useMemo(() => {
    const map = new Map<string, AccountLockDocument>();
    locks.forEach((l) => map.set((l.userEmail || l.id || '').toLowerCase(), l));
    return map;
  }, [locks]);

  const memberRows = useMemo(() => {
    return Object.entries(ALLOWED_GOOGLE_ACCOUNTS).map(([email, info]) => {
      const userLeaves = leaves.filter((l) => l.userEmail.toLowerCase() === email);
      const userAtt = attendance.filter((a) => a.userEmail.toLowerCase() === email);
      const usage = computeMonthlyUsage({
        month: currentMonth,
        leaves: userLeaves,
        attendance: userAtt,
        holidayDates: holidayDatesSet,
        workingDays: ATTENDANCE_CONFIG.WORKING_DAYS,
      });

      const lockDoc = lockMap.get(email) || null;
      const activeLock = info.role !== 'admin' && isAccountCurrentlyLocked(lockDoc);
      const historyCount = Array.isArray(lockDoc?.lockHistory) ? lockDoc!.lockHistory!.length : 0;

      return {
        email,
        name: info.name,
        role: info.role,
        usage,
        lockDoc,
        activeLock,
        historyCount,
      };
    });
  }, [leaves, attendance, currentMonth, holidayDatesSet, lockMap]);

  // Flatten all lock history entries across all members for audit visibility
  const allLockHistory = useMemo(() => {
    const entries: Array<{
      email: string;
      name: string;
      lockStartDate: string;
      lockExpiresAt: any;
      lockReason: string;
      triggeredCountedDays: number;
      unlockedByEmail?: string | null;
      unlockedAt?: any;
      unlockReason?: string | null;
    }> = [];

    locks.forEach((l) => {
      const hist = Array.isArray(l.lockHistory) ? l.lockHistory : [];
      hist.forEach((h) => {
        entries.push({
          email: l.userEmail,
          name: l.userName,
          lockStartDate: h.lockStartDate,
          lockExpiresAt: h.lockExpiresAt,
          lockReason: h.lockReason,
          triggeredCountedDays: h.triggeredCountedDays,
          unlockedByEmail: h.unlockedByEmail,
          unlockedAt: h.unlockedAt,
          unlockReason: h.unlockReason,
        });
      });
    });

    entries.sort((a, b) => (b.lockStartDate > a.lockStartDate ? 1 : -1));
    return entries;
  }, [locks]);

  const handleConfirmUnlock = async () => {
    if (!unlockTarget) return;
    try {
      setUnlocking(true);
      await callAdminUnlockMember({
        targetEmail: unlockTarget.email,
        unlockReason: unlockReason.trim() || 'Unlocked by admin',
      });
      showToast(`${unlockTarget.name}'s account has been unlocked.`, 'success');
      setUnlockTarget(null);
      setUnlockReason('');
    } catch (err: any) {
      showToast(err?.message || 'Failed to unlock member.', 'error');
    } finally {
      setUnlocking(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 p-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Admin Lock Management ({currentMonth})
              </h3>
              <p className="text-xs text-slate-500">
                Monthly leave/absence allowance (2/month) and 7-day automatic lock status.
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Member</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Counted Days</th>
                <th className="py-3 px-4">Approved Leaves</th>
                <th className="py-3 px-4">Absent Days</th>
                <th className="py-3 px-4">Lock Status</th>
                <th className="py-3 px-4">Lock Expiry</th>
                <th className="py-3 px-4">Past Locks</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {memberRows.map((row) => {
                const colors = getMemberColors(row.name);
                const initials = getInitials(row.name);
                const expiryObj = toDateObject(row.lockDoc?.lockExpiresAt);

                return (
                  <tr key={row.email} className="hover:bg-slate-50/50">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold ring-1 ${colors.bg} ${colors.text} ${colors.ring}`}
                        >
                          {initials}
                        </div>
                        <span className="font-semibold text-slate-900">{row.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500">{row.email}</td>
                    <td className="py-3 px-4 font-semibold">
                      <span
                        className={
                          row.usage.countedDays >= MONTHLY_ALLOWANCE_LIMIT
                            ? 'text-rose-600'
                            : 'text-slate-900'
                        }
                      >
                        {row.usage.countedDays}/{MONTHLY_ALLOWANCE_LIMIT}
                      </span>
                    </td>
                    <td className="py-3 px-4">{row.usage.approvedLeaveCount}</td>
                    <td className="py-3 px-4">{row.usage.absentCount}</td>
                    <td className="py-3 px-4">
                      {row.role === 'admin' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700">
                          Admin (Exempt)
                        </span>
                      ) : row.activeLock ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200">
                          <Lock className="h-3 w-3" />
                          Locked
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          Active
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {row.activeLock && expiryObj ? formatDateTime(expiryObj) : '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-500">{row.historyCount}</td>
                    <td className="py-3 px-4 text-right">
                      {row.activeLock ? (
                        <button
                          type="button"
                          onClick={() => setUnlockTarget({ email: row.email, name: row.name })}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-500 transition cursor-pointer shadow-2xs"
                        >
                          <Unlock className="h-3 w-3" />
                          <span>Unlock Now</span>
                        </button>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Previous Lock History */}
        {allLockHistory.length > 0 && (
          <div className="border-t border-slate-100 bg-slate-50/40 p-4 sm:px-6">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-3">
              <History className="h-3.5 w-3.5 text-slate-500" />
              <span>Previous & Active Lock History</span>
            </div>
            <div className="space-y-2">
              {allLockHistory.map((entry, idx) => (
                <div
                  key={`${entry.email}-${entry.lockStartDate}-${idx}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-900">{entry.name}</span>
                    <span className="text-slate-400 mx-1.5">•</span>
                    <span className="font-mono text-slate-500">{entry.lockStartDate}</span>
                    <p className="text-slate-600 mt-0.5">{entry.lockReason}</p>
                  </div>
                  <div className="text-[11px] text-slate-500 sm:text-right shrink-0">
                    {entry.unlockedAt ? (
                      <span className="text-emerald-700 font-medium">
                        Unlocked by {entry.unlockedByEmail} ({formatDateTime(entry.unlockedAt)})
                        {entry.unlockReason ? ` — "${entry.unlockReason}"` : ''}
                      </span>
                    ) : (
                      <span className="text-rose-600 font-medium">
                        Expires: {formatDateTime(entry.lockExpiresAt)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Unlock Confirmation Modal */}
      {unlockTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="text-base font-semibold text-slate-900">Unlock Member Account</h4>
              <button
                type="button"
                onClick={() => setUnlockTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-xs text-slate-600">
              You are about to manually lift the 7-day lock for{' '}
              <span className="font-semibold text-slate-900">{unlockTarget.name}</span> ({unlockTarget.email}). This action will be recorded in `auditLogs`.
            </p>

            <div className="mt-4">
              <label className="block text-xs font-semibold uppercase text-slate-600">
                Reason (Optional)
              </label>
              <input
                type="text"
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
                placeholder="e.g., Medical emergency exception"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
              />
            </div>

            <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setUnlockTarget(null)}
                disabled={unlocking}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmUnlock}
                disabled={unlocking}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500 cursor-pointer disabled:opacity-50"
              >
                {unlocking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Unlock className="h-3.5 w-3.5" />}
                <span>Unlock Now</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
