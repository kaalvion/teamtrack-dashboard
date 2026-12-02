import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../firebase/AuthContext';
import {
  subscribeToCalendarEvents,
  createCalendarEvent,
  updateCalendarEvent,
  deleteCalendarEvent,
  EVENT_CATEGORIES,
  getEventCategoryMeta,
  validateCalendarEventInput,
} from '../firebase/calendar';
import { CalendarEventDocument, EventCategory } from '../firebase/firebase';
import { getISTDateString } from '../utils/pureDateUtils';
import { useToast } from '../components/ToastContext';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  Clock,
  Edit2,
  Trash2,
  X,
  AlertTriangle,
  Loader2,
  Tag,
} from 'lucide-react';

export const CalendarPage: React.FC = () => {
  const { currentUser, userProfile } = useAuth();
  const { showToast } = useToast();

  const isAdmin = userProfile?.role === 'admin';
  const currentUserEmail = (currentUser?.email || '').toLowerCase().trim();
  const currentUserName = userProfile?.name || currentUser?.displayName || 'Admin';
  const todayIST = getISTDateString();

  const [events, setEvents] = useState<CalendarEventDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');

  // Navigation state
  const [navYear, setNavYear] = useState<number>(() => Number(todayIST.split('-')[0]));
  const [navMonth, setNavMonth] = useState<number>(() => Number(todayIST.split('-')[1]));
  const [weekAnchorDate, setWeekAnchorDate] = useState<string>(todayIST);

  // Selected event for details modal
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventDocument | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Create / Edit modal state (Admin only)
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(todayIST);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [category, setCategory] = useState<EventCategory>('meeting');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeToCalendarEvents(
      (list) => {
        setEvents(list);
        setLoading(false);
      },
      (err) => {
        showToast(err.message || 'Failed to load calendar events.', 'error');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [showToast]);

  // Group events by date YYYY-MM-DD
  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventDocument[]>();
    events.forEach((ev) => {
      const existing = map.get(ev.date) || [];
      existing.push(ev);
      map.set(ev.date, existing);
    });
    return map;
  }, [events]);

  // Month navigation
  const handlePrev = () => {
    if (viewMode === 'month') {
      if (navMonth === 1) {
        setNavMonth(12);
        setNavYear((y) => y - 1);
      } else {
        setNavMonth((m) => m - 1);
      }
    } else {
      const [y, m, d] = weekAnchorDate.split('-').map(Number);
      const prev = new Date(Date.UTC(y, m - 1, d - 7, 12, 0, 0));
      setWeekAnchorDate(
        `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, '0')}-${String(
          prev.getUTCDate()
        ).padStart(2, '0')}`
      );
    }
  };

  const handleNext = () => {
    if (viewMode === 'month') {
      if (navMonth === 12) {
        setNavMonth(1);
        setNavYear((y) => y + 1);
      } else {
        setNavMonth((m) => m + 1);
      }
    } else {
      const [y, m, d] = weekAnchorDate.split('-').map(Number);
      const next = new Date(Date.UTC(y, m - 1, d + 7, 12, 0, 0));
      setWeekAnchorDate(
        `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(
          next.getUTCDate()
        ).padStart(2, '0')}`
      );
    }
  };

  const handleJumpToday = () => {
    setNavYear(Number(todayIST.split('-')[0]));
    setNavMonth(Number(todayIST.split('-')[1]));
    setWeekAnchorDate(todayIST);
  };

  const monthTitle = new Date(navYear, navMonth - 1, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  // Month grid cells
  const monthCells = useMemo(() => {
    const daysInMonth = new Date(navYear, navMonth, 0).getDate();
    const firstDayUtc = new Date(Date.UTC(navYear, navMonth - 1, 1)).getUTCDay();
    const cells: Array<{ dateStr: string; dayNumber: number } | null> = [];

    for (let i = 0; i < firstDayUtc; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${navYear}-${String(navMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dateStr, dayNumber: d });
    }
    return cells;
  }, [navYear, navMonth]);

  // Week grid cells (Sunday to Saturday containing weekAnchorDate)
  const weekCells = useMemo(() => {
    const [y, m, d] = weekAnchorDate.split('-').map(Number);
    const anchorUtc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    const dayOfWeek = anchorUtc.getUTCDay();
    const sundayUtc = new Date(anchorUtc.getTime() - dayOfWeek * 24 * 60 * 60 * 1000);

    const cells: Array<{ dateStr: string; dayNumber: number; label: string }> = [];
    for (let i = 0; i < 7; i++) {
      const curr = new Date(sundayUtc.getTime() + i * 24 * 60 * 60 * 1000);
      const dateStr = `${curr.getUTCFullYear()}-${String(curr.getUTCMonth() + 1).padStart(
        2,
        '0'
      )}-${String(curr.getUTCDate()).padStart(2, '0')}`;
      cells.push({
        dateStr,
        dayNumber: curr.getUTCDate(),
        label: curr.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }),
      });
    }
    return cells;
  }, [weekAnchorDate]);

  const openCreateModal = (presetDate?: string) => {
    if (!isAdmin) return;
    setEditingEventId(null);
    setTitle('');
    setDescription('');
    setDate(presetDate || todayIST);
    setStartTime('10:00');
    setEndTime('11:00');
    setCategory('meeting');
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditModal = (ev: CalendarEventDocument) => {
    if (!isAdmin) return;
    setEditingEventId(ev.id || null);
    setTitle(ev.title);
    setDescription(ev.description || '');
    setDate(ev.date);
    setStartTime(ev.startTime);
    setEndTime(ev.endTime);
    setCategory(ev.category);
    setFormError(null);
    setSelectedEvent(null);
    setIsFormOpen(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const input = { title, description, date, startTime, endTime, category };
    const validationErr = validateCalendarEventInput(input);
    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    try {
      setSaving(true);
      if (editingEventId) {
        await updateCalendarEvent(editingEventId, input);
        showToast('Event updated successfully.', 'success');
      } else {
        await createCalendarEvent(input, currentUserEmail, currentUserName);
        showToast('Event scheduled and team notified.', 'success');
      }
      setIsFormOpen(false);
    } catch (err: any) {
      const msg = err?.message || 'Failed to save event.';
      setFormError(msg);
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEvent = async () => {
    if (!selectedEvent?.id || !isAdmin) return;
    try {
      setDeleting(true);
      await deleteCalendarEvent(selectedEvent.id);
      showToast('Event deleted.', 'info');
      setShowDeleteConfirm(false);
      setSelectedEvent(null);
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete event.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--tt-border)] pb-6">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#7855E9]/10 dark:bg-[#7855E9]/20 px-2.5 py-1 text-xs font-semibold text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)] ring-1 ring-indigo-500/20">
            <CalendarIcon className="h-3.5 w-3.5" />
            Team Schedule (IST)
          </span>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-[var(--tt-text-primary)]">
            Calendar Events
          </h2>
          <p className="mt-1 text-sm text-[var(--tt-text-secondary)]">
            View upcoming team meetings, deadlines, and milestones.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* View Mode Toggle */}
          <div className="inline-flex rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                viewMode === 'month' ? 'bg-indigo-600 text-white' : 'text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-main)]'
              }`}
            >
              Month
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                viewMode === 'week' ? 'bg-indigo-600 text-white' : 'text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-main)]'
              }`}
            >
              Week
            </button>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-500 transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Event</span>
            </button>
          )}
        </div>
      </div>

      {/* Calendar Controls */}
      <div className="rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-4 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--tt-border)] pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrev}
              className="rounded-lg border border-[var(--tt-border)] p-2 text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-main)] transition cursor-pointer"
              aria-label="Previous"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h3 className="text-sm sm:text-base font-bold text-[var(--tt-text-primary)] min-w-32 sm:min-w-44 text-center">
              {viewMode === 'month'
                ? monthTitle
                : `Week of ${weekCells[0]?.label || weekAnchorDate}`}
            </h3>
            <button
              type="button"
              onClick={handleNext}
              className="rounded-lg border border-[var(--tt-border)] p-1.5 text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-main)] transition cursor-pointer"
              aria-label="Next"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleJumpToday}
              className="ml-2 rounded-lg border border-[var(--tt-border)] px-2.5 py-1 text-xs font-semibold text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-main)] transition cursor-pointer"
            >
              Today
            </button>
          </div>

          {/* Category Legend */}
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {EVENT_CATEGORIES.map((cat) => (
              <span
                key={cat.value}
                className={`rounded-full border px-2 py-0.5 font-medium ${cat.badgeClass}`}
              >
                {cat.label}
              </span>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-sm text-[var(--tt-text-secondary)]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading calendar events...</span>
          </div>
        ) : viewMode === 'month' ? (
          /* Monthly Grid */
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-1 text-center text-[11px] font-bold uppercase text-[var(--tt-text-secondary)]">
                {d}
              </div>
            ))}

            {monthCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="min-h-20 sm:min-h-24 rounded-xl bg-[var(--tt-bg-main)]/50" />;
              }

              const dayEvents = eventsByDate.get(cell.dateStr) || [];
              const isToday = cell.dateStr === todayIST;

              return (
                <div
                  key={cell.dateStr}
                  onClick={() => {
                    if (isAdmin && dayEvents.length === 0) {
                      openCreateModal(cell.dateStr);
                    }
                  }}
                  className={`min-h-20 sm:min-h-24 rounded-xl border p-1.5 sm:p-2 flex flex-col gap-1 transition ${
                    isToday
                      ? 'border-indigo-400 bg-[#7855E9]/10 dark:bg-[#7855E9]/20/30 ring-1 ring-indigo-300'
                      : 'border-[var(--tt-border)] bg-[var(--tt-bg-card)] hover:border-[var(--tt-border)]'
                  } ${isAdmin && dayEvents.length === 0 ? 'cursor-pointer' : ''}`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-semibold ${
                        isToday
                          ? 'flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-white'
                          : 'text-[var(--tt-text-primary)]'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>
                    {dayEvents.length > 0 && (
                      <span className="text-[10px] font-semibold text-[var(--tt-text-secondary)]">
                        {dayEvents.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 overflow-hidden">
                    {dayEvents.slice(0, 2).map((ev) => {
                      const catMeta = getEventCategoryMeta(ev.category);
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowDeleteConfirm(false);
                            setSelectedEvent(ev);
                          }}
                          className={`w-full truncate rounded-md border px-1.5 py-0.5 text-left text-[10px] font-semibold cursor-pointer hover:opacity-80 ${catMeta.badgeClass}`}
                          title={`${ev.title} (${ev.startTime}-${ev.endTime})`}
                        >
                          {ev.startTime} {ev.title}
                        </button>
                      );
                    })}
                    {dayEvents.length > 2 && (
                      <div className="text-[10px] font-medium text-[var(--tt-text-secondary)] pl-1">
                        +{dayEvents.length - 2} more
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Weekly View */
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-7">
            {weekCells.map((cell) => {
              const dayEvents = eventsByDate.get(cell.dateStr) || [];
              const isToday = cell.dateStr === todayIST;

              return (
                <div
                  key={cell.dateStr}
                  className={`rounded-xl border p-3 flex flex-col gap-2 min-h-36 ${
                    isToday ? 'border-indigo-400 bg-[#7855E9]/10 dark:bg-[#7855E9]/20/30' : 'border-[var(--tt-border)] bg-[var(--tt-bg-main)]/40'
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-[var(--tt-border)]/70 pb-1.5">
                    <span className={`text-xs font-bold ${isToday ? 'text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)]' : 'text-[var(--tt-text-primary)]'}`}>
                      {cell.label}
                    </span>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => openCreateModal(cell.dateStr)}
                        className="rounded p-0.5 text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-card)] hover:text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)] cursor-pointer"
                        title="Add event"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {dayEvents.length === 0 ? (
                    <p className="text-[11px] text-[var(--tt-text-secondary)] italic">No events</p>
                  ) : (
                    <div className="space-y-1.5">
                      {dayEvents.map((ev) => {
                        const catMeta = getEventCategoryMeta(ev.category);
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => {
                              setShowDeleteConfirm(false);
                              setSelectedEvent(ev);
                            }}
                            className={`w-full rounded-lg border p-2 text-left text-xs cursor-pointer hover:shadow-2xs ${catMeta.badgeClass}`}
                          >
                            <div className="font-semibold truncate">{ev.title}</div>
                            <div className="text-[10px] opacity-80 mt-0.5">
                              {ev.startTime} – {ev.endTime}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Event Details Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between border-b border-[var(--tt-border)] pb-3">
              <div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    getEventCategoryMeta(selectedEvent.category).badgeClass
                  }`}
                >
                  <Tag className="h-3 w-3" />
                  {getEventCategoryMeta(selectedEvent.category).label}
                </span>
                <h4 className="mt-2 text-lg font-bold text-[var(--tt-text-primary)]">{selectedEvent.title}</h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="rounded-lg p-1 text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-secondary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-[var(--tt-text-secondary)]">
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-[var(--tt-text-secondary)]" />
                <span className="font-semibold text-[var(--tt-text-primary)]">{selectedEvent.date}</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[var(--tt-text-secondary)]" />
                <span>
                  {selectedEvent.startTime} – {selectedEvent.endTime} IST
                </span>
              </div>
              {selectedEvent.description && (
                <p className="mt-2 rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-main)] p-3 text-xs text-[var(--tt-text-primary)] whitespace-pre-line">
                  {selectedEvent.description}
                </p>
              )}
              <p className="text-[11px] text-[var(--tt-text-secondary)] pt-1">
                Scheduled by {selectedEvent.createdByName}
              </p>
            </div>

            {showDeleteConfirm ? (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300 space-y-2">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                  <span>Delete this event permanently?</span>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(false)}
                    className="rounded-lg border border-[var(--tt-border)] bg-[var(--tt-bg-card)] px-3 py-1 text-[var(--tt-text-primary)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDeleteEvent}
                    className="rounded-lg bg-rose-600 px-3 py-1 font-semibold text-white hover:bg-rose-500"
                  >
                    {deleting ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                </div>
              </div>
            ) : (
              isAdmin && (
                <div className="flex items-center justify-end gap-2 border-t border-[var(--tt-border)] pt-3">
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedEvent)}
                    className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* Create / Edit Event Modal (Admin Only) */}
      {isFormOpen && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--tt-border)] pb-3">
              <h3 className="text-base font-semibold text-[var(--tt-text-primary)]">
                {editingEventId ? 'Edit Calendar Event' : 'Schedule New Event'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="rounded-lg p-1 text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-secondary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveEvent} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-[var(--tt-text-secondary)]">
                  Event Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Weekly Sprint Sync"
                  className="mt-1 w-full rounded-xl border border-[var(--tt-border)] px-3 py-2 text-sm text-[var(--tt-text-primary)] focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase text-[var(--tt-text-secondary)]">
                    Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--tt-border)] px-3 py-2 text-sm text-[var(--tt-text-primary)] focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-[var(--tt-text-secondary)]">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as EventCategory)}
                    className="mt-1 w-full rounded-xl border border-[var(--tt-border)] px-3 py-2 text-sm text-[var(--tt-text-primary)] bg-[var(--tt-bg-card)] focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                  >
                    {EVENT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase text-[var(--tt-text-secondary)]">
                    Start Time <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--tt-border)] px-3 py-2 text-sm text-[var(--tt-text-primary)] focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-[var(--tt-text-secondary)]">
                    End Time <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--tt-border)] px-3 py-2 text-sm text-[var(--tt-text-primary)] focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[var(--tt-text-secondary)]">
                  Description
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Agenda, meeting link, or notes..."
                  className="mt-1 w-full rounded-xl border border-[var(--tt-border)] px-3 py-2 text-sm text-[var(--tt-text-primary)] focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[var(--tt-border)] pt-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setIsFormOpen(false)}
                  className="rounded-xl border border-[var(--tt-border)] px-4 py-2 text-xs font-semibold text-[var(--tt-text-primary)] hover:bg-[var(--tt-bg-main)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer disabled:opacity-50"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  <span>{editingEventId ? 'Save Changes' : 'Create Event'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
