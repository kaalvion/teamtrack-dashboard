import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, CalendarEventDocument, EventCategory } from './firebase';
import { ALLOWED_GOOGLE_ACCOUNTS } from '../utils/teamConstants';

export const EVENT_CATEGORIES: Array<{
  value: EventCategory;
  label: string;
  badgeClass: string;
}> = [
  { value: 'meeting', label: 'Meeting', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  { value: 'deadline', label: 'Deadline', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  { value: 'milestone', label: 'Milestone', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { value: 'reminder', label: 'Reminder', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'other', label: 'Other', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
];

export const getEventCategoryMeta = (category: EventCategory) => {
  return EVENT_CATEGORIES.find((c) => c.value === category) || EVENT_CATEGORIES[4];
};

export interface CalendarEventInput {
  title: string;
  description?: string;
  date: string;
  startTime: string;
  endTime: string;
  category: EventCategory;
}

/**
 * Pure validation helper for calendar event inputs.
 */
export const validateCalendarEventInput = (input: CalendarEventInput): string | null => {
  const title = (input.title || '').trim();
  if (!title || title.length > 120) {
    return 'Event title is required and must be 120 characters or less.';
  }

  if (!input.date || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    return 'Please select a valid event date (YYYY-MM-DD).';
  }

  if (!input.startTime || !/^\d{2}:\d{2}$/.test(input.startTime)) {
    return 'Please provide a valid start time (HH:MM).';
  }

  if (!input.endTime || !/^\d{2}:\d{2}$/.test(input.endTime)) {
    return 'Please provide a valid end time (HH:MM).';
  }

  if (input.endTime <= input.startTime) {
    return 'End time must be after start time.';
  }

  if (input.description && input.description.trim().length > 1000) {
    return 'Description must be 1000 characters or less.';
  }

  return null;
};

/**
 * Real-time subscription to all team calendar events.
 */
export const subscribeToCalendarEvents = (
  onEvents: (events: CalendarEventDocument[]) => void,
  onError?: (err: Error) => void
) => {
  const colRef = collection(db, 'calendarEvents');
  return onSnapshot(
    colRef,
    (snap) => {
      const list: CalendarEventDocument[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as CalendarEventDocument),
      }));
      // Sort chronologically by date then startTime
      list.sort((a, b) => {
        if (a.date !== b.date) return a.date > b.date ? 1 : -1;
        return a.startTime > b.startTime ? 1 : -1;
      });
      onEvents(list);
    },
    (err) => {
      console.error('Error listening to calendar events:', err);
      if (onError) onError(err);
    }
  );
};

/**
 * Create a new calendar event (Admin only) and notify team members.
 */
export const createCalendarEvent = async (
  input: CalendarEventInput,
  creatorEmail: string,
  creatorName: string
) => {
  const err = validateCalendarEventInput(input);
  if (err) throw new Error(err);

  const now = serverTimestamp();
  const payload = {
    title: input.title.trim(),
    description: (input.description || '').trim(),
    date: input.date,
    startTime: input.startTime,
    endTime: input.endTime,
    category: input.category,
    createdByEmail: creatorEmail.toLowerCase().trim(),
    createdByName: creatorName || 'Admin',
    createdAt: now,
    updatedAt: now,
  };

  const docRef = await addDoc(collection(db, 'calendarEvents'), payload);

  // Best-effort Spark-compatible in-app notification for team members
  try {
    const batch = writeBatch(db);
    Object.keys(ALLOWED_GOOGLE_ACCOUNTS).forEach((memberEmail) => {
      if (memberEmail === creatorEmail.toLowerCase().trim()) return;
      const notifRef = doc(collection(db, 'notifications'));
      batch.set(notifRef, {
        userEmail: memberEmail,
        title: `New Event: ${payload.title}`,
        message: `${payload.date} (${payload.startTime} - ${payload.endTime})`,
        type: 'event_created',
        relatedEventId: docRef.id,
        relatedDate: payload.date,
        read: false,
        createdAt: now,
      });
    });
    await batch.commit();
  } catch (notifErr) {
    console.warn('Could not dispatch event_created notifications:', notifErr);
  }

  return docRef;
};

/**
 * Update an existing calendar event (Admin only).
 */
export const updateCalendarEvent = async (eventId: string, input: CalendarEventInput) => {
  const err = validateCalendarEventInput(input);
  if (err) throw new Error(err);

  const docRef = doc(db, 'calendarEvents', eventId);
  await updateDoc(docRef, {
    title: input.title.trim(),
    description: (input.description || '').trim(),
    date: input.date,
    startTime: input.startTime,
    endTime: input.endTime,
    category: input.category,
    updatedAt: serverTimestamp(),
  });
};

/**
 * Delete a calendar event (Admin only).
 */
export const deleteCalendarEvent = async (eventId: string) => {
  const docRef = doc(db, 'calendarEvents', eventId);
  await deleteDoc(docRef);
};
