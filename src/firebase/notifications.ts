import {
  collection,
  doc,
  getDocs,
  updateDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  writeBatch,
  runTransaction,
} from 'firebase/firestore';
import { db, NotificationDocument, CalendarEventDocument } from './firebase';
import { getISTDateString } from '../utils/pureDateUtils';
import { toDateObject } from '../utils/dateUtils';

/**
 * Subscribe to the current user's notifications in real time.
 */
export const subscribeToNotifications = (
  userEmail: string,
  onNotifications: (items: NotificationDocument[]) => void,
  onError?: (err: Error) => void
) => {
  const email = userEmail.toLowerCase().trim();
  const q = query(collection(db, 'notifications'), where('userEmail', '==', email));

  return onSnapshot(
    q,
    (snap) => {
      const list: NotificationDocument[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as NotificationDocument),
      }));

      // Sort newest first
      list.sort((a, b) => {
        const aMs = toDateObject(a.createdAt)?.getTime() || 0;
        const bMs = toDateObject(b.createdAt)?.getTime() || 0;
        return bMs - aMs;
      });

      onNotifications(list);
    },
    (err) => {
      console.error('Error listening to notifications:', err);
      if (onError) onError(err);
    }
  );
};

/**
 * Mark a single notification as read.
 */
export const markNotificationAsRead = async (notificationId: string) => {
  const docRef = doc(db, 'notifications', notificationId);
  await updateDoc(docRef, { read: true });
};

/**
 * Mark all unread notifications for the user as read in one batch.
 */
export const markAllNotificationsAsRead = async (notifications: NotificationDocument[]) => {
  const unread = notifications.filter((n) => !n.read && n.id);
  if (unread.length === 0) return;

  const batch = writeBatch(db);
  unread.forEach((n) => {
    batch.update(doc(db, 'notifications', n.id!), { read: true });
  });
  await batch.commit();
};

/**
 * Spark-compatible 1-day-before reminder sync:
 * Checks real calendarEvents scheduled for tomorrow (IST) and creates a deterministic
 * in-app notification if one does not already exist for this user & event.
 * Note: Runs when the user opens the dashboard (does not run offline/closed).
 */
export const syncUpcomingEventReminders = async (userEmail: string) => {
  const email = userEmail.toLowerCase().trim();
  if (!email) return;

  const todayIST = getISTDateString();
  const [y, m, d] = todayIST.split('-').map(Number);
  const nextUtc = new Date(Date.UTC(y, m - 1, d + 1, 12, 0, 0));
  const tomorrowIST = `${nextUtc.getUTCFullYear()}-${String(nextUtc.getUTCMonth() + 1).padStart(
    2,
    '0'
  )}-${String(nextUtc.getUTCDate()).padStart(2, '0')}`;

  try {
    const eventsQuery = query(
      collection(db, 'calendarEvents'),
      where('date', '==', tomorrowIST)
    );
    const snap = await getDocs(eventsQuery);
    if (snap.empty) return;

    for (const evDoc of snap.docs) {
      const ev = evDoc.data() as CalendarEventDocument;
      const reminderId = `${email}_reminder_${evDoc.id}`;
      const notifRef = doc(db, 'notifications', reminderId);
      try {
        await runTransaction(db, async (tx) => {
          const existing = await tx.get(notifRef);
          if (existing.exists()) {
            return; // Already exists; preserve read status and createdAt
          }
          tx.set(notifRef, {
            userEmail: email,
            title: `Tomorrow: ${ev.title}`,
            message: `Scheduled for ${ev.date} (${ev.startTime} - ${ev.endTime} IST)`,
            type: 'event_reminder',
            relatedEventId: evDoc.id,
            relatedDate: ev.date,
            read: false,
            createdAt: serverTimestamp(),
          });
        });
      } catch (txErr) {
        // Ignore duplicate/race errors without failing dashboard load
        console.warn(`Skipped reminder ${reminderId}:`, txErr);
      }
    }
  } catch (err) {
    console.warn('Could not sync upcoming event reminders:', err);
  }
};
