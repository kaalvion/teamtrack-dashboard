"use strict";
/**
 * Server-side Attendance Configuration.
 * NOTE: ALLOWED_TEAM_EMAILS must be kept strictly in sync with src/utils/teamConstants.ts (ALLOWED_GOOGLE_ACCOUNTS).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ALLOWED_TEAM_EMAILS = exports.CONFIG = void 0;
exports.CONFIG = {
    TRACKING_START_DATE: '2026-12-01', // YYYY-MM-DD
    WORKING_DAYS: [1, 2, 3, 4, 5, 6], // Monday to Saturday (0 = Sunday is off)
    TIMEZONE: 'Asia/Kolkata',
    FUNCTIONS_REGION: 'asia-south1',
    ADMIN_EMAIL: 'kaalvion@gmail.com',
};
/**
 * The authorized team accounts who submit updates and have attendance tracked.
 * Both places (functions/src/config.ts and src/utils/teamConstants.ts) MUST be kept in sync.
 */
exports.ALLOWED_TEAM_EMAILS = {
    'daksh121930@gmail.com': { name: 'Daksh Patil', role: 'member' },
    'swayamthakur369@gmail.com': { name: 'Swayam Thakur', role: 'member' },
    'bhagatharshal49@gmail.com': { name: 'Harshal Bhagat', role: 'member' },
    'atharvbhagat1400@gmail.com': { name: 'Atharv Bhagat', role: 'member' },
    'kaalvion@gmail.com': { name: 'Kaalvion', role: 'admin' },
};
//# sourceMappingURL=config.js.map