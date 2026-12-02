import React, { useState } from 'react';
import { X, Plus, AlertCircle, Loader2 } from 'lucide-react';
import { TEAM_MEMBERS } from '../utils/teamConstants';
import { TaskPriority, createTask } from '../firebase/tasks';
import { useToast } from './ToastContext';

interface AddTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  assignedBy: string;
  creatorEmail: string;
  isAdmin: boolean;
}

export const AddTaskModal: React.FC<AddTaskModalProps> = ({ 
  isOpen, 
  onClose, 
  assignedBy,
  creatorEmail,
  isAdmin 
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignedTo, setAssignedTo] = useState<string>(assignedBy || TEAM_MEMBERS[0]);
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { showToast } = useToast();

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();

    if (!trimmedTitle) {
      setError('Task title is required.');
      return;
    }

    if (!trimmedDesc) {
      setError('Task description is required.');
      return;
    }

    if (isSubmitting) return;

    try {
      setIsSubmitting(true);

      // Await the Firestore write operation so failure is never hidden
      await createTask(
        trimmedTitle,
        trimmedDesc,
        assignedTo,
        creatorEmail,
        assignedBy || 'Team Member',
        isAdmin,
        priority,
        notes.trim(),
        dueDate || null,
        null // extendedDate is empty initially
      );

      // Display success toast ONLY after the write promise resolves
      showToast(`Task "${trimmedTitle}" created and saved to cloud!`, 'success');

      // Reset form state and close modal
      setTitle('');
      setDescription('');
      setNotes('');
      setDueDate('');
      setPriority('medium');
      setAssignedTo(assignedBy || TEAM_MEMBERS[0]);
      onClose();
    } catch (err: any) {
      console.error('Error creating task in Firestore:', err);
      const errorMessage =
        err?.message || 'Failed to save task to Cloud Firestore. Please check your network connection and Firestore rules.';
      setError(errorMessage);
      showToast(errorMessage, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-5 sm:p-6 shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--tt-border)] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7855E9]/10 dark:bg-[#7855E9]/20 text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)]">
              <Plus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[var(--tt-text-primary)]">Create New Daily Task</h3>
              <p className="text-xs text-[var(--tt-text-secondary)]">
                Default status: Pending {isAdmin ? `(Admin Mode)` : `(Self-Assignment)`}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg p-1.5 text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-secondary)] hover:text-[var(--tt-text-secondary)] disabled:opacity-50 transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Error notification */}
        {error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--tt-text-secondary)]">
              Task Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              disabled={isSubmitting}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Finalize Q3 Financial Report"
              className="mt-1.5 w-full rounded-xl border border-[var(--tt-border)] px-3 py-2 text-sm text-[var(--tt-text-primary)] placeholder:text-[var(--tt-text-secondary)] focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600 disabled:bg-[var(--tt-bg-main)] disabled:text-[var(--tt-text-secondary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--tt-text-secondary)]">
              Description <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              required
              disabled={isSubmitting}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Outline specific objectives, deliverables, or checklist items..."
              className="mt-1.5 w-full rounded-xl border border-[var(--tt-border)] px-3 py-2 text-sm text-[var(--tt-text-primary)] placeholder:text-[var(--tt-text-secondary)] focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600 disabled:bg-[var(--tt-bg-main)] disabled:text-[var(--tt-text-secondary)]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--tt-text-secondary)]">
                Assign To
              </label>
              {isAdmin ? (
                <select
                  disabled={isSubmitting}
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[var(--tt-border)] px-3 py-2 text-sm text-[var(--tt-text-primary)] focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600 bg-[var(--tt-bg-card)] disabled:bg-[var(--tt-bg-main)] disabled:text-[var(--tt-text-secondary)]"
                >
                  {TEAM_MEMBERS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="mt-1.5 w-full rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-main)] px-3 py-2 text-sm text-[var(--tt-text-primary)]">
                  {assignedBy} (You)
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--tt-text-secondary)]">
                Priority
              </label>
              <select
                disabled={isSubmitting}
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="mt-1.5 w-full rounded-xl border border-[var(--tt-border)] px-3 py-2 text-sm text-[var(--tt-text-primary)] focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600 bg-[var(--tt-bg-card)] disabled:bg-[var(--tt-bg-main)] disabled:text-[var(--tt-text-secondary)]"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--tt-text-secondary)]">
              Target Deadline (Due Date)
            </label>
            <input
              type="date"
              disabled={isSubmitting}
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[var(--tt-border)] px-3 py-2 text-sm text-[var(--tt-text-primary)] focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600 bg-[var(--tt-bg-card)] disabled:bg-[var(--tt-bg-main)] disabled:text-[var(--tt-text-secondary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--tt-text-secondary)]">
              Additional Notes
            </label>
            <textarea
              rows={2}
              disabled={isSubmitting}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any dependencies, external links, or notes..."
              className="mt-1.5 w-full rounded-xl border border-[var(--tt-border)] px-3 py-2 text-sm text-[var(--tt-text-primary)] placeholder:text-[var(--tt-text-secondary)] focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600 disabled:bg-[var(--tt-bg-main)] disabled:text-[var(--tt-text-secondary)]"
            />
          </div>

          {/* Submit Actions */}
          <div className="flex items-center justify-end gap-3 border-t border-[var(--tt-border)] pt-4">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="rounded-xl border border-[var(--tt-border)] px-4 py-2 text-xs font-semibold text-[var(--tt-text-primary)] hover:bg-[var(--tt-bg-main)] transition cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-70 transition cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Creating...</span>
                </>
              ) : (
                <span>Create Task</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
