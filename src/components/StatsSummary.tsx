import React from 'react';
import { CheckSquare, Clock, AlertCircle, CheckCircle2 } from 'lucide-react';

interface StatsProps {
  total: number;
  pending: number;
  inProgress: number;
  completed: number;
}

export const StatsSummary: React.FC<StatsProps> = ({
  total,
  pending,
  inProgress,
  completed,
}) => {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {/* Total Tasks */}
      <div className="tt-card tt-card-glow p-5 transition hover:border-[var(--tt-accent-primary)]/40">
        <div className="flex items-center justify-between">
          <span className="text-xs sm:text-sm font-medium text-[var(--tt-text-secondary)]">Total Tasks</span>
          <div className="rounded-full border border-[var(--tt-border)] bg-[var(--tt-bg-main)] p-2 text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)]">
            <CheckSquare className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--tt-text-primary)]">{total}</p>
        <p className="mt-1 text-[11px] sm:text-xs text-[var(--tt-text-secondary)]">All registered tasks</p>
      </div>

      {/* Pending */}
      <div className="tt-card p-5 transition hover:border-[var(--tt-accent-primary)]/40">
        <div className="flex items-center justify-between">
          <span className="text-xs sm:text-sm font-medium text-[var(--tt-text-secondary)]">Pending</span>
          <div className="rounded-full border border-[var(--tt-border)] bg-[var(--tt-bg-main)] p-2 text-amber-500">
            <Clock className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--tt-text-primary)]">{pending}</p>
        <p className="mt-1 text-[11px] sm:text-xs text-[var(--tt-text-secondary)]">Awaiting start</p>
      </div>

      {/* In-Progress */}
      <div className="tt-card p-5 transition hover:border-[var(--tt-accent-primary)]/40">
        <div className="flex items-center justify-between">
          <span className="text-xs sm:text-sm font-medium text-[var(--tt-text-secondary)]">In-Progress</span>
          <div className="rounded-full border border-[var(--tt-border)] bg-[var(--tt-bg-main)] p-2 text-blue-500">
            <AlertCircle className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-blue-600 dark:text-blue-400">{inProgress}</p>
        <p className="mt-1 text-[11px] sm:text-xs text-[var(--tt-text-secondary)]">Currently active</p>
      </div>

      {/* Completed */}
      <div className="tt-card p-5 transition hover:border-[var(--tt-accent-primary)]/40">
        <div className="flex items-center justify-between">
          <span className="text-xs sm:text-sm font-medium text-[var(--tt-text-secondary)]">Completed</span>
          <div className="rounded-full border border-[var(--tt-border)] bg-[var(--tt-bg-main)] p-2 text-emerald-500">
            <CheckCircle2 className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">{completed}</p>
        <p className="mt-1 text-[11px] sm:text-xs text-[var(--tt-text-secondary)]">Finished tasks</p>
      </div>
    </div>
  );
};

