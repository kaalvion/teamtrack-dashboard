import React, { useEffect, useState } from 'react';
import { Lock, LogOut, Calendar, Clock, AlertOctagon } from 'lucide-react';
import { useAuth } from '../firebase/AuthContext';
import { formatRemainingLockTime } from '../utils/leaveUtils';
import { toDateObject } from '../utils/dateUtils';

export const LockedAccountScreen: React.FC = () => {
  const { accountLock, currentUser, userProfile, logout } = useAuth();
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Refresh countdown every 30 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  const expiresDate = toDateObject(accountLock?.lockExpiresAt);
  const startDate = toDateObject(accountLock?.lockStartDate || accountLock?.lockStartedAt);

  const formattedUnlockDate = expiresDate
    ? expiresDate.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Kolkata',
      })
    : 'N/A';

  const formattedStartDate = startDate
    ? startDate.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Kolkata',
      })
    : accountLock?.lockStartDate || 'N/A';

  const remaining = formatRemainingLockTime(accountLock?.lockExpiresAt, nowMs);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--tt-bg-main)] px-4 py-12 sm:px-6 lg:px-8">
      <div className="tt-card w-full max-w-lg border-rose-500/30 p-8 sm:p-10 space-y-6">
        {/* Icon & Heading */}
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-500 ring-4 ring-rose-500/10">
            <Lock className="h-7 w-7" />
          </div>
          <h2 className="mt-5 text-2xl font-bold tracking-tight text-[var(--tt-text-primary)]">
            Your account is temporarily locked.
          </h2>
          <p className="mt-2 text-sm text-[var(--tt-text-secondary)]">
            Signed in as <span className="font-medium text-[var(--tt-text-primary)]">{userProfile?.name || currentUser?.email}</span>
          </p>
        </div>

        {/* Highlighted Unlock & Countdown Banner */}
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-center space-y-1.5">
          <p className="text-sm font-semibold text-rose-600 dark:text-rose-400 dark:text-rose-300">
            Your account is locked until {formattedUnlockDate}.
          </p>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
            <Clock className="h-3.5 w-3.5" />
            <span>Remaining time: {remaining.text}</span>
          </div>
        </div>

        {/* Details Grid */}
        <div className="space-y-3 rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-main)] p-4 text-xs">
          <div className="flex items-start gap-2.5">
            <AlertOctagon className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-[var(--tt-text-primary)] block">Lock Reason</span>
              <p className="text-[var(--tt-text-secondary)] mt-0.5">
                {accountLock?.lockReason || 'Exceeded monthly allowance of 2 leave/absent days.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-[var(--tt-border)] pt-3">
            <div className="flex items-start gap-2">
              <Calendar className="h-4 w-4 text-[var(--tt-text-secondary)] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-[var(--tt-text-primary)] block">Lock Start Date</span>
                <span className="text-[var(--tt-text-secondary)]">{formattedStartDate}</span>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Calendar className="h-4 w-4 text-[var(--tt-text-secondary)] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-[var(--tt-text-primary)] block">Unlock Date</span>
                <span className="text-[var(--tt-text-secondary)]">{formattedUnlockDate}</span>
              </div>
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-[var(--tt-text-secondary)]">
          Access to Dashboard, Tasks, History, Daily Updates, Attendance, and Leave Management is suspended until the lock expires or is lifted by an administrator.
        </p>

        {/* Sign Out Action */}
        <div className="pt-2">
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] px-4 py-2.5 text-sm font-semibold text-[var(--tt-text-primary)] shadow-2xs hover:bg-[var(--tt-bg-main)] transition cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
};
