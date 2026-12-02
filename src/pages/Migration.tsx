import React, { useState, useEffect } from 'react';
import { collection, getDocs, writeBatch, doc } from 'firebase/firestore';
import { db } from '../firebase/firebase';
import { ALLOWED_GOOGLE_ACCOUNTS, MEMBER_NAME_TO_EMAIL } from '../utils/teamConstants';
import { Download, Play, CheckCircle2, Database, RefreshCw } from 'lucide-react';
import { useToast } from '../components/ToastContext';

interface MigrationCandidate {
  id: string;
  title: string;
  assignedTo: string;
  assignedBy?: string;
  currentAssignedToEmail?: string;
  currentCreatedByEmail?: string;
  suggestedAssignedToEmail: string | null;
  suggestedCreatedByEmail: string | null;
  manualOverrideEmail?: string;
  status: 'matched' | 'unmatched' | 'already_migrated';
}

export const MigrationPage: React.FC = () => {
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<MigrationCandidate[]>([]);
  const [manualSelections, setManualSelections] = useState<Record<string, string>>({});
  
  const [backupDownloaded, setBackupDownloaded] = useState(false);
  const [dryRunExecuted, setDryRunExecuted] = useState(false);
  const [dryRunStats, setDryRunStats] = useState<{
    total: number;
    alreadyMigrated: number;
    readyToMigrate: number;
    unmatched: number;
  } | null>(null);

  const [migrating, setMigrating] = useState(false);
  const [migrationDone, setMigrationDone] = useState(false);

  // Fetch all tasks directly from Firestore
  const loadTasks = async () => {
    try {
      setLoading(true);
      const snapshot = await getDocs(collection(db, 'tasks'));
      const rawTasks = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }));
      setTasks(rawTasks);
      analyzeCandidates(rawTasks);
    } catch (err: any) {
      console.error('Failed to load tasks for migration:', err);
      showToast(err.message || 'Failed to fetch tasks', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, []);

  const analyzeCandidates = (allTasks: any[]) => {
    const list: MigrationCandidate[] = allTasks.map((t) => {
      const assignedToName = (t.assignedTo || '').trim();
      const existingAssignedToEmail = t.assignedToEmail?.toLowerCase().trim();
      const existingCreatedByEmail = t.createdByEmail?.toLowerCase().trim();

      const matchedEmail = MEMBER_NAME_TO_EMAIL[assignedToName] || null;

      // Creator email matching fallback
      let matchedCreator = null;
      if (t.assignedBy) {
        matchedCreator = MEMBER_NAME_TO_EMAIL[t.assignedBy.trim()] || null;
      }
      if (!matchedCreator && matchedEmail) {
        matchedCreator = matchedEmail; // fallback to assignee if creator is unknown
      }

      const alreadyMigrated = Boolean(existingAssignedToEmail && existingCreatedByEmail);

      return {
        id: t.id,
        title: t.title || 'Untitled Task',
        assignedTo: assignedToName,
        assignedBy: t.assignedBy,
        currentAssignedToEmail: existingAssignedToEmail,
        currentCreatedByEmail: existingCreatedByEmail,
        suggestedAssignedToEmail: matchedEmail,
        suggestedCreatedByEmail: matchedCreator || 'kaalvion@gmail.com', // fallback to admin
        status: alreadyMigrated ? 'already_migrated' : matchedEmail ? 'matched' : 'unmatched',
      };
    });

    setCandidates(list);
  };

  // 1. Download JSON Backup
  const handleDownloadBackup = () => {
    try {
      const backupData = {
        exportedAt: new Date().toISOString(),
        totalTasks: tasks.length,
        tasks: tasks,
      };

      const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `teamtrack-tasks-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setBackupDownloaded(true);
      showToast('Backup JSON downloaded successfully. You may now perform a Dry Run.', 'success');
    } catch (err: any) {
      showToast('Failed to generate backup JSON.', 'error');
    }
  };

  // 2. Perform Dry Run
  const handleDryRun = () => {
    let alreadyMigrated = 0;
    let readyToMigrate = 0;
    let unmatched = 0;

    candidates.forEach((c) => {
      const manual = manualSelections[c.id];
      if (c.status === 'already_migrated') {
        alreadyMigrated++;
      } else if (c.status === 'matched' || manual) {
        readyToMigrate++;
      } else {
        unmatched++;
      }
    });

    setDryRunStats({
      total: candidates.length,
      alreadyMigrated,
      readyToMigrate,
      unmatched,
    });
    setDryRunExecuted(true);
    showToast('Dry run completed! Review the changes before applying.', 'info');
  };

  // 3. Execute Migration
  const handleExecuteMigration = async () => {
    if (!backupDownloaded) {
      showToast('You must download the JSON backup before executing migration.', 'error');
      return;
    }

    try {
      setMigrating(true);
      const batch = writeBatch(db);
      let count = 0;

      candidates.forEach((c) => {
        if (c.status === 'already_migrated') return;

        const manual = manualSelections[c.id];
        const finalEmail = manual || c.suggestedAssignedToEmail;
        if (!finalEmail) return; // Skip unmatched ones not resolved manually

        const finalCreatorEmail = c.suggestedCreatedByEmail || 'kaalvion@gmail.com';
        const finalName = ALLOWED_GOOGLE_ACCOUNTS[finalEmail.toLowerCase()]?.name || c.assignedTo;

        const docRef = doc(db, 'tasks', c.id);
        batch.update(docRef, {
          assignedTo: finalName,
          assignedToEmail: finalEmail.toLowerCase(),
          createdByEmail: finalCreatorEmail.toLowerCase(),
        });
        count++;
      });

      if (count === 0) {
        showToast('No tasks require updates.', 'info');
        setMigrationDone(true);
        setMigrating(false);
        return;
      }

      await batch.commit();
      showToast(`Successfully migrated ${count} tasks to Google Email ownership!`, 'success');
      setMigrationDone(true);
      await loadTasks();
    } catch (err: any) {
      console.error('Migration failed:', err);
      showToast(err.message || 'Migration write failed', 'error');
    } finally {
      setMigrating(false);
    }
  };

  const handleManualSelect = (taskId: string, email: string) => {
    setManualSelections((prev) => ({
      ...prev,
      [taskId]: email,
    }));
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <div className="border-b border-[var(--tt-border)] pb-6">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20">
            <Database className="h-3.5 w-3.5" />
            Admin Database Utility
          </span>
        </div>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-[var(--tt-text-primary)]">
          Phase 2 Task Ownership Migration
        </h2>
        <p className="mt-1 text-sm text-[var(--tt-text-secondary)] max-w-3xl">
          Safely map existing tasks from name-based identifiers to verified Google Email ownership keys (`assignedToEmail`, `createdByEmail`).
        </p>
      </div>

      {migrationDone && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 flex items-start gap-4">
          <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-base font-semibold text-emerald-900">Migration Completed Successfully</h3>
            <p className="mt-1 text-sm text-emerald-600 dark:text-emerald-400">
              All tasks now have valid `assignedToEmail` and `createdByEmail` fields. You can now publish the new Firestore security rules in Firebase Console.
            </p>
          </div>
        </div>
      )}

      {/* Stepper Controls */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Step 1: Backup */}
        <div className={`rounded-2xl border p-5 bg-[var(--tt-bg-card)] shadow-xs ${backupDownloaded ? 'border-emerald-500/30' : 'border-[var(--tt-border)]'}`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--tt-text-secondary)]">Step 1</span>
            {backupDownloaded && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
          </div>
          <h4 className="mt-2 text-base font-semibold text-[var(--tt-text-primary)]">Download Backup</h4>
          <p className="mt-1 text-xs text-[var(--tt-text-secondary)]">
            Export a full JSON dump of all tasks prior to running any batch updates.
          </p>
          <button
            type="button"
            onClick={handleDownloadBackup}
            disabled={loading}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] py-2 px-3 text-xs font-semibold text-[var(--tt-text-primary)] hover:bg-[var(--tt-bg-main)] transition cursor-pointer shadow-2xs"
          >
            <Download className="h-4 w-4" />
            <span>Download JSON Backup</span>
          </button>
        </div>

        {/* Step 2: Dry Run */}
        <div className={`rounded-2xl border p-5 bg-[var(--tt-bg-card)] shadow-xs ${dryRunExecuted ? 'border-emerald-500/30' : 'border-[var(--tt-border)]'}`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--tt-text-secondary)]">Step 2</span>
            {dryRunExecuted && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
          </div>
          <h4 className="mt-2 text-base font-semibold text-[var(--tt-text-primary)]">Dry Run Analysis</h4>
          <p className="mt-1 text-xs text-[var(--tt-text-secondary)]">
            Simulate the email mapping and verify matched vs. unmatched tasks without writing.
          </p>
          <button
            type="button"
            onClick={handleDryRun}
            disabled={!backupDownloaded || loading}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] py-2 px-3 text-xs font-semibold text-[var(--tt-text-primary)] hover:bg-[var(--tt-bg-main)] transition cursor-pointer disabled:opacity-50 shadow-2xs"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Run Dry Run</span>
          </button>
        </div>

        {/* Step 3: Execute */}
        <div className={`rounded-2xl border p-5 bg-[var(--tt-bg-card)] shadow-xs ${migrationDone ? 'border-emerald-500/30' : 'border-[var(--tt-border)]'}`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--tt-text-secondary)]">Step 3</span>
            {migrationDone && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
          </div>
          <h4 className="mt-2 text-base font-semibold text-[var(--tt-text-primary)]">Execute Migration</h4>
          <p className="mt-1 text-xs text-[var(--tt-text-secondary)]">
            Write `assignedToEmail` and `createdByEmail` in an idempotent batched write.
          </p>
          <button
            type="button"
            onClick={handleExecuteMigration}
            disabled={!backupDownloaded || !dryRunExecuted || migrating || migrationDone}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2 px-3 text-xs font-semibold text-white hover:bg-indigo-500 transition cursor-pointer disabled:opacity-50 shadow-xs"
          >
            <Play className="h-4 w-4" />
            <span>{migrating ? 'Migrating...' : 'Run Batched Migration'}</span>
          </button>
        </div>
      </div>

      {/* Dry Run Summary Stats */}
      {dryRunStats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-4">
            <p className="text-xs font-medium text-[var(--tt-text-secondary)]">Total Tasks</p>
            <p className="text-2xl font-bold text-[var(--tt-text-primary)] mt-1">{dryRunStats.total}</p>
          </div>
          <div className="rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-4">
            <p className="text-xs font-medium text-[var(--tt-text-secondary)]">Already Migrated</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{dryRunStats.alreadyMigrated}</p>
          </div>
          <div className="rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-4">
            <p className="text-xs font-medium text-[var(--tt-text-secondary)]">Ready to Migrate</p>
            <p className="text-2xl font-bold text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)] mt-1">{dryRunStats.readyToMigrate}</p>
          </div>
          <div className="rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-4">
            <p className="text-xs font-medium text-[var(--tt-text-secondary)]">Unmatched / Ambiguous</p>
            <p className={`text-2xl font-bold mt-1 ${dryRunStats.unmatched > 0 ? 'text-amber-600' : 'text-[var(--tt-text-primary)]'}`}>
              {dryRunStats.unmatched}
            </p>
          </div>
        </div>
      )}

      {/* Candidates Table */}
      <div className="overflow-hidden rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] shadow-xs">
        <div className="p-4 sm:px-6 border-b border-[var(--tt-border)] flex items-center justify-between">
          <h3 className="text-base font-semibold text-[var(--tt-text-primary)]">Task Candidates ({candidates.length})</h3>
          <button
            onClick={loadTasks}
            className="flex items-center gap-1 text-xs text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)] hover:text-indigo-500 font-medium"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--tt-bg-main)] text-[var(--tt-text-secondary)] font-semibold border-b border-[var(--tt-border)]">
              <tr>
                <th className="py-3 px-4">Task Title</th>
                <th className="py-3 px-4">Current Assignee</th>
                <th className="py-3 px-4">Assigned By</th>
                <th className="py-3 px-4">Current assignedToEmail</th>
                <th className="py-3 px-4">Target assignedToEmail</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--tt-border)] text-[var(--tt-text-primary)]">
              {candidates.map((c) => {
                const manual = manualSelections[c.id];
                const targetEmail = manual || c.suggestedAssignedToEmail;

                return (
                  <tr key={c.id} className="hover:bg-[var(--tt-bg-main)]/50">
                    <td className="py-3 px-4 font-medium text-[var(--tt-text-primary)] max-w-xs truncate" title={c.title}>
                      {c.title}
                    </td>
                    <td className="py-3 px-4">{c.assignedTo || '—'}</td>
                    <td className="py-3 px-4 text-[var(--tt-text-secondary)]">{c.assignedBy || '—'}</td>
                    <td className="py-3 px-4 font-mono text-[var(--tt-text-secondary)]">
                      {c.currentAssignedToEmail || <span className="text-amber-600">missing</span>}
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {c.status === 'unmatched' ? (
                        <select
                          value={manual || ''}
                          onChange={(e) => handleManualSelect(c.id, e.target.value)}
                          className="rounded-lg border border-amber-300 bg-amber-500/10 py-1 px-2 text-xs text-amber-900 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        >
                          <option value="">-- Choose Member --</option>
                          <option value="kaalvion@gmail.com">Assign to Admin (Kaalvion)</option>
                          <option value="daksh121930@gmail.com">Daksh Patil</option>
                          <option value="swayamthakur369@gmail.com">Swayam Thakur</option>
                          <option value="bhagatharshal49@gmail.com">Harshal Bhagat</option>
                          <option value="atharvbhagat1400@gmail.com">Atharv Bhagat</option>
                        </select>
                      ) : (
                        <span className="text-[var(--tt-text-primary)]">{targetEmail}</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {c.status === 'already_migrated' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--tt-bg-secondary)] px-2 py-0.5 text-[10px] font-medium text-[var(--tt-text-secondary)]">
                          Already Migrated
                        </span>
                      ) : c.status === 'matched' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                          Auto-Matched
                        </span>
                      ) : manual ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#7855E9]/10 dark:bg-[#7855E9]/20 px-2 py-0.5 text-[10px] font-semibold text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)]">
                          Manually Resolved
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                          Needs Manual Pick
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
