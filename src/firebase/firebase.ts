import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, Timestamp, FieldValue } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';
import { ATTENDANCE_CONFIG } from '../config/attendance';

/**
 * ============================================================================
 * FIRESTORE SECURITY RULES
 * ============================================================================
 * Paste the following rules into your Firebase Console:
 * Firebase Console -> Firestore Database -> Rules -> Publish
 *
 * rules_version = '2';
 * service cloud.firestore {
 *   match /databases/{database}/documents {
 *     function isAuthenticated() {
 *       return request.auth != null;
 *     }
 *
 *     function isAdmin() {
 *       return isAuthenticated() && request.auth.uid == 'PlOcmP9KKLc1lf8ROjIflAyYcME3'; // Kaalvion Admin (kaalvion@gmail.com)
 *     }
 *
 *     function isTeamMember() {
 *       return isAuthenticated() && (
 *         request.auth.uid == 'YAeP6c3JHtRj6aJzIUuHLNJsqL13' || // Harshal Bhagat (harshal@gmail.com)
 *         request.auth.uid == 'ey0O1eJCHxd6Mn2y6KKRYTQvLWh2' || // Swayam Thakur (swayam@gmail.com)
 *         request.auth.uid == 'pYffmarasycB7klDJ1eaGjM9xvo2' || // Daksh Patil (daksh@gmail.com)
 *         request.auth.uid == 'ml4FyajmXDZqeSYKHy9ycrTtJfU2'    // Atharv Bhagat (atharv@gmail.com)
 *       );
 *     }
 *
 *     function isAuthorizedUser() {
 *       return isTeamMember() || isAdmin();
 *     }
 *
 *     match /users/{userId} {
 *       allow read: if isAuthorizedUser();
 *       allow write: if isAuthorizedUser() && (request.auth.uid == userId || isAdmin());
 *     }
 *
 *     match /tasks/{taskId} {
 *       allow read, create, update: if isAuthorizedUser();
 *       allow delete: if false; // Permanent deletion disabled to safeguard audit trail
 *     }
 *   }
 * }
 * ============================================================================
 */

// Validate and load Firebase configuration from Vite environment variables
const getEnvVar = (key: string): string => {
  const value = import.meta.env[key];
  if (!value) {
    throw new Error(`Missing required Firebase environment variable: ${key}. Please check your .env file.`);
  }
  return value;
};

export const firebaseConfig = {
  apiKey: getEnvVar('VITE_FIREBASE_API_KEY'),
  authDomain: getEnvVar('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: getEnvVar('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: getEnvVar('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: getEnvVar('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: getEnvVar('VITE_FIREBASE_APP_ID'),
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || undefined
};

// Initialize Firebase App
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Firebase Authentication
export const auth = getAuth(app);

// Initialize Cloud Firestore with persistent local cache for instant reads and responsive writes
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager()
  })
});

// Initialize Firebase Functions client
export const functions = getFunctions(app, ATTENDANCE_CONFIG.FUNCTIONS_REGION);

// ============================================================================
// Firestore Data Types & Interfaces
// ============================================================================

/**
 * Phase 3: Daily Updates Schema
 * /dailyUpdates/{email}_{YYYY-MM-DD}
 */
export interface DailyUpdateDocument {
  id?: string;
  userEmail: string;
  userName: string;
  date: string; // YYYY-MM-DD
  summary: string;
  hoursWorked?: number | null;
  taskIds?: string[];
  createdAt: Timestamp | FieldValue | null;
  updatedAt: Timestamp | FieldValue | null;
}

/**
 * Phase 3: Attendance Schema
 * /attendance/{email}_{YYYY-MM-DD}
 */
export interface AttendanceDocument {
  id?: string;
  userEmail: string;
  userName: string;
  date: string; // YYYY-MM-DD
  status: 'present' | 'absent' | 'leave';
  source: 'daily_update' | 'auto_job' | 'admin' | 'leave_approval';
  createdAt: Timestamp | FieldValue | null;
  updatedAt?: Timestamp | FieldValue | null;
}

/**
 * Phase 4: Leave Application Schema
 * /leaves/{email}_{YYYY-MM-DD}
 */
export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface LeaveDocument {
  id?: string;
  userEmail: string;
  userName: string;
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  reason: string;
  status: LeaveStatus;
  reviewedByEmail?: string | null;
  reviewedAt?: Timestamp | FieldValue | null;
  reviewNote?: string | null;
  cancelledAt?: Timestamp | FieldValue | null;
  createdAt: Timestamp | FieldValue | null;
  updatedAt: Timestamp | FieldValue | null;
}

/**
 * Phase 4: Account Lock Schema
 * /accountLocks/{email}
 */
export interface LockHistoryEntry {
  lockStartDate: string;
  lockStartedAt: Timestamp | FieldValue | null;
  lockExpiresAt: Timestamp | FieldValue | null;
  lockReason: string;
  triggeredByMonth: string;
  triggeredCountedDays: number;
  unlockedByEmail?: string | null;
  unlockedAt?: Timestamp | FieldValue | null;
  unlockReason?: string | null;
}

export interface AccountLockDocument {
  id?: string;
  userEmail: string;
  userName: string;
  isLocked: boolean;
  lockStartDate?: string | null;
  lockStartedAt?: Timestamp | FieldValue | null;
  lockExpiresAt?: Timestamp | FieldValue | null;
  lockReason?: string | null;
  triggeredByMonth?: string | null;
  triggeredCountedDays?: number | null;
  unlockedByEmail?: string | null;
  unlockedAt?: Timestamp | FieldValue | null;
  unlockReason?: string | null;
  lockHistory?: LockHistoryEntry[];
  updatedAt?: Timestamp | FieldValue | null;
}

/**
 * Phase 5: Calendar Events Schema
 * /calendarEvents/{eventId}
 */
export type EventCategory =
  | 'meeting'
  | 'deadline'
  | 'milestone'
  | 'reminder'
  | 'other';

export interface CalendarEventDocument {
  id?: string;
  title: string;
  description?: string;
  date: string; // YYYY-MM-DD (IST)
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  category: EventCategory;
  createdByEmail: string;
  createdByName: string;
  createdAt: Timestamp | FieldValue | null;
  updatedAt: Timestamp | FieldValue | null;
}

/**
 * Phase 5: Notifications Schema
 * /notifications/{notificationId}
 */
export type NotificationType = 'event_reminder' | 'event_created' | 'system';

export interface NotificationDocument {
  id?: string;
  userEmail: string;
  title: string;
  message: string;
  type: NotificationType;
  relatedEventId?: string | null;
  relatedDate?: string | null;
  read: boolean;
  createdAt: Timestamp | FieldValue | null;
}

/**
 * Phase 3: Company Holiday Schema
 * /companyHolidays/{YYYY-MM-DD}
 */
export interface CompanyHolidayDocument {
  date: string; // YYYY-MM-DD
  name: string;
  createdByEmail: string;
  createdAt?: Timestamp | FieldValue | null;
}

/**
 * users collection schema:
 * {userId} -> { name, email, role, status, photoURL, createdAt, updatedAt }
 */
export interface UserDocument {
  name: string;
  email: string;
  role: "admin" | "member";
  status: "active" | "suspended" | "pending";
  photoURL?: string | null;
  createdAt: Timestamp | FieldValue | null;
  updatedAt?: Timestamp | FieldValue | null;
}

/**
 * tasks collection schema:
 * {taskId} -> { title, description, assignedTo, assignedToEmail, assignedBy, createdByEmail, status, priority, createdAt, completedAt, notes }
 */
export interface TaskDocument {
  title: string;
  description: string;
  assignedTo: string; // member display name
  assignedToEmail: string; // member lowercase email (ownership key)
  assignedBy: string; // creator display name or email
  createdByEmail: string; // creator lowercase email
  status: "pending" | "in-progress" | "completed";
  priority: "low" | "medium" | "high";
  createdAt: Timestamp;
  completedAt: Timestamp | null;
  dueDate?: string | null; // Target completion date YYYY-MM-DD
  extendedDate?: string | null; // Extended deadline date YYYY-MM-DD
  notes?: string;
}

