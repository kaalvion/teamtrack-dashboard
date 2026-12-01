import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  initializeTestEnvironment,
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Firestore Security Rules Unit Tests (Phase 2 & Phase 3)
 */

const PROJECT_ID = 'web-dashboard-94647-test';

describe('Firestore Security Rules - Phase 3 Attendance & Daily Updates', () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    const rules = fs.readFileSync(path.resolve(__dirname, '../../firestore.rules'), 'utf8');
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules,
        host: '127.0.0.1',
        port: 8080,
      },
    });
  });

  afterAll(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  });

  beforeEach(async () => {
    if (testEnv) {
      await testEnv.clearFirestore();
      
      // Seed initial docs
      await testEnv.withSecurityRulesDisabled(async (context: any) => {
        const db = context.firestore();
        
        // Seed user docs
        await setDoc(doc(db, 'users', 'daksh-uid'), {
          name: 'Daksh Patil',
          email: 'daksh121930@gmail.com',
          role: 'admin',
          status: 'active',
        });
        await setDoc(doc(db, 'users', 'swayam-uid'), {
          name: 'Swayam Thakur',
          email: 'swayamthakur369@gmail.com',
          role: 'member',
          status: 'active',
        });

        // Seed Swayam's daily update and attendance
        await setDoc(doc(db, 'dailyUpdates', 'swayamthakur369@gmail.com_2026-12-01'), {
          userEmail: 'swayamthakur369@gmail.com',
          userName: 'Swayam Thakur',
          date: '2026-12-01',
          summary: 'Worked on dashboard',
        });

        await setDoc(doc(db, 'attendance', 'swayamthakur369@gmail.com_2026-12-01'), {
          userEmail: 'swayamthakur369@gmail.com',
          userName: 'Swayam Thakur',
          date: '2026-12-01',
          status: 'present',
          source: 'daily_update',
        });

        // Seed a company holiday
        await setDoc(doc(db, 'companyHolidays', '2026-12-25'), {
          date: '2026-12-25',
          name: 'Christmas',
          createdByEmail: 'daksh121930@gmail.com',
        });
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 1. Daily Updates & Attendance Read Privacy
  // ---------------------------------------------------------------------------
  it('member CAN read their own daily update and attendance', async () => {
    const swayamDb = testEnv
      .authenticatedContext('swayam-uid', { email: 'swayamthakur369@gmail.com' })
      .firestore();

    await assertSucceeds(getDoc(doc(swayamDb, 'dailyUpdates', 'swayamthakur369@gmail.com_2026-12-01')));
    await assertSucceeds(getDoc(doc(swayamDb, 'attendance', 'swayamthakur369@gmail.com_2026-12-01')));
  });

  it('member CANNOT read another members daily update or attendance', async () => {
    const harshalDb = testEnv
      .authenticatedContext('harshal-uid', { email: 'bhagatharshal49@gmail.com' })
      .firestore();

    await assertFails(getDoc(doc(harshalDb, 'dailyUpdates', 'swayamthakur369@gmail.com_2026-12-01')));
    await assertFails(getDoc(doc(harshalDb, 'attendance', 'swayamthakur369@gmail.com_2026-12-01')));
  });

  it('admin CAN read any members daily update and attendance', async () => {
    const adminDb = testEnv
      .authenticatedContext('daksh-uid', { email: 'daksh121930@gmail.com' })
      .firestore();

    await assertSucceeds(getDoc(doc(adminDb, 'dailyUpdates', 'swayamthakur369@gmail.com_2026-12-01')));
    await assertSucceeds(getDoc(doc(adminDb, 'attendance', 'swayamthakur369@gmail.com_2026-12-01')));
  });

  // ---------------------------------------------------------------------------
  // 2. Direct Client Writes to DailyUpdates and Attendance MUST BE BLOCKED
  // ---------------------------------------------------------------------------
  it('member CANNOT directly write to dailyUpdates or attendance from client SDK', async () => {
    const swayamDb = testEnv
      .authenticatedContext('swayam-uid', { email: 'swayamthakur369@gmail.com' })
      .firestore();

    await assertFails(
      setDoc(doc(swayamDb, 'dailyUpdates', 'swayamthakur369@gmail.com_2026-12-02'), {
        userEmail: 'swayamthakur369@gmail.com',
        summary: 'Direct client write attempt',
      })
    );

    await assertFails(
      setDoc(doc(swayamDb, 'attendance', 'swayamthakur369@gmail.com_2026-12-02'), {
        userEmail: 'swayamthakur369@gmail.com',
        status: 'present',
      })
    );
  });

  it('admin CANNOT directly write to dailyUpdates from client SDK (Functions Admin SDK required)', async () => {
    const adminDb = testEnv
      .authenticatedContext('daksh-uid', { email: 'daksh121930@gmail.com' })
      .firestore();

    await assertFails(
      setDoc(doc(adminDb, 'dailyUpdates', 'daksh121930@gmail.com_2026-12-02'), {
        userEmail: 'daksh121930@gmail.com',
        summary: 'Direct client write attempt',
      })
    );
  });

  // ---------------------------------------------------------------------------
  // 3. Company Holidays Permissions
  // ---------------------------------------------------------------------------
  it('member CAN read company holidays but CANNOT create or delete them', async () => {
    const swayamDb = testEnv
      .authenticatedContext('swayam-uid', { email: 'swayamthakur369@gmail.com' })
      .firestore();

    // Read allowed
    await assertSucceeds(getDoc(doc(swayamDb, 'companyHolidays', '2026-12-25')));

    // Create denied
    await assertFails(
      setDoc(doc(swayamDb, 'companyHolidays', '2027-01-01'), {
        date: '2027-01-01',
        name: 'New Year',
        createdByEmail: 'swayamthakur369@gmail.com',
      })
    );

    // Delete denied
    await assertFails(deleteDoc(doc(swayamDb, 'companyHolidays', '2026-12-25')));
  });

  it('admin CAN create and delete company holidays', async () => {
    const adminDb = testEnv
      .authenticatedContext('daksh-uid', { email: 'daksh121930@gmail.com' })
      .firestore();

    await assertSucceeds(
      setDoc(doc(adminDb, 'companyHolidays', '2027-01-01'), {
        date: '2027-01-01',
        name: 'New Year',
        createdByEmail: 'daksh121930@gmail.com',
      })
    );

    await assertSucceeds(deleteDoc(doc(adminDb, 'companyHolidays', '2026-12-25')));
  });

  // ---------------------------------------------------------------------------
  // 4. Phase 4: Leaves & Account Locks Security Rules
  // ---------------------------------------------------------------------------
  it('member CANNOT directly write to leaves from client SDK (must use Cloud Functions)', async () => {
    const swayamDb = testEnv
      .authenticatedContext('swayam-uid', { email: 'swayamthakur369@gmail.com' })
      .firestore();

    // Direct client create denied
    await assertFails(
      setDoc(doc(swayamDb, 'leaves', 'swayamthakur369@gmail.com_2026-12-10'), {
        userEmail: 'swayamthakur369@gmail.com',
        userName: 'Swayam Thakur',
        date: '2026-12-10',
        month: '2026-12',
        reason: 'Direct client write attempt',
        status: 'pending',
      })
    );

    // Cannot create approved leave directly
    await assertFails(
      setDoc(doc(swayamDb, 'leaves', 'swayamthakur369@gmail.com_2026-12-11'), {
        userEmail: 'swayamthakur369@gmail.com',
        userName: 'Swayam Thakur',
        date: '2026-12-11',
        month: '2026-12',
        reason: 'Self approve attempt',
        status: 'approved',
      })
    );
  });

  it('locked member CANNOT read or write tasks or leaves, and CANNOT unlock themselves', async () => {
    await testEnv.withSecurityRulesDisabled(async (context: any) => {
      const db = context.firestore();
      await setDoc(doc(db, 'accountLocks', 'swayamthakur369@gmail.com'), {
        userEmail: 'swayamthakur369@gmail.com',
        userName: 'Swayam Thakur',
        isLocked: true,
        lockExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      });
      await setDoc(doc(db, 'tasks', 'swayam-task-locked'), {
        title: 'Locked user task',
        status: 'pending',
        priority: 'medium',
        assignedToEmail: 'swayamthakur369@gmail.com',
        createdByEmail: 'swayamthakur369@gmail.com',
      });
    });

    const swayamDb = testEnv
      .authenticatedContext('swayam-uid', { email: 'swayamthakur369@gmail.com' })
      .firestore();

    // Can read own lock status (for LockedAccountScreen)
    await assertSucceeds(getDoc(doc(swayamDb, 'accountLocks', 'swayamthakur369@gmail.com')));

    // Cannot unlock self
    await assertFails(
      updateDoc(doc(swayamDb, 'accountLocks', 'swayamthakur369@gmail.com'), {
        isLocked: false,
      })
    );

    // Cannot read or write tasks while locked
    await assertFails(getDoc(doc(swayamDb, 'tasks', 'swayam-task-locked')));
    await assertFails(
      setDoc(doc(swayamDb, 'tasks', 'new-task-while-locked'), {
        title: 'Blocked task',
        status: 'pending',
        priority: 'medium',
        assignedToEmail: 'swayamthakur369@gmail.com',
        createdByEmail: 'swayamthakur369@gmail.com',
      })
    );

    // Cannot create leave while locked
    await assertFails(
      setDoc(doc(swayamDb, 'leaves', 'swayamthakur369@gmail.com_2026-12-15'), {
        userEmail: 'swayamthakur369@gmail.com',
        date: '2026-12-15',
        reason: 'Blocked leave',
        status: 'pending',
      })
    );
  });
});
