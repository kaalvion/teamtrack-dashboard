import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Calendar, Loader2, Inbox } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../firebase/AuthContext';
import {
  subscribeToNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  syncUpcomingEventReminders,
} from '../firebase/notifications';
import { NotificationDocument } from '../firebase/firebase';
import { formatDateTime } from '../utils/dateUtils';
import { useToast } from './ToastContext';

export const NotificationBell: React.FC = () => {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const userEmail = (currentUser?.email || '').toLowerCase().trim();
  const [notifications, setNotifications] = useState<NotificationDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!userEmail) return;
    setLoading(true);

    // Sync 1-day-before reminders for real scheduled events
    syncUpcomingEventReminders(userEmail);

    const unsub = subscribeToNotifications(
      userEmail,
      (items) => {
        setNotifications(items);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return () => unsub();
  }, [userEmail]);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkRead = async (notif: NotificationDocument) => {
    try {
      if (!notif.read && notif.id) {
        await markNotificationAsRead(notif.id);
      }
      if (notif.relatedEventId || notif.relatedDate) {
        setOpen(false);
        navigate('/calendar');
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to update notification.', 'error');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      setMarkingAll(true);
      await markAllNotificationsAsRead(notifications);
    } catch (err: any) {
      showToast(err?.message || 'Failed to mark all as read.', 'error');
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-main)] text-[var(--tt-text-primary)] hover:opacity-80 transition cursor-pointer"
        aria-label="Notifications"
        title="Notifications"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white ring-2 ring-[var(--tt-bg-secondary)]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] max-w-sm sm:w-96 rounded-2xl border border-[var(--tt-border)] bg-[var(--tt-bg-card)] shadow-2xl z-50 overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--tt-border)] px-4 py-3">
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-semibold text-[var(--tt-text-primary)]">Notifications</h4>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[#7855E9]/15 px-2 py-0.5 text-[11px] font-semibold text-[#6941C6] dark:text-[#A98BFF]">
                  {unreadCount} unread
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markingAll}
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#6941C6] dark:text-[#A98BFF] hover:opacity-80 cursor-pointer disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[var(--tt-border)]">
            {loading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-[var(--tt-text-secondary)]">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Loading notifications...</span>
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-10 px-4 text-center">
                <Inbox className="mx-auto h-6 w-6 text-[var(--tt-text-secondary)] opacity-50 mb-2" />
                <p className="text-xs font-medium text-[var(--tt-text-primary)]">You're all caught up!</p>
                <p className="text-[11px] text-[var(--tt-text-secondary)] mt-0.5">
                  No notifications yet.
                </p>
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleMarkRead(n)}
                  className={`w-full text-left px-4 py-3 flex items-start gap-3 transition hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer ${
                    !n.read ? 'bg-[#7855E9]/10' : ''
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      !n.read
                        ? 'bg-[#7855E9]/20 text-[#6941C6] dark:text-[#A98BFF]'
                        : 'bg-slate-500/10 text-[var(--tt-text-secondary)]'
                    }`}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-xs truncate ${
                          !n.read
                            ? 'font-semibold text-[var(--tt-text-primary)]'
                            : 'font-medium text-[var(--tt-text-secondary)]'
                        }`}
                      >
                        {n.title}
                      </p>
                      {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-[#7855E9]" />}
                    </div>
                    <p className="text-[11px] text-[var(--tt-text-secondary)] mt-0.5 line-clamp-2">
                      {n.message}
                    </p>
                    <p className="text-[10px] text-[var(--tt-text-secondary)] opacity-75 mt-1">
                      {formatDateTime(n.createdAt)}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
