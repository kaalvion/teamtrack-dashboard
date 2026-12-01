import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions, DailyUpdateDocument, AttendanceDocument, CompanyHolidayDocument } from './firebase';

/**
 * Call server-side Cloud Function saveDailyUpdate
 */
export const callSaveDailyUpdate = async (params: {
  summary: string;
  hoursWorked?: number | null;
  taskIds?: string[];
}) => {
  const saveFn = httpsCallable<{
    summary: string;
    hoursWorked?: number | null;
    taskIds?: string[];
  }, {
    success: boolean;
    docKey: string;
    date: string;
    userEmail: string;
    status: string;
  }>(functions, 'saveDailyUpdate');

  const result = await saveFn(params);
  return result.data;
};

/**
 * Call server-side Cloud Function adminSetAttendance (Admin only)
 */
export const callAdminSetAttendance = async (params: {
  email: string;
  date: string;
  status: 'present' | 'absent';
}) => {
  const adminFn = httpsCallable<{
    email: string;
    date: string;
    status: 'present' | 'absent';
  }, {
    success: boolean;
    docKey: string;
    date: string;
    targetEmail: string;
    status: string;
  }>(functions, 'adminSetAttendance');

  const result = await adminFn(params);
  return result.data;
};

/**
 * Subscribe to today's daily update for a specific user.
 */
export const subscribeToTodayUpdate = (
  userEmail: string,
  todayIST: string,
  onUpdate: (docData: DailyUpdateDocument | null) => void,
  onError?: (err: Error) => void
) => {
  const docKey = `${userEmail.toLowerCase().trim()}_${todayIST}`;
  const docRef = doc(db, 'dailyUpdates', docKey);

  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        onUpdate({ id: snap.id, ...(snap.data() as DailyUpdateDocument) });
      } else {
        onUpdate(null);
      }
    },
    (err) => {
      console.error('Error listening to today update:', err);
      if (onError) onError(err);
    }
  );
};

/**
 * Subscribe to recent daily updates for a user (last N days).
 */
export const subscribeToUserUpdates = (
  userEmail: string,
  onUpdates: (updates: DailyUpdateDocument[]) => void,
  onError?: (err: Error) => void
) => {
  const updatesRef = collection(db, 'dailyUpdates');
  const q = query(
    updatesRef,
    where('userEmail', '==', userEmail.toLowerCase().trim())
  );

  return onSnapshot(
    q,
    (snap) => {
      const docs: DailyUpdateDocument[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as DailyUpdateDocument),
      }));
      // Sort newest first by date string
      docs.sort((a, b) => (b.date > a.date ? 1 : -1));
      onUpdates(docs);
    },
    (err) => {
      console.error('Error fetching user updates:', err);
      if (onError) onError(err);
    }
  );
};

/**
 * Subscribe to attendance records for a user or for all users (if admin).
 */
export const subscribeToAttendance = (
  options: { userEmail: string; isAdmin: boolean },
  onRecords: (records: AttendanceDocument[]) => void,
  onError?: (err: Error) => void
) => {
  const attRef = collection(db, 'attendance');
  const q = options.isAdmin
    ? attRef
    : query(attRef, where('userEmail', '==', options.userEmail.toLowerCase().trim()));

  return onSnapshot(
    q,
    (snap) => {
      const records: AttendanceDocument[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as AttendanceDocument),
      }));
      onRecords(records);
    },
    (err) => {
      console.error('Error listening to attendance:', err);
      if (onError) onError(err);
    }
  );
};

/**
 * Subscribe to company holidays list.
 */
export const subscribeToCompanyHolidays = (
  onHolidays: (holidays: CompanyHolidayDocument[]) => void,
  onError?: (err: Error) => void
) => {
  const colRef = collection(db, 'companyHolidays');
  return onSnapshot(
    colRef,
    (snap) => {
      const list: CompanyHolidayDocument[] = snap.docs.map((d) => ({
        ...(d.data() as CompanyHolidayDocument),
      }));
      list.sort((a, b) => (a.date > b.date ? 1 : -1));
      onHolidays(list);
    },
    (err) => {
      console.error('Error listening to company holidays:', err);
      if (onError) onError(err);
    }
  );
};

/**
 * Add a company holiday (Admin only).
 */
export const addCompanyHoliday = async (date: string, name: string, createdByEmail: string) => {
  const docRef = doc(db, 'companyHolidays', date);
  await setDoc(docRef, {
    date,
    name: name.trim(),
    createdByEmail: createdByEmail.toLowerCase().trim(),
    createdAt: serverTimestamp(),
  });
};

/**
 * Delete a company holiday (Admin only).
 */
export const deleteCompanyHoliday = async (date: string) => {
  const docRef = doc(db, 'companyHolidays', date);
  await deleteDoc(docRef);
};
