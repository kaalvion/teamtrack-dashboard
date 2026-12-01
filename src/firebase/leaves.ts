import {
  collection,
  doc,
  query,
  where,
  onSnapshot,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import {
  db,
  functions,
  LeaveDocument,
  AccountLockDocument,
} from './firebase';

/**
 * Call Cloud Function: applyLeave
 */
export const callApplyLeave = async (params: { date: string; reason: string }) => {
  const fn = httpsCallable<
    { date: string; reason: string },
    { success: boolean; leaveId: string; date: string; status: string }
  >(functions, 'applyLeave');
  const res = await fn(params);
  return res.data;
};

/**
 * Call Cloud Function: cancelLeave
 */
export const callCancelLeave = async (params: { leaveId: string }) => {
  const fn = httpsCallable<
    { leaveId: string },
    { success: boolean; leaveId: string; status: string }
  >(functions, 'cancelLeave');
  const res = await fn(params);
  return res.data;
};

/**
 * Call Cloud Function: adminReviewLeave (Admin only)
 */
export const callAdminReviewLeave = async (params: {
  leaveId: string;
  decision: 'approved' | 'rejected';
  reviewNote?: string;
}) => {
  const fn = httpsCallable<
    { leaveId: string; decision: 'approved' | 'rejected'; reviewNote?: string },
    {
      success: boolean;
      leaveId: string;
      status: string;
      lockedAccount?: boolean;
      monthlyCountedDays?: number;
    }
  >(functions, 'adminReviewLeave');
  const res = await fn(params);
  return res.data;
};

/**
 * Call Cloud Function: adminUnlockMember (Admin only)
 */
export const callAdminUnlockMember = async (params: {
  targetEmail: string;
  unlockReason?: string;
}) => {
  const fn = httpsCallable<
    { targetEmail: string; unlockReason?: string },
    { success: boolean; targetEmail: string; unlocked: boolean }
  >(functions, 'adminUnlockMember');
  const res = await fn(params);
  return res.data;
};

/**
 * Subscribe to leaves:
 * - Member: queries where("userEmail", "==", myEmail)
 * - Admin: queries all leaves
 */
export const subscribeToLeaves = (
  options: { userEmail: string; isAdmin: boolean },
  onLeaves: (leaves: LeaveDocument[]) => void,
  onError?: (err: Error) => void
) => {
  const leavesRef = collection(db, 'leaves');
  const q = options.isAdmin
    ? leavesRef
    : query(leavesRef, where('userEmail', '==', options.userEmail.toLowerCase().trim()));

  return onSnapshot(
    q,
    (snap) => {
      const list: LeaveDocument[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as LeaveDocument),
      }));
      // Sort newest leave date first
      list.sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));
      onLeaves(list);
    },
    (err) => {
      console.error('Error listening to leaves:', err);
      if (onError) onError(err);
    }
  );
};

/**
 * Subscribe to a single user's accountLocks/{email} document
 */
export const subscribeToMyAccountLock = (
  userEmail: string,
  onLock: (lockDoc: AccountLockDocument | null) => void,
  onError?: (err: Error) => void
) => {
  const email = userEmail.toLowerCase().trim();
  const docRef = doc(db, 'accountLocks', email);

  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        onLock({ id: snap.id, ...(snap.data() as AccountLockDocument) });
      } else {
        onLock(null);
      }
    },
    (err) => {
      console.error('Error listening to account lock:', err);
      if (onError) onError(err);
    }
  );
};

/**
 * Subscribe to all accountLocks documents (Admin only)
 */
export const subscribeToAllAccountLocks = (
  onLocks: (locks: AccountLockDocument[]) => void,
  onError?: (err: Error) => void
) => {
  const locksRef = collection(db, 'accountLocks');

  return onSnapshot(
    locksRef,
    (snap) => {
      const list: AccountLockDocument[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as AccountLockDocument),
      }));
      onLocks(list);
    },
    (err) => {
      console.error('Error listening to all account locks:', err);
      if (onError) onError(err);
    }
  );
};
