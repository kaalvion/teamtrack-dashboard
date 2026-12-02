import React, { useEffect, useState, useMemo } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../firebase/AuthContext';
import { subscribeToTasks, TaskItem, TaskSyncMetadata } from '../firebase/tasks';
import { subscribeToTodayUpdate } from '../firebase/attendance';
import { StatsSummary } from '../components/StatsSummary';
import { TaskFilters, FilterState } from '../components/TaskFilters';
import { TaskCard } from '../components/TaskCard';
import { AddTaskModal } from '../components/AddTaskModal';
import { TaskDetailsModal } from '../components/TaskDetailsModal';
import { TaskCardSkeleton } from '../components/Skeletons';
import { AdminLockManagement } from '../components/AdminLockManagement';
import { isDateInRange, toDateObject } from '../utils/dateUtils';
import { getISTDateString } from '../utils/pureDateUtils';
import { TEAM_MEMBERS, getMemberColors, getInitials } from '../utils/teamConstants';
import { Plus, CheckSquare, Sparkles, Cloud, CloudOff, AlertTriangle, Loader2, ChevronDown, ChevronRight, Inbox, CheckCircle2, Clock, ArrowRight } from 'lucide-react';

export const DashboardPage: React.FC = () => {
  const { userProfile, currentUser } = useAuth();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncMeta, setSyncMeta] = useState<TaskSyncMetadata | null>(null);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);

  // Filter state
  const [filters, setFilters] = useState<FilterState>({
    member: 'all',
    status: 'all',
    dateRange: 'all',
    searchQuery: '',
  });

  // Collapsible sections state: track collapsed members (false = expanded by default)
  const [collapsedMembers, setCollapsedMembers] = useState<Record<string, boolean>>({});

  const toggleMemberCollapse = (member: string) => {
    setCollapsedMembers((prev) => ({
      ...prev,
      [member]: !prev[member],
    }));
  };

  const memberName =
    userProfile?.name ||
    currentUser?.displayName ||
    currentUser?.email?.split('@')[0] ||
    'Team Member';

  const isAdmin = userProfile?.role === 'admin';
  const currentUserEmail = (currentUser?.email || '').toLowerCase().trim();
  const todayIST = getISTDateString();
  const [hasSubmittedToday, setHasSubmittedToday] = useState<boolean | null>(null);

  // Subscribe to caller's today daily update
  useEffect(() => {
    if (!currentUserEmail) return;
    const unsub = subscribeToTodayUpdate(currentUserEmail, todayIST, (docData) => {
      setHasSubmittedToday(Boolean(docData));
    });
    return () => unsub();
  }, [currentUserEmail, todayIST]);

  // Real-time Firestore subscription (automatically excludes soft-deleted tasks)
  useEffect(() => {
    if (!currentUserEmail) return;

    setLoading(true);
    const unsubscribe = subscribeToTasks(
      { userEmail: currentUserEmail, isAdmin },
      (items, meta) => {
        // Robust sort using toDateObject: active first, then completed, ordered newest first
        const sorted = [...items].sort((a, b) => {
          if (a.status === 'completed' && b.status !== 'completed') return 1;
          if (a.status !== 'completed' && b.status === 'completed') return -1;
          const aTime = toDateObject(a.createdAt)?.getTime() || 0;
          const bTime = toDateObject(b.createdAt)?.getTime() || 0;
          return bTime - aTime;
        });

        setTasks(sorted);
        setSyncMeta(meta);
        setFirestoreError(null);
        setLoading(false);

        // Keep selectedTask modal state synced if updated in Firestore
        setSelectedTask((prev) => (prev ? sorted.find((t) => t.id === prev.id) || null : null));
      },
      (err) => {
        console.error('Failed to stream tasks from Cloud Firestore:', err);
        setFirestoreError(err?.message || 'Failed to connect to Cloud Firestore.');
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [currentUserEmail, isAdmin]);

  // Summary counts across all active tasks
  const stats = useMemo(() => {
    const total = tasks.length;
    const pending = tasks.filter((t) => t.status === 'pending').length;
    const inProgress = tasks.filter((t) => t.status === 'in-progress').length;
    const completed = tasks.filter((t) => t.status === 'completed').length;
    return { total, pending, inProgress, completed };
  }, [tasks]);

  // Filtered task items
  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      // 1. Filter by member (only applicable for Admin view)
      if (isAdmin && filters.member !== 'all' && task.assignedTo !== filters.member) {
        return false;
      }

      // 2. Filter by status
      if (filters.status !== 'all' && task.status !== filters.status) {
        return false;
      }

      // 3. Filter by search query
      if (filters.searchQuery.trim() !== '') {
        const query = filters.searchQuery.toLowerCase();
        const titleMatch = task.title?.toLowerCase().includes(query);
        const descMatch = task.description?.toLowerCase().includes(query);
        const notesMatch = task.notes?.toLowerCase().includes(query);
        if (!titleMatch && !descMatch && !notesMatch) {
          return false;
        }
      }

      // 4. Filter by date range (checks createdAt and dueDate/extendedDate)
      if (filters.dateRange !== 'all') {
        const deadline = task.extendedDate || task.dueDate;
        if (!isDateInRange(task.createdAt, filters.dateRange, deadline)) {
          return false;
        }
      }

      return true;
    });
  }, [tasks, filters, isAdmin]);

  // Determine which member sections should be visible based on filter (Admin view)
  const visibleMembers = useMemo(() => {
    if (!isAdmin) return [];
    if (filters.member === 'all') {
      return [...TEAM_MEMBERS];
    }
    return TEAM_MEMBERS.filter((m) => m === filters.member);
  }, [filters.member, isAdmin]);

  // Group filtered tasks by member name
  const tasksByMember = useMemo(() => {
    const map: Record<string, TaskItem[]> = {};
    visibleMembers.forEach((member) => {
      map[member] = [];
    });

    filteredTasks.forEach((task) => {
      if (map[task.assignedTo]) {
        map[task.assignedTo].push(task);
      } else if (filters.member === 'all' || filters.member === task.assignedTo) {
        // Fallback for any task assigned to an account outside predefined list (e.g. Kaalvion Admin)
        if (!map[task.assignedTo]) {
          map[task.assignedTo] = [];
        }
        map[task.assignedTo].push(task);
      }
    });

    return map;
  }, [filteredTasks, visibleMembers, filters.member]);

  // Ordered list of member keys to display
  const displayMemberKeys = useMemo(() => {
    const keys = [...visibleMembers];
    // Include any extra members found in tasksByMember that aren't in visibleMembers
    Object.keys(tasksByMember).forEach((key) => {
      if (!keys.includes(key as any)) {
        keys.push(key as any);
      }
    });
    return keys;
  }, [visibleMembers, tasksByMember]);

  const handleResetFilters = () => {
    setFilters({
      member: 'all',
      status: 'all',
      dateRange: 'all',
      searchQuery: '',
    });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {/* 1. Header with team branding and active user */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--tt-border)] pb-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#7855E9]/10 dark:bg-[#7855E9]/20 px-2.5 py-1 text-xs font-semibold text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)] ring-1 ring-[#7855E9]/20">
              <Sparkles className="h-3.5 w-3.5" />
              Team Daily Task Portal
            </span>

            {/* Cloud Firestore Connection & Synchronization State Indicator */}
            {syncMeta && !firestoreError && (
              syncMeta.hasPendingWrites ? (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/20">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Syncing to Cloud...
                </span>
              ) : syncMeta.fromCache ? (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--tt-bg-card)] px-2.5 py-1 text-xs font-medium text-[var(--tt-text-secondary)] ring-1 ring-[var(--tt-border)]">
                  <CloudOff className="h-3.5 w-3.5" />
                  Offline (Cached view)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20">
                  <Cloud className="h-3.5 w-3.5" />
                  Cloud Synced
                </span>
              )
            )}
          </div>

          <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--tt-text-primary)]">
            Welcome back, {memberName}
          </h2>
          <p className="mt-1 text-sm text-[var(--tt-text-secondary)]">
            Manage daily assignments, update task states, and track team progress in real time.
          </p>
        </div>

        <div>
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[var(--tt-accent-primary)] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tt-accent-primary)] transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Task</span>
          </button>
        </div>
      </div>

      {/* Firestore Connection Error Banner */}
      {firestoreError && (
        <div className="flex items-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-600 dark:text-rose-400 dark:text-rose-300">
          <AlertTriangle className="h-5 w-5 shrink-0 text-rose-500" />
          <div className="flex-1">
            <span className="font-semibold">Cloud Connection Alert: </span>
            <span>{firestoreError} Tasks will save locally and sync once connection is restored.</span>
          </div>
        </div>
      )}

      {/* Daily Attendance Banner */}
      {hasSubmittedToday === false && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
          <div className="flex items-start sm:items-center gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-500 mt-0.5 sm:mt-0" />
            <div>
              <p className="font-semibold text-amber-950 dark:text-amber-100">Daily Update Pending</p>
              <p className="text-xs text-amber-600 dark:text-amber-300 dark:text-amber-300">
                You have not submitted today's update. Submit before midnight (IST) or you will be marked absent.
              </p>
            </div>
          </div>
          <NavLink
            to="/daily"
            className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500 transition shadow-xs shrink-0"
          >
            <span>Submit Update</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </NavLink>
        </div>
      )}

      {hasSubmittedToday === true && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-600 dark:text-emerald-300 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
            <span className="font-semibold">Today: Present</span>
            <span className="text-emerald-600 dark:text-emerald-400 dark:text-emerald-300 hidden sm:inline">• Daily update submitted for {todayIST}.</span>
          </div>
          <NavLink
            to="/daily"
            className="font-semibold text-emerald-600 dark:text-emerald-400 dark:text-emerald-300 hover:underline"
          >
            View / Edit Update &rarr;
          </NavLink>
        </div>
      )}

      {/* 2. Stats summary cards */}
      <StatsSummary
        total={stats.total}
        pending={stats.pending}
        inProgress={stats.inProgress}
        completed={stats.completed}
      />

      {/* 3. Filter Bar */}
      <TaskFilters
        filters={filters}
        onChange={setFilters}
        onReset={handleResetFilters}
        isAdmin={isAdmin}
      />

      {/* 4. Task Display (Admin: Member-Wise Collapsible Sections; Member: Clean Single Grid) */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <TaskCardSkeleton key={idx} />
          ))}
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="tt-card flex flex-col items-center justify-center border-dashed py-14 px-4 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#7855E9]/10 dark:bg-[#7855E9]/20 text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)]">
            <CheckSquare className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-[var(--tt-text-primary)]">
            {tasks.length === 0 ? 'No tasks found' : 'No matching tasks'}
          </h3>
          <p className="mt-1 text-sm text-[var(--tt-text-secondary)] max-w-sm">
            {tasks.length === 0
              ? 'No active tasks yet. Click "Add Task" to create one.'
              : 'No tasks match your selected filter criteria. Try resetting filters.'}
          </p>
          {tasks.length > 0 && (
            <button
              onClick={handleResetFilters}
              className="mt-4 text-xs font-semibold text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)] hover:underline cursor-pointer"
            >
              Clear all filters
            </button>
          )}
        </div>
      ) : !isAdmin ? (
        /* Member View: Clean single grid of their own tasks */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              onClick={(clickedTask) => setSelectedTask(clickedTask)}
            />
          ))}
        </div>
      ) : (
        /* Admin View: 4 Member-wise Collapsible Sections */
        <div className="space-y-6">
          {displayMemberKeys.map((member) => {
            const memberTasks = tasksByMember[member] || [];
            const isCollapsed = !!collapsedMembers[member];
            const colors = getMemberColors(member);
            const initials = getInitials(member);
            const taskCount = memberTasks.length;
            const completedCount = memberTasks.filter((t) => t.status === 'completed').length;
            const activeCount = taskCount - completedCount;

            return (
              <section
                key={member}
                aria-label={`Tasks assigned to ${member}`}
                className="tt-card overflow-hidden transition-all hover:border-[var(--tt-accent-primary)]/40"
              >
                {/* Collapsible Header */}
                <button
                  type="button"
                  onClick={() => toggleMemberCollapse(member)}
                  className="w-full flex items-center justify-between p-4 sm:px-6 bg-[var(--tt-bg-card)] hover:bg-[var(--tt-bg-main)]/50 transition-colors text-left border-b border-[var(--tt-border)] cursor-pointer select-none"
                  aria-expanded={!isCollapsed}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {/* Avatar Initials Badge with official member color palette */}
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-bold text-sm tracking-wide shadow-xs ring-2 ${colors.bg} ${colors.text} ${colors.ring}`}
                    >
                      {initials}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-semibold text-[var(--tt-text-primary)] tracking-tight">
                          {member}
                        </span>
                        <span className="text-xs font-semibold text-[var(--tt-text-secondary)]">
                          ({initials})
                        </span>
                      </div>
                      
                      {/* Secondary status breakdown */}
                      <div className="flex items-center gap-2 mt-0.5 text-xs text-[var(--tt-text-secondary)]">
                        {taskCount === 0 ? (
                          <span>0 active tasks</span>
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-1 font-medium text-[var(--tt-text-primary)]">
                              <Clock className="h-3 w-3 text-[var(--tt-text-secondary)]" />
                              {activeCount} active
                            </span>
                            <span className="text-slate-300">•</span>
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-600">
                              <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                              {completedCount} done
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {/* Task Count Badge */}
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                        taskCount > 0
                          ? `${colors.bg} ${colors.text} ${colors.ring}`
                          : 'bg-[var(--tt-bg-secondary)] text-[var(--tt-text-secondary)] ring-slate-200'
                      }`}
                    >
                      {taskCount} {taskCount === 1 ? 'Task' : 'Tasks'}
                    </span>

                    {/* Chevron Indicator with smooth transition */}
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--tt-text-secondary)] hover:text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-secondary)] transition">
                      {isCollapsed ? (
                        <ChevronRight className="h-4 w-4 transition-transform duration-200 ease-in-out" />
                      ) : (
                        <ChevronDown className="h-4 w-4 transition-transform duration-200 ease-in-out" />
                      )}
                    </div>
                  </div>
                </button>

                {/* Collapsible Content with smooth CSS grid transition to prevent layout jumping */}
                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-250 ease-in-out ${
                    isCollapsed ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="p-4 sm:p-6 bg-[var(--tt-bg-main)]/40">
                      {memberTasks.length === 0 ? (
                        <div className="flex items-center gap-3 rounded-xl border border-dashed border-[var(--tt-border)] bg-[var(--tt-bg-card)] py-3.5 px-4 text-[var(--tt-text-secondary)]">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--tt-bg-secondary)] text-[var(--tt-text-secondary)]">
                            <Inbox className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-[var(--tt-text-primary)]">
                              No tasks for {member}
                            </p>
                            <p className="text-xs text-[var(--tt-text-secondary)] truncate">
                              {filters.status !== 'all' || filters.searchQuery || filters.dateRange !== 'all'
                                ? 'No tasks match current filter criteria.'
                                : 'No active tasks assigned.'}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                          {memberTasks.map((task) => (
                            <TaskCard
                              key={task.id}
                              task={task}
                              onClick={(clickedTask) => setSelectedTask(clickedTask)}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* 4.5 Admin Lock Management Section */}
      {isAdmin && currentUserEmail && (
        <AdminLockManagement adminEmail={currentUserEmail} />
      )}

      {/* 5. Modals */}
      <AddTaskModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        assignedBy={memberName}
        creatorEmail={currentUserEmail}
        isAdmin={isAdmin}
      />

      <TaskDetailsModal
        task={selectedTask}
        isOpen={!!selectedTask}
        onClose={() => setSelectedTask(null)}
      />
    </div>
  );
};
