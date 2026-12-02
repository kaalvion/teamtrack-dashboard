import React from 'react';
import { DailyAttendancePoint, MemberAnalyticsRow } from '../utils/analyticsUtils';

interface AnalyticsChartsProps {
  rows: MemberAnalyticsRow[];
  trend: DailyAttendancePoint[];
  taskStatusCounts: { pending: number; inProgress: number; completed: number };
}

export const AnalyticsCharts: React.FC<AnalyticsChartsProps> = ({
  rows,
  trend,
  taskStatusCounts,
}) => {
  const maxLeaves = Math.max(1, ...rows.map((r) => r.leavesUsed));
  const maxTasksDone = Math.max(1, ...rows.map((r) => r.tasksCompleted));

  const totalTasks =
    taskStatusCounts.pending + taskStatusCounts.inProgress + taskStatusCounts.completed;

  const pct = (val: number) => (totalTasks > 0 ? Math.round((val / totalTasks) * 100) : 0);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Chart A: Leaves Per Member */}
      <div className="rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-[var(--tt-text-primary)]">Leaves Per Member</h3>
        <p className="text-xs text-[var(--tt-text-secondary)] mt-0.5">Approved leaves used in selected period</p>

        {rows.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--tt-text-secondary)]">No member data available.</div>
        ) : (
          <div className="mt-4 space-y-3">
            {rows.map((r) => {
              const widthPct = Math.round((r.leavesUsed / maxLeaves) * 100);
              return (
                <div key={r.email} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[var(--tt-text-primary)]">{r.name}</span>
                    <span className="font-semibold text-[var(--tt-text-primary)]">{r.leavesUsed}</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[var(--tt-bg-secondary)] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        r.isAtRisk ? 'bg-rose-500' : 'bg-amber-500'
                      }`}
                      style={{ width: `${widthPct}%` }}
                      title={`${r.name}: ${r.leavesUsed} approved leave(s)`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Chart B: Tasks Done Per Member */}
      <div className="rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-[var(--tt-text-primary)]">Tasks Done Per Member</h3>
        <p className="text-xs text-[var(--tt-text-secondary)] mt-0.5">Completed tasks in selected period</p>

        {rows.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--tt-text-secondary)]">No task data available.</div>
        ) : (
          <div className="mt-4 space-y-3">
            {rows.map((r) => {
              const widthPct = Math.round((r.tasksCompleted / maxTasksDone) * 100);
              return (
                <div key={r.email} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[var(--tt-text-primary)]">{r.name}</span>
                    <span className="font-semibold text-[var(--tt-text-primary)]">{r.tasksCompleted}</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[var(--tt-bg-secondary)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all"
                      style={{ width: `${widthPct}%` }}
                      title={`${r.name}: ${r.tasksCompleted} completed`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Chart C: Attendance Trend */}
      <div className="rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[var(--tt-text-primary)]">Attendance Trend</h3>
            <p className="text-xs text-[var(--tt-text-secondary)] mt-0.5">Daily present vs. absent team counts</p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-[var(--tt-text-secondary)]">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Present
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400" /> Absent
            </span>
          </div>
        </div>

        {trend.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--tt-text-secondary)]">
            No working days in selected range.
          </div>
        ) : (
          <div className="mt-4 flex items-end gap-1 h-36 overflow-x-auto pb-1">
            {trend.map((pt) => {
              const total = Math.max(1, pt.present + pt.absent + pt.leave);
              const presentH = Math.round((pt.present / total) * 100);
              const absentH = Math.round((pt.absent / total) * 100);

              return (
                <div
                  key={pt.date}
                  className="flex-1 min-w-3 flex flex-col items-center justify-end h-full group"
                  title={`${pt.date}: ${pt.present} present, ${pt.absent} absent, ${pt.leave} leave`}
                >
                  <div className="w-full max-w-5 flex flex-col justify-end h-28 rounded-t overflow-hidden bg-[var(--tt-bg-secondary)]">
                    {absentH > 0 && (
                      <div className="w-full bg-rose-400" style={{ height: `${absentH}%` }} />
                    )}
                    {presentH > 0 && (
                      <div className="w-full bg-emerald-500" style={{ height: `${presentH}%` }} />
                    )}
                  </div>
                  <span className="text-[9px] text-[var(--tt-text-secondary)] mt-1 truncate max-w-full">
                    {pt.date.slice(8)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Chart D: Task Status Split */}
      <div className="rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-[var(--tt-text-primary)]">Task Status Split</h3>
        <p className="text-xs text-[var(--tt-text-secondary)] mt-0.5">Distribution across active team tasks</p>

        {totalTasks === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--tt-text-secondary)]">No tasks in selected range.</div>
        ) : (
          <div className="mt-5 space-y-4">
            {/* Segmented horizontal bar */}
            <div className="flex h-5 w-full overflow-hidden rounded-full bg-[var(--tt-bg-secondary)]">
              {taskStatusCounts.completed > 0 && (
                <div
                  className="bg-emerald-500 h-full"
                  style={{ width: `${pct(taskStatusCounts.completed)}%` }}
                  title={`Completed: ${taskStatusCounts.completed}`}
                />
              )}
              {taskStatusCounts.inProgress > 0 && (
                <div
                  className="bg-blue-500 h-full"
                  style={{ width: `${pct(taskStatusCounts.inProgress)}%` }}
                  title={`In Progress: ${taskStatusCounts.inProgress}`}
                />
              )}
              {taskStatusCounts.pending > 0 && (
                <div
                  className="bg-amber-400 h-full"
                  style={{ width: `${pct(taskStatusCounts.pending)}%` }}
                  title={`Pending: ${taskStatusCounts.pending}`}
                />
              )}
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-main)] p-3">
                <div className="flex items-center gap-1.5 text-[var(--tt-text-secondary)]">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  <span>Completed</span>
                </div>
                <p className="mt-1 text-lg font-bold text-[var(--tt-text-primary)]">
                  {taskStatusCounts.completed}{' '}
                  <span className="text-xs font-normal text-[var(--tt-text-secondary)]">
                    ({pct(taskStatusCounts.completed)}%)
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-main)] p-3">
                <div className="flex items-center gap-1.5 text-[var(--tt-text-secondary)]">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
                  <span>In Progress</span>
                </div>
                <p className="mt-1 text-lg font-bold text-[var(--tt-text-primary)]">
                  {taskStatusCounts.inProgress}{' '}
                  <span className="text-xs font-normal text-[var(--tt-text-secondary)]">
                    ({pct(taskStatusCounts.inProgress)}%)
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-main)] p-3">
                <div className="flex items-center gap-1.5 text-[var(--tt-text-secondary)]">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  <span>Pending</span>
                </div>
                <p className="mt-1 text-lg font-bold text-[var(--tt-text-primary)]">
                  {taskStatusCounts.pending}{' '}
                  <span className="text-xs font-normal text-[var(--tt-text-secondary)]">
                    ({pct(taskStatusCounts.pending)}%)
                  </span>
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
