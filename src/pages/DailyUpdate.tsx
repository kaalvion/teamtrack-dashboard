import React, { useState, useEffect } from 'react';
import { useAuth } from '../firebase/AuthContext';
import { getISTDateString } from '../utils/pureDateUtils';
import { subscribeToTasks, TaskItem } from '../firebase/tasks';
import {
  callSaveDailyUpdate,
  subscribeToTodayUpdate,
  subscribeToUserUpdates,
} from '../firebase/attendance';
import { DailyUpdateDocument } from '../firebase/firebase';
import { useToast } from '../components/ToastContext';
import {
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FileText,
  History,
  Check,
} from 'lucide-react';

export const DailyUpdatePage: React.FC = () => {
  const { currentUser, userProfile } = useAuth();
  const { showToast } = useToast();

  const userEmail = (currentUser?.email || '').toLowerCase().trim();
  const userName = userProfile?.name || currentUser?.displayName || 'Team Member';
  const todayIST = getISTDateString();

  const [summary, setSummary] = useState('');
  const [hoursWorked, setHoursWorked] = useState<string>('');
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [myTasks, setMyTasks] = useState<TaskItem[]>([]);
  
  const [todayUpdate, setTodayUpdate] = useState<DailyUpdateDocument | null>(null);
  const [recentUpdates, setRecentUpdates] = useState<DailyUpdateDocument[]>([]);
  
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 1. Subscribe to caller's active tasks (for multi-select)
  useEffect(() => {
    if (!userEmail) return;
    const unsub = subscribeToTasks(
      { userEmail, isAdmin: false },
      (tasks) => {
        setMyTasks(tasks);
      }
    );
    return () => unsub();
  }, [userEmail]);

  // 2. Subscribe to today's update
  useEffect(() => {
    if (!userEmail) return;
    const unsub = subscribeToTodayUpdate(userEmail, todayIST, (docData) => {
      setTodayUpdate(docData);
      if (docData) {
        setSummary(docData.summary || '');
        setHoursWorked(docData.hoursWorked !== null && docData.hoursWorked !== undefined ? String(docData.hoursWorked) : '');
        setSelectedTaskIds(docData.taskIds || []);
      }
      setLoadingInitial(false);
    });
    return () => unsub();
  }, [userEmail, todayIST]);

  // 3. Subscribe to user's recent 14 days of updates
  useEffect(() => {
    if (!userEmail) return;
    const unsub = subscribeToUserUpdates(userEmail, (updates) => {
      setRecentUpdates(updates.slice(0, 14));
    });
    return () => unsub();
  }, [userEmail]);

  const toggleTaskSelection = (taskId: string) => {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedSummary = summary.trim();
    if (!trimmedSummary) {
      setError('Daily summary is required.');
      return;
    }

    let parsedHours: number | null = null;
    if (hoursWorked.trim() !== '') {
      const h = Number(hoursWorked);
      if (isNaN(h) || h < 0 || h > 24) {
        setError('Hours worked must be a valid number between 0 and 24.');
        return;
      }
      parsedHours = h;
    }

    try {
      setSubmitting(true);
      await callSaveDailyUpdate({
        summary: trimmedSummary,
        hoursWorked: parsedHours,
        taskIds: selectedTaskIds,
      });

      showToast(
        todayUpdate ? 'Daily update updated successfully!' : "Daily update submitted! You're marked present.",
        'success'
      );
    } catch (err: any) {
      console.error('Save daily update error:', err);
      const msg = err.message || 'Failed to submit daily update.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {/* Page Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--tt-border)] pb-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#7855E9]/10 dark:bg-[#7855E9]/20 px-2.5 py-1 text-xs font-semibold text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)] ring-1 ring-[#7855E9]/20">
              <Calendar className="h-3.5 w-3.5" />
              IST Today: {todayIST}
            </span>
            {todayUpdate && (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Submitted (Present)
              </span>
            )}
          </div>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-[var(--tt-text-primary)]">
            Daily Work Update
          </h2>
          <p className="mt-1 text-sm text-[var(--tt-text-secondary)]">
            Submit your accomplishments before midnight (IST) to secure today's attendance.
          </p>
        </div>
      </div>

      {/* Submission Form Card */}
      <div className="tt-card p-6">
        <div className="flex items-center justify-between border-b border-[var(--tt-border)] pb-4 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7855E9]/10 dark:bg-[#7855E9]/20 text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)]">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[var(--tt-text-primary)]">
                {todayUpdate ? "Update Today's Submission" : "Submit Today's Update"}
              </h3>
              <p className="text-xs text-[var(--tt-text-secondary)]">
                Logged in as <span className="font-medium text-[var(--tt-text-primary)]">{userName}</span> ({userEmail})
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-500 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Summary Textarea */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--tt-text-secondary)]">
              Today's Summary / Accomplishments <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={4}
              required
              disabled={submitting}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="What did you work on today? Summarize completed milestones, tasks in-progress, or blockers..."
              className="tt-input mt-1.5 w-full p-3 text-sm disabled:opacity-60"
            />
          </div>

          {/* Hours Worked */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--tt-text-secondary)]">
                Hours Worked (Optional)
              </label>
              <div className="relative mt-1.5">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[var(--tt-text-secondary)]">
                  <Clock className="h-4 w-4" />
                </div>
                <input
                  type="number"
                  min="0"
                  max="24"
                  step="0.5"
                  disabled={submitting}
                  value={hoursWorked}
                  onChange={(e) => setHoursWorked(e.target.value)}
                  placeholder="e.g. 7.5"
                  className="tt-input w-full py-2 pl-9 pr-3 text-sm disabled:opacity-60"
                />
              </div>
            </div>
          </div>

          {/* Associated Tasks Multi-Select */}
          {myTasks.length > 0 && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--tt-text-primary)] mb-2">
                Tasks Worked On Today (Optional)
              </label>
              <div className="max-h-48 overflow-y-auto space-y-2 rounded-xl border border-[var(--tt-border)] p-3 bg-[var(--tt-bg-main)]/50">
                {myTasks.map((t) => {
                  const isChecked = selectedTaskIds.includes(t.id);
                  return (
                    <label
                      key={t.id}
                      className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition text-xs ${
                        isChecked ? 'bg-[#7855E9]/10 dark:bg-[#7855E9]/20 border border-indigo-200' : 'bg-[var(--tt-bg-card)] border border-[var(--tt-border)] hover:bg-[var(--tt-bg-secondary)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleTaskSelection(t.id)}
                        className="h-4 w-4 rounded border-[var(--tt-border)] text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)] focus:ring-indigo-500"
                      />
                      <span className="font-medium text-[var(--tt-text-primary)] flex-1 truncate">{t.title}</span>
                      <span className="text-[10px] uppercase font-semibold text-[var(--tt-text-secondary)]">
                        {t.status}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Submit Action */}
          <div className="flex items-center justify-end gap-3 border-t border-[var(--tt-border)] pt-4">
            <button
              type="submit"
              disabled={submitting || loadingInitial}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-500 transition cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Saving to Cloud...</span>
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" />
                  <span>{todayUpdate ? 'Update Daily Submission' : 'Submit Daily Update'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Recent Updates History (Last 14 days) */}
      <div className="rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-6 shadow-xs">
        <div className="flex items-center gap-2 border-b border-[var(--tt-border)] pb-4 mb-4">
          <History className="h-4 w-4 text-[var(--tt-text-secondary)]" />
          <h3 className="text-base font-semibold text-[var(--tt-text-primary)]">Your Recent Daily Updates (Past 14 Days)</h3>
        </div>

        {recentUpdates.length === 0 ? (
          <div className="text-center py-8 text-sm text-[var(--tt-text-secondary)]">
            No previous daily updates recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-[var(--tt-border)]">
            {recentUpdates.map((item) => (
              <div key={item.id || item.date} className="py-3.5 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-[var(--tt-text-primary)]">{item.date}</span>
                  {item.hoursWorked !== undefined && item.hoursWorked !== null && (
                    <span className="text-[var(--tt-text-secondary)] font-medium">{item.hoursWorked} hrs worked</span>
                  )}
                </div>
                <p className="text-xs text-[var(--tt-text-secondary)] whitespace-pre-line leading-relaxed">{item.summary}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
