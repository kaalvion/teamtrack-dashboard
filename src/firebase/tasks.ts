import {
  collection,
  addDoc,
  updateDoc,
  doc,
  onSnapshot,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db, TaskDocument } from './firebase';
import { ALLOWED_GOOGLE_ACCOUNTS, MEMBER_NAME_TO_EMAIL } from '../utils/teamConstants';

export interface TaskItem extends TaskDocument {
  id: string;
  deleted?: boolean;
}

export type TaskStatus = 'pending' | 'in-progress' | 'completed';
export type TaskPriority = 'low' | 'medium' | 'high';

export interface TaskSyncMetadata {
  hasPendingWrites: boolean;
  fromCache: boolean;
}

export interface TaskSubscriptionOptions {
  userEmail: string;
  isAdmin: boolean;
}

/**
 * Real-time listener for active tasks from Firestore.
 * For Members: Queries strictly where("assignedToEmail", "==", currentUserEmail).
 * For Admin: Queries all tasks.
 */
export const subscribeToTasks = (
  options: TaskSubscriptionOptions,
  callback: (tasks: TaskItem[], metadata: TaskSyncMetadata) => void,
  onError?: (error: Error) => void
) => {
  const tasksRef = collection(db, 'tasks');
  const userEmail = (options.userEmail || '').toLowerCase().trim();

  const q = options.isAdmin
    ? tasksRef
    : query(tasksRef, where('assignedToEmail', '==', userEmail));

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const metadata: TaskSyncMetadata = {
        hasPendingWrites: snapshot.metadata.hasPendingWrites,
        fromCache: snapshot.metadata.fromCache,
      };

      const tasks: TaskItem[] = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data({ serverTimestamps: 'estimate' }) as TaskDocument & { deleted?: boolean }),
        }))
        .filter((t) => !t.deleted); // Exclude soft-deleted tasks from active view

      callback(tasks, metadata);
    },
    (error) => {
      console.error('Error fetching tasks from Firestore:', error);
      if (onError) onError(error);
    }
  );
};

/**
 * Real-time listener for ALL tasks including deleted ones (for History / Archives).
 * For Members: Queries strictly where("assignedToEmail", "==", currentUserEmail).
 * For Admin: Queries all tasks.
 */
export const subscribeToAllTasks = (
  options: TaskSubscriptionOptions,
  callback: (tasks: TaskItem[], metadata: TaskSyncMetadata) => void,
  onError?: (error: Error) => void
) => {
  const tasksRef = collection(db, 'tasks');
  const userEmail = (options.userEmail || '').toLowerCase().trim();

  const q = options.isAdmin
    ? tasksRef
    : query(tasksRef, where('assignedToEmail', '==', userEmail));

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const metadata: TaskSyncMetadata = {
        hasPendingWrites: snapshot.metadata.hasPendingWrites,
        fromCache: snapshot.metadata.fromCache,
      };

      const tasks: TaskItem[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data({ serverTimestamps: 'estimate' }) as TaskDocument & { deleted?: boolean }),
      }));

      callback(tasks, metadata);
    },
    (error) => {
      console.error('Error fetching all tasks from Firestore:', error);
      if (onError) onError(error);
    }
  );
};

/**
 * Create a new daily task with server timestamp for createdAt and default pending status.
 * Enforces ownership:
 * - For a member: assignedToEmail is ALWAYS forced to their own email.
 * - For an admin: assignedToEmail is derived from the chosen member's email in teamConstants.ts.
 */
export const createTask = async (
  title: string,
  description: string,
  assignedToName: string,
  creatorEmail: string,
  creatorName: string,
  isAdmin: boolean,
  priority: TaskPriority = 'medium',
  notes?: string,
  dueDate?: string | null,
  extendedDate?: string | null
) => {
  const tasksRef = collection(db, 'tasks');
  const creatorEmailClean = (creatorEmail || '').toLowerCase().trim();

  let finalAssignedToEmail: string;
  let finalAssignedToName: string;

  if (isAdmin) {
    // Admin can choose another member from the dropdown
    finalAssignedToEmail = MEMBER_NAME_TO_EMAIL[assignedToName] || creatorEmailClean;
    finalAssignedToName = assignedToName;
  } else {
    // Member can ONLY create tasks for themselves
    finalAssignedToEmail = creatorEmailClean;
    finalAssignedToName = ALLOWED_GOOGLE_ACCOUNTS[creatorEmailClean]?.name || creatorName;
  }

  const newTask: Omit<TaskDocument, 'createdAt'> & {
    createdAt: any;
    deleted: boolean;
  } = {
    title,
    description: description || '',
    assignedTo: finalAssignedToName,
    assignedToEmail: finalAssignedToEmail.toLowerCase(),
    assignedBy: creatorName || 'Team Member',
    createdByEmail: creatorEmailClean,
    status: 'pending' as TaskStatus,
    priority,
    notes: notes || '',
    dueDate: dueDate || null,
    extendedDate: extendedDate || null,
    createdAt: serverTimestamp(),
    completedAt: null,
    deleted: false,
  };

  const docRef = await addDoc(tasksRef, newTask);
  return docRef;
};

/**
 * Update task status (e.g. pending -> in-progress -> completed, or reopen back to pending).
 */
export const updateTaskStatus = async (taskId: string, newStatus: TaskStatus) => {
  const taskRef = doc(db, 'tasks', taskId);
  const isCompleted = newStatus === 'completed';
  await updateDoc(taskRef, {
    status: newStatus,
    completedAt: isCompleted ? serverTimestamp() : null,
  });
};

/**
 * Update task details in Edit mode.
 * Note: Never modifies assignedToEmail, createdByEmail, or createdAt.
 */
export const updateTaskDetails = async (
  taskId: string,
  updates: Partial<{
    title: string;
    description: string;
    assignedTo: string;
    priority: TaskPriority;
    status: TaskStatus;
    notes?: string;
    dueDate?: string | null;
    extendedDate?: string | null;
  }>,
  newAssignedToEmail?: string
) => {
  const taskRef = doc(db, 'tasks', taskId);
  const updatePayload: Record<string, any> = { ...updates };
  
  // If admin changed assignedTo, also update assignedToEmail
  if (newAssignedToEmail) {
    updatePayload.assignedToEmail = newAssignedToEmail.toLowerCase();
  }

  if (updates.status) {
    updatePayload.completedAt = updates.status === 'completed' ? serverTimestamp() : null;
  }

  await updateDoc(taskRef, updatePayload);
};

/**
 * Soft-delete a task: sets deleted: true and timestamp for audit preservation.
 */
export const softDeleteTask = async (taskId: string) => {
  const taskRef = doc(db, 'tasks', taskId);
  await updateDoc(taskRef, {
    deleted: true,
    deletedAt: serverTimestamp(),
  });
};

/**
 * Restore a soft-deleted task.
 */
export const restoreTask = async (taskId: string) => {
  const taskRef = doc(db, 'tasks', taskId);
  await updateDoc(taskRef, {
    deleted: false,
    deletedAt: null,
  });
};
