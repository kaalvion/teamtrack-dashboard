"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminUnlockMember = exports.adminReviewLeave = exports.cancelLeave = exports.applyLeave = exports.adminSetAttendance = exports.markAbsentees = exports.saveDailyUpdate = void 0;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const logger = __importStar(require("firebase-functions/logger"));
const config_1 = require("./config");
const pureDateUtils_1 = require("./pureDateUtils");
const leaveUtils_1 = require("./leaveUtils");
// Initialize Firebase Admin SDK
admin.initializeApp();
const db = admin.firestore();
// -----------------------------------------------------------------------------
// Shared Server-Side Lock Helpers (Phase 4)
// -----------------------------------------------------------------------------
/**
 * Throws permission-denied if a non-admin member currently has an active 7-day lock.
 */
async function assertNotLocked(email) {
    if (email === config_1.CONFIG.ADMIN_EMAIL)
        return;
    const lockSnap = await db.collection('accountLocks').doc(email).get();
    if (lockSnap.exists && (0, leaveUtils_1.isLockRecordActive)(lockSnap.data(), Date.now())) {
        throw new https_1.HttpsError('permission-denied', 'Your account is temporarily locked for 7 days due to exceeding the monthly leave/absence limit.');
    }
}
/**
 * Fetches all company holiday dates as a Set<string>.
 */
async function getHolidayDatesSet() {
    const holidaysSnapshot = await db.collection('companyHolidays').get();
    const holidayDates = new Set();
    holidaysSnapshot.forEach((d) => {
        const data = d.data();
        if (data?.date)
            holidayDates.add(data.date);
    });
    return holidayDates;
}
/**
 * Transactionally evaluates a member's counted days for a given month (YYYY-MM)
 * and automatically locks their account for 7 days on their 3rd+ counted day.
 * Never locks admin, and prevents duplicate locks on repeated cron runs.
 */
async function evaluateAndTriggerLockIfNeeded(targetEmail, month, holidayDates) {
    if (targetEmail === config_1.CONFIG.ADMIN_EMAIL) {
        return { locked: false, countedDays: 0 };
    }
    const userMeta = config_1.ALLOWED_TEAM_EMAILS[targetEmail];
    if (!userMeta) {
        return { locked: false, countedDays: 0 };
    }
    const lockRef = db.collection('accountLocks').doc(targetEmail);
    return db.runTransaction(async (transaction) => {
        const leavesQuery = db
            .collection('leaves')
            .where('userEmail', '==', targetEmail)
            .where('month', '==', month)
            .where('status', '==', 'approved');
        const attQuery = db
            .collection('attendance')
            .where('userEmail', '==', targetEmail)
            .where('status', '==', 'absent');
        const [leavesSnap, attSnap, lockSnap] = await Promise.all([
            transaction.get(leavesQuery),
            transaction.get(attQuery),
            transaction.get(lockRef),
        ]);
        const todayIST = (0, pureDateUtils_1.getISTDateString)();
        const approvedLeaveDates = [];
        leavesSnap.forEach((d) => {
            const data = d.data();
            // Only count approved leaves whose date has arrived (<= todayIST) toward triggering a lock
            if (data?.date && data.date <= todayIST) {
                approvedLeaveDates.push(data.date);
            }
        });
        const absentDates = [];
        attSnap.forEach((d) => {
            const data = d.data();
            if (data?.date && typeof data.date === 'string' && data.date.startsWith(`${month}-`)) {
                absentDates.push(data.date);
            }
        });
        const summary = (0, leaveUtils_1.computeMonthlyCountedDays)({
            month,
            approvedLeaveDates,
            absentDates,
            holidayDates,
            workingDays: config_1.CONFIG.WORKING_DAYS,
        });
        if (summary.countedDays < leaveUtils_1.LOCK_TRIGGER_THRESHOLD) {
            return { locked: false, countedDays: summary.countedDays };
        }
        const nowDate = new Date();
        const nowMs = nowDate.getTime();
        const existingLock = lockSnap.exists ? lockSnap.data() : null;
        // Prevent duplicate lock if already actively locked
        if (existingLock && (0, leaveUtils_1.isLockRecordActive)(existingLock, nowMs)) {
            return { locked: false, countedDays: summary.countedDays };
        }
        // Prevent re-locking on the exact same countedDays after an admin manual unlock in the same month
        if (existingLock &&
            !existingLock.isLocked &&
            existingLock.triggeredByMonth === month &&
            (existingLock.triggeredCountedDays ?? 0) >= summary.countedDays) {
            return { locked: false, countedDays: summary.countedDays };
        }
        const lockStartDate = (0, pureDateUtils_1.getISTDateString)(nowDate);
        const lockStartedAt = admin.firestore.Timestamp.fromDate(nowDate);
        const lockExpiresAt = admin.firestore.Timestamp.fromDate(new Date(nowMs + leaveUtils_1.LOCK_DURATION_DAYS * 24 * 60 * 60 * 1000));
        const lockReason = `Exceeded monthly limit of 2 counted days (${summary.countedDays} days: ${summary.approvedLeaveCount} approved leave(s), ${summary.absentCount} absent day(s) in ${month}).`;
        const existingHistory = Array.isArray(existingLock?.lockHistory)
            ? existingLock.lockHistory
            : [];
        const newHistoryEntry = {
            lockStartDate,
            lockStartedAt,
            lockExpiresAt,
            lockReason,
            triggeredByMonth: month,
            triggeredCountedDays: summary.countedDays,
            unlockedByEmail: null,
            unlockedAt: null,
            unlockReason: null,
        };
        transaction.set(lockRef, {
            userEmail: targetEmail,
            userName: userMeta.name,
            isLocked: true,
            lockStartDate,
            lockStartedAt,
            lockExpiresAt,
            lockReason,
            triggeredByMonth: month,
            triggeredCountedDays: summary.countedDays,
            unlockedByEmail: null,
            unlockedAt: null,
            unlockReason: null,
            lockHistory: [...existingHistory, newHistoryEntry],
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
        const auditRef = db.collection('auditLogs').doc();
        transaction.set(auditRef, {
            action: 'AUTO_ACCOUNT_LOCK',
            adminEmail: 'system',
            targetEmail,
            date: lockStartDate,
            oldValue: { isLocked: Boolean(existingLock?.isLocked) },
            newValue: {
                isLocked: true,
                lockStartDate,
                lockExpiresAt,
                lockReason,
                countedDays: summary.countedDays,
                month,
            },
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
        });
        logger.warn(`Auto-locked account ${targetEmail} for ${leaveUtils_1.LOCK_DURATION_DAYS} days: ${lockReason}`);
        return { locked: true, countedDays: summary.countedDays };
    });
}
// -----------------------------------------------------------------------------
// 1. Callable: saveDailyUpdate
// -----------------------------------------------------------------------------
exports.saveDailyUpdate = (0, https_1.onCall)({ region: config_1.CONFIG.FUNCTIONS_REGION }, async (request) => {
    // 1. Authenticate caller
    if (!request.auth || !request.auth.token.email) {
        throw new https_1.HttpsError('unauthenticated', 'User must be authenticated.');
    }
    const callerEmail = request.auth.token.email.toLowerCase().trim();
    const userMeta = config_1.ALLOWED_TEAM_EMAILS[callerEmail];
    if (!userMeta) {
        throw new https_1.HttpsError('permission-denied', 'Caller is not in the authorized team allowlist.');
    }
    // Reject if caller is temporarily locked
    await assertNotLocked(callerEmail);
    // 2. Compute date strictly in IST on the server
    const todayIST = (0, pureDateUtils_1.getISTDateString)();
    // 3. Reject if today is before TRACKING_START_DATE
    if (!(0, pureDateUtils_1.isDateOnOrAfter)(todayIST, config_1.CONFIG.TRACKING_START_DATE)) {
        throw new https_1.HttpsError('failed-precondition', `Daily updates cannot be submitted before tracking start date (${config_1.CONFIG.TRACKING_START_DATE}).`);
    }
    // 4. Validate input
    const { summary, hoursWorked, taskIds } = request.data || {};
    if (!summary || typeof summary !== 'string' || summary.trim().length === 0 || summary.trim().length > 2000) {
        throw new https_1.HttpsError('invalid-argument', 'Summary must be a non-empty string up to 2000 characters.');
    }
    let parsedHours = null;
    if (hoursWorked !== undefined && hoursWorked !== null && hoursWorked !== '') {
        const h = Number(hoursWorked);
        if (isNaN(h) || h < 0 || h > 24) {
            throw new https_1.HttpsError('invalid-argument', 'Hours worked must be a valid number between 0 and 24.');
        }
        parsedHours = h;
    }
    let validatedTaskIds = [];
    if (taskIds) {
        if (!Array.isArray(taskIds)) {
            throw new https_1.HttpsError('invalid-argument', 'taskIds must be an array of string task IDs.');
        }
        if (taskIds.length > 50) {
            throw new https_1.HttpsError('invalid-argument', 'Cannot associate more than 50 tasks in one daily update.');
        }
        // Verify each task belongs to caller (assignedToEmail === callerEmail)
        for (const tId of taskIds) {
            if (typeof tId !== 'string')
                continue;
            const taskDoc = await db.collection('tasks').doc(tId).get();
            if (!taskDoc.exists) {
                throw new https_1.HttpsError('invalid-argument', `Task ${tId} does not exist.`);
            }
            const taskData = taskDoc.data();
            if (taskData?.assignedToEmail?.toLowerCase() !== callerEmail) {
                throw new https_1.HttpsError('permission-denied', `Task ${tId} does not belong to the caller.`);
            }
            validatedTaskIds.push(tId);
        }
    }
    // 5. In one batch, upsert dailyUpdates and attendance docs
    const docKey = `${callerEmail}_${todayIST}`;
    const updateRef = db.collection('dailyUpdates').doc(docKey);
    const attendanceRef = db.collection('attendance').doc(docKey);
    const now = admin.firestore.FieldValue.serverTimestamp();
    await db.runTransaction(async (transaction) => {
        const existingUpdate = await transaction.get(updateRef);
        const isEdit = existingUpdate.exists;
        const updatePayload = {
            userEmail: callerEmail,
            userName: userMeta.name,
            date: todayIST,
            summary: summary.trim(),
            hoursWorked: parsedHours,
            taskIds: validatedTaskIds,
            updatedAt: now,
        };
        if (!isEdit) {
            updatePayload.createdAt = now;
        }
        transaction.set(updateRef, updatePayload, { merge: true });
        // Upsert attendance document with status "present" and source "daily_update"
        const existingAttendance = await transaction.get(attendanceRef);
        const attendancePayload = {
            userEmail: callerEmail,
            userName: userMeta.name,
            date: todayIST,
            status: 'present',
            source: 'daily_update',
        };
        if (!existingAttendance.exists) {
            attendancePayload.createdAt = now;
        }
        transaction.set(attendanceRef, attendancePayload, { merge: true });
    });
    logger.info(`Daily update & attendance recorded for ${callerEmail} on ${todayIST}`);
    return {
        success: true,
        docKey,
        date: todayIST,
        userEmail: callerEmail,
        status: 'present',
    };
});
// -----------------------------------------------------------------------------
// 2. Scheduled Function: markAbsentees (Runs 00:10 IST every day)
// -----------------------------------------------------------------------------
exports.markAbsentees = (0, scheduler_1.onSchedule)({
    schedule: '10 0 * * *', // 00:10 daily
    timeZone: config_1.CONFIG.TIMEZONE,
    region: config_1.CONFIG.FUNCTIONS_REGION,
}, async () => {
    const yesterdayIST = (0, pureDateUtils_1.getISTYesterdayDateString)();
    logger.info(`Starting markAbsentees cron at 00:10 IST. Target yesterday: ${yesterdayIST}`);
    // If yesterday is before TRACKING_START_DATE, do nothing
    if (!(0, pureDateUtils_1.isDateOnOrAfter)(yesterdayIST, config_1.CONFIG.TRACKING_START_DATE)) {
        logger.info(`Target date ${yesterdayIST} is before TRACKING_START_DATE (${config_1.CONFIG.TRACKING_START_DATE}). Skipping.`);
        return;
    }
    // Determine all dates to catch up (from TRACKING_START_DATE up to yesterdayIST, max 31 days)
    const datesToProcess = (0, pureDateUtils_1.getDatesInRange)(config_1.CONFIG.TRACKING_START_DATE, yesterdayIST, 31);
    logger.info(`Dates in scan range: ${datesToProcess.length} days (${datesToProcess[0]} to ${datesToProcess[datesToProcess.length - 1]})`);
    // Fetch company holidays
    const holidayDates = await getHolidayDatesSet();
    const userEmails = Object.keys(config_1.ALLOWED_TEAM_EMAILS);
    let totalMarkedAbsent = 0;
    const summaryLines = [];
    const affectedEmailMonths = new Set(); // `${email}|${YYYY-MM}`
    for (const dateStr of datesToProcess) {
        // 1. Skip non-working days (Sunday is off)
        if (!(0, pureDateUtils_1.isWorkingDayIST)(dateStr, config_1.CONFIG.WORKING_DAYS)) {
            continue;
        }
        // 2. Skip company holidays
        if (holidayDates.has(dateStr)) {
            continue;
        }
        const monthStr = dateStr.slice(0, 7);
        // 3. For each of the 4 allowed users, verify attendance & approved leaves
        const dateMarkedAbsentUsers = [];
        const batch = db.batch();
        let batchCount = 0;
        for (const email of userEmails) {
            const docKey = `${email}_${dateStr}`;
            const attRef = db.collection('attendance').doc(docKey);
            const leaveRef = db.collection('leaves').doc(docKey);
            const [attDoc, leaveDoc] = await Promise.all([attRef.get(), leaveRef.get()]);
            if (attDoc.exists) {
                // If this date has an approved leave, ensure monthly limit is evaluated once the date arrives
                if (attDoc.data()?.status === 'leave') {
                    affectedEmailMonths.add(`${email}|${monthStr}`);
                }
                // Already marked present/absent/leave, do not overwrite (IDEMPOTENT)
                continue;
            }
            // Respect approved leaves: never mark an approved leave date as absent
            if (leaveDoc.exists && leaveDoc.data()?.status === 'approved') {
                batch.set(attRef, {
                    userEmail: email,
                    userName: config_1.ALLOWED_TEAM_EMAILS[email].name,
                    date: dateStr,
                    status: 'leave',
                    source: 'leave_approval',
                    createdAt: admin.firestore.FieldValue.serverTimestamp(),
                });
                batchCount++;
                affectedEmailMonths.add(`${email}|${monthStr}`);
                continue;
            }
            // Create absent record
            batch.set(attRef, {
                userEmail: email,
                userName: config_1.ALLOWED_TEAM_EMAILS[email].name,
                date: dateStr,
                status: 'absent',
                source: 'auto_job',
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            batchCount++;
            dateMarkedAbsentUsers.push(email);
            affectedEmailMonths.add(`${email}|${monthStr}`);
        }
        if (batchCount > 0) {
            await batch.commit();
            if (dateMarkedAbsentUsers.length > 0) {
                totalMarkedAbsent += dateMarkedAbsentUsers.length;
                summaryLines.push(`Date: ${dateStr} => Marked absent: [${dateMarkedAbsentUsers.join(', ')}]`);
            }
        }
    }
    // 4. Evaluate monthly limits & trigger 7-day locks if 3rd counted day reached
    for (const pair of affectedEmailMonths) {
        const [email, month] = pair.split('|');
        await evaluateAndTriggerLockIfNeeded(email, month, holidayDates);
    }
    // 5. Clean up stale expired locks (sets isLocked: false while preserving lockHistory)
    const nowMs = Date.now();
    const activeLocksSnap = await db.collection('accountLocks').where('isLocked', '==', true).get();
    if (!activeLocksSnap.empty) {
        const expireBatch = db.batch();
        let expireCount = 0;
        activeLocksSnap.forEach((docSnap) => {
            const data = docSnap.data();
            if (!(0, leaveUtils_1.isLockRecordActive)(data, nowMs)) {
                const hist = Array.isArray(data.lockHistory) ? [...data.lockHistory] : [];
                if (hist.length > 0 && !hist[hist.length - 1].unlockedAt) {
                    hist[hist.length - 1] = {
                        ...hist[hist.length - 1],
                        unlockedByEmail: 'system_expired',
                        unlockedAt: data.lockExpiresAt || admin.firestore.FieldValue.serverTimestamp(),
                        unlockReason: '7-day lock expired automatically',
                    };
                }
                expireBatch.update(docSnap.ref, {
                    isLocked: false,
                    unlockedByEmail: 'system_expired',
                    unlockedAt: data.lockExpiresAt || admin.firestore.FieldValue.serverTimestamp(),
                    unlockReason: '7-day lock expired automatically',
                    lockHistory: hist,
                    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
                });
                expireCount++;
            }
        });
        if (expireCount > 0) {
            await expireBatch.commit();
            logger.info(`Cleaned up ${expireCount} expired account lock(s).`);
        }
    }
    logger.info(`markAbsentees summary: Total marked absent: ${totalMarkedAbsent}. Details: ${summaryLines.join(' | ') || 'All up to date'}`);
});
// -----------------------------------------------------------------------------
// 3. Callable: adminSetAttendance (Admin only)
// -----------------------------------------------------------------------------
exports.adminSetAttendance = (0, https_1.onCall)({ region: config_1.CONFIG.FUNCTIONS_REGION }, async (request) => {
    if (!request.auth || !request.auth.token.email) {
        throw new https_1.HttpsError('unauthenticated', 'User must be authenticated.');
    }
    const callerEmail = request.auth.token.email.toLowerCase().trim();
    if (callerEmail !== config_1.CONFIG.ADMIN_EMAIL) {
        throw new https_1.HttpsError('permission-denied', 'Only the team admin (Daksh Patil) can manually set attendance.');
    }
    const { email, date, status } = request.data || {};
    if (!email || typeof email !== 'string') {
        throw new https_1.HttpsError('invalid-argument', 'Target user email is required.');
    }
    const targetEmail = email.toLowerCase().trim();
    const targetUser = config_1.ALLOWED_TEAM_EMAILS[targetEmail];
    if (!targetUser) {
        throw new https_1.HttpsError('invalid-argument', `Email ${targetEmail} is not in the allowed team list.`);
    }
    // Validate date format YYYY-MM-DD
    if (!date || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        throw new https_1.HttpsError('invalid-argument', 'Date must be a valid YYYY-MM-DD string.');
    }
    // Validate status
    if (status !== 'present' && status !== 'absent') {
        throw new https_1.HttpsError('invalid-argument', 'Status must be either "present" or "absent".');
    }
    const docKey = `${targetEmail}_${date}`;
    const attRef = db.collection('attendance').doc(docKey);
    const existingSnap = await attRef.get();
    const oldStatus = existingSnap.exists ? existingSnap.data()?.status : null;
    const oldSource = existingSnap.exists ? existingSnap.data()?.source : null;
    const now = admin.firestore.FieldValue.serverTimestamp();
    // Write updated attendance doc
    await attRef.set({
        userEmail: targetEmail,
        userName: targetUser.name,
        date,
        status,
        source: 'admin',
        createdAt: existingSnap.exists ? existingSnap.data()?.createdAt : now,
        updatedAt: now,
    }, { merge: true });
    // Write immutable audit log
    await db.collection('auditLogs').add({
        action: 'ADMIN_SET_ATTENDANCE',
        adminEmail: callerEmail,
        targetEmail,
        date,
        oldValue: { status: oldStatus, source: oldSource },
        newValue: { status, source: 'admin' },
        timestamp: now,
    });
    logger.info(`Admin ${callerEmail} set attendance for ${targetEmail} on ${date} from ${oldStatus} to ${status}`);
    return {
        success: true,
        docKey,
        date,
        targetEmail,
        status,
    };
});
// -----------------------------------------------------------------------------
// 4. Callable: applyLeave (Phase 4 - Member Leave Application)
// -----------------------------------------------------------------------------
exports.applyLeave = (0, https_1.onCall)({ region: config_1.CONFIG.FUNCTIONS_REGION }, async (request) => {
    if (!request.auth || !request.auth.token.email) {
        throw new https_1.HttpsError('unauthenticated', 'User must be authenticated.');
    }
    const callerEmail = request.auth.token.email.toLowerCase().trim();
    const userMeta = config_1.ALLOWED_TEAM_EMAILS[callerEmail];
    if (!userMeta) {
        throw new https_1.HttpsError('permission-denied', 'Caller is not in the authorized team allowlist.');
    }
    await assertNotLocked(callerEmail);
    const { date, reason } = request.data || {};
    if (!date || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        throw new https_1.HttpsError('invalid-argument', 'Leave date must be a valid YYYY-MM-DD string.');
    }
    const todayIST = (0, pureDateUtils_1.getISTDateString)();
    if (date <= todayIST) {
        throw new https_1.HttpsError('invalid-argument', 'Leave can only be applied for future dates.');
    }
    if (!(0, pureDateUtils_1.isWorkingDayIST)(date, config_1.CONFIG.WORKING_DAYS)) {
        throw new https_1.HttpsError('invalid-argument', 'Cannot apply for leave on Sunday (off day).');
    }
    const holidayDoc = await db.collection('companyHolidays').doc(date).get();
    if (holidayDoc.exists) {
        const hName = holidayDoc.data()?.name || 'Company Holiday';
        throw new https_1.HttpsError('invalid-argument', `Cannot apply for leave on a company holiday (${hName}).`);
    }
    if (!reason || typeof reason !== 'string' || reason.trim().length < 3 || reason.trim().length > 500) {
        throw new https_1.HttpsError('invalid-argument', 'Reason must be between 3 and 500 characters.');
    }
    const leaveId = `${callerEmail}_${date}`;
    const leaveRef = db.collection('leaves').doc(leaveId);
    const now = admin.firestore.FieldValue.serverTimestamp();
    await db.runTransaction(async (transaction) => {
        const existingSnap = await transaction.get(leaveRef);
        if (existingSnap.exists) {
            const st = existingSnap.data()?.status;
            if (st === 'pending' || st === 'approved') {
                throw new https_1.HttpsError('already-exists', `A ${st} leave application already exists for ${date}.`);
            }
        }
        transaction.set(leaveRef, {
            userEmail: callerEmail,
            userName: userMeta.name,
            date,
            month: date.slice(0, 7),
            reason: reason.trim(),
            status: 'pending',
            reviewedByEmail: null,
            reviewedAt: null,
            reviewNote: null,
            cancelledAt: null,
            createdAt: existingSnap.exists ? existingSnap.data()?.createdAt || now : now,
            updatedAt: now,
        });
        const auditRef = db.collection('auditLogs').doc();
        transaction.set(auditRef, {
            action: 'LEAVE_APPLIED',
            adminEmail: callerEmail,
            targetEmail: callerEmail,
            date,
            oldValue: null,
            newValue: { status: 'pending', reason: reason.trim() },
            timestamp: now,
        });
    });
    logger.info(`Leave applied by ${callerEmail} for ${date}`);
    return { success: true, leaveId, date, status: 'pending' };
});
// -----------------------------------------------------------------------------
// 5. Callable: cancelLeave (Phase 4 - Member Cancel Leave Before Date)
// -----------------------------------------------------------------------------
exports.cancelLeave = (0, https_1.onCall)({ region: config_1.CONFIG.FUNCTIONS_REGION }, async (request) => {
    if (!request.auth || !request.auth.token.email) {
        throw new https_1.HttpsError('unauthenticated', 'User must be authenticated.');
    }
    const callerEmail = request.auth.token.email.toLowerCase().trim();
    const userMeta = config_1.ALLOWED_TEAM_EMAILS[callerEmail];
    if (!userMeta) {
        throw new https_1.HttpsError('permission-denied', 'Caller is not in the authorized team allowlist.');
    }
    await assertNotLocked(callerEmail);
    const { leaveId } = request.data || {};
    if (!leaveId || typeof leaveId !== 'string') {
        throw new https_1.HttpsError('invalid-argument', 'leaveId is required.');
    }
    const leaveRef = db.collection('leaves').doc(leaveId);
    const todayIST = (0, pureDateUtils_1.getISTDateString)();
    const now = admin.firestore.FieldValue.serverTimestamp();
    await db.runTransaction(async (transaction) => {
        const leaveSnap = await transaction.get(leaveRef);
        if (!leaveSnap.exists) {
            throw new https_1.HttpsError('not-found', 'Leave application not found.');
        }
        const data = leaveSnap.data();
        if (data.userEmail?.toLowerCase() !== callerEmail) {
            throw new https_1.HttpsError('permission-denied', 'You can only cancel your own leave applications.');
        }
        if (data.date <= todayIST) {
            throw new https_1.HttpsError('failed-precondition', 'Cannot cancel a leave on or after the leave date.');
        }
        if (data.status !== 'pending' && data.status !== 'approved') {
            throw new https_1.HttpsError('failed-precondition', `Leave is already ${data.status}.`);
        }
        const oldStatus = data.status;
        transaction.update(leaveRef, {
            status: 'cancelled',
            cancelledAt: now,
            updatedAt: now,
        });
        // If an approved leave is cancelled before its date, remove its leave attendance record
        if (oldStatus === 'approved') {
            const attRef = db.collection('attendance').doc(`${callerEmail}_${data.date}`);
            const attSnap = await transaction.get(attRef);
            if (attSnap.exists && attSnap.data()?.source === 'leave_approval') {
                transaction.delete(attRef);
            }
        }
        const auditRef = db.collection('auditLogs').doc();
        transaction.set(auditRef, {
            action: 'LEAVE_CANCELLED',
            adminEmail: callerEmail,
            targetEmail: callerEmail,
            date: data.date,
            oldValue: { status: oldStatus },
            newValue: { status: 'cancelled' },
            timestamp: now,
        });
    });
    logger.info(`Leave ${leaveId} cancelled by ${callerEmail}`);
    return { success: true, leaveId, status: 'cancelled' };
});
// -----------------------------------------------------------------------------
// 6. Callable: adminReviewLeave (Phase 4 - Admin Approve/Reject Leave)
// -----------------------------------------------------------------------------
exports.adminReviewLeave = (0, https_1.onCall)({ region: config_1.CONFIG.FUNCTIONS_REGION }, async (request) => {
    if (!request.auth || !request.auth.token.email) {
        throw new https_1.HttpsError('unauthenticated', 'User must be authenticated.');
    }
    const callerEmail = request.auth.token.email.toLowerCase().trim();
    if (callerEmail !== config_1.CONFIG.ADMIN_EMAIL) {
        throw new https_1.HttpsError('permission-denied', 'Only admin can approve or reject leave applications.');
    }
    const { leaveId, decision, reviewNote } = request.data || {};
    if (!leaveId || typeof leaveId !== 'string') {
        throw new https_1.HttpsError('invalid-argument', 'leaveId is required.');
    }
    if (decision !== 'approved' && decision !== 'rejected') {
        throw new https_1.HttpsError('invalid-argument', 'Decision must be "approved" or "rejected".');
    }
    const leaveRef = db.collection('leaves').doc(leaveId);
    const now = admin.firestore.FieldValue.serverTimestamp();
    let targetEmail = '';
    let leaveDate = '';
    let leaveMonth = '';
    await db.runTransaction(async (transaction) => {
        const leaveSnap = await transaction.get(leaveRef);
        if (!leaveSnap.exists) {
            throw new https_1.HttpsError('not-found', 'Leave application not found.');
        }
        const data = leaveSnap.data();
        if (data.status !== 'pending') {
            throw new https_1.HttpsError('failed-precondition', `Cannot review leave with status "${data.status}".`);
        }
        targetEmail = data.userEmail.toLowerCase();
        leaveDate = data.date;
        leaveMonth = data.month || data.date.slice(0, 7);
        transaction.update(leaveRef, {
            status: decision,
            reviewedByEmail: callerEmail,
            reviewedAt: now,
            reviewNote: typeof reviewNote === 'string' ? reviewNote.trim().slice(0, 300) : null,
            updatedAt: now,
        });
        if (decision === 'approved') {
            const attRef = db.collection('attendance').doc(`${targetEmail}_${leaveDate}`);
            const attSnap = await transaction.get(attRef);
            transaction.set(attRef, {
                userEmail: targetEmail,
                userName: data.userName,
                date: leaveDate,
                status: 'leave',
                source: 'leave_approval',
                createdAt: attSnap.exists ? attSnap.data()?.createdAt || now : now,
                updatedAt: now,
            }, { merge: true });
        }
        const auditRef = db.collection('auditLogs').doc();
        transaction.set(auditRef, {
            action: decision === 'approved' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
            adminEmail: callerEmail,
            targetEmail,
            date: leaveDate,
            oldValue: { status: 'pending' },
            newValue: { status: decision, reviewNote: reviewNote || null },
            timestamp: now,
        });
    });
    let lockedAccount = false;
    let monthlyCountedDays = 0;
    const todayIST = (0, pureDateUtils_1.getISTDateString)();
    // Only evaluate lock immediately if the approved leave date is today or in the past.
    // Future approved leaves will be evaluated by markAbsentees once their date arrives.
    if (decision === 'approved' && targetEmail !== config_1.CONFIG.ADMIN_EMAIL && leaveDate <= todayIST) {
        const holidayDates = await getHolidayDatesSet();
        const lockRes = await evaluateAndTriggerLockIfNeeded(targetEmail, leaveMonth, holidayDates);
        lockedAccount = lockRes.locked;
        monthlyCountedDays = lockRes.countedDays;
    }
    logger.info(`Admin ${callerEmail} ${decision} leave ${leaveId} (${targetEmail})`);
    return {
        success: true,
        leaveId,
        status: decision,
        lockedAccount,
        monthlyCountedDays,
    };
});
// -----------------------------------------------------------------------------
// 7. Callable: adminUnlockMember (Phase 4 - Admin Manual Unlock)
// -----------------------------------------------------------------------------
exports.adminUnlockMember = (0, https_1.onCall)({ region: config_1.CONFIG.FUNCTIONS_REGION }, async (request) => {
    if (!request.auth || !request.auth.token.email) {
        throw new https_1.HttpsError('unauthenticated', 'User must be authenticated.');
    }
    const callerEmail = request.auth.token.email.toLowerCase().trim();
    if (callerEmail !== config_1.CONFIG.ADMIN_EMAIL) {
        throw new https_1.HttpsError('permission-denied', 'Only admin can unlock a member account.');
    }
    const { targetEmail, unlockReason } = request.data || {};
    if (!targetEmail || typeof targetEmail !== 'string') {
        throw new https_1.HttpsError('invalid-argument', 'targetEmail is required.');
    }
    const cleanTargetEmail = targetEmail.toLowerCase().trim();
    const targetUser = config_1.ALLOWED_TEAM_EMAILS[cleanTargetEmail];
    if (!targetUser) {
        throw new https_1.HttpsError('invalid-argument', 'Target email is not in the allowed team list.');
    }
    const lockRef = db.collection('accountLocks').doc(cleanTargetEmail);
    const nowDate = new Date();
    const nowTimestamp = admin.firestore.Timestamp.fromDate(nowDate);
    const todayIST = (0, pureDateUtils_1.getISTDateString)(nowDate);
    const cleanReason = typeof unlockReason === 'string' && unlockReason.trim()
        ? unlockReason.trim().slice(0, 300)
        : 'Manually unlocked by admin';
    await db.runTransaction(async (transaction) => {
        const lockSnap = await transaction.get(lockRef);
        const existingData = lockSnap.exists ? lockSnap.data() : null;
        const existingHistory = Array.isArray(existingData?.lockHistory)
            ? [...existingData.lockHistory]
            : [];
        if (existingHistory.length > 0) {
            const lastIdx = existingHistory.length - 1;
            if (!existingHistory[lastIdx].unlockedAt) {
                existingHistory[lastIdx] = {
                    ...existingHistory[lastIdx],
                    unlockedByEmail: callerEmail,
                    unlockedAt: nowTimestamp,
                    unlockReason: cleanReason,
                };
            }
        }
        transaction.set(lockRef, {
            userEmail: cleanTargetEmail,
            userName: targetUser.name,
            isLocked: false,
            unlockedByEmail: callerEmail,
            unlockedAt: nowTimestamp,
            unlockReason: cleanReason,
            lockHistory: existingHistory,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
        const auditRef = db.collection('auditLogs').doc();
        transaction.set(auditRef, {
            action: 'ADMIN_UNLOCK_MEMBER',
            adminEmail: callerEmail,
            targetEmail: cleanTargetEmail,
            date: todayIST,
            oldValue: {
                isLocked: Boolean(existingData?.isLocked),
                lockExpiresAt: existingData?.lockExpiresAt || null,
            },
            newValue: {
                isLocked: false,
                unlockReason: cleanReason,
            },
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
        });
    });
    logger.info(`Admin ${callerEmail} unlocked member ${cleanTargetEmail}: ${cleanReason}`);
    return { success: true, targetEmail: cleanTargetEmail, unlocked: true };
});
//# sourceMappingURL=index.js.map