# TeamTrack — Complete Project Analysis

## 1. Technology Stack & Architecture
- **Frontend Framework**: React `19.3.1`, TypeScript `~7.0.2`, Vite `^8.3.6`
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite` `^4.3.5`) via `src/style.css`
- **Routing**: `react-router-dom` `^7.18.5` (`BrowserRouter` in `src/main.tsx`, routes in `src/App.tsx`)
- **Icons & Export**: `lucide-react` `^1.70.0`, `jspdf` `^4.2.1`, `jspdf-autotable` `^5.0.9`
- **Backend & Database**: Serverless Firebase (`firebase` `^13.2.0`) — Authentication (Google OAuth), Cloud Firestore (with `persistentLocalCache` + `persistentMultipleTabManager`), and legacy/optional `functions/` (Firebase Functions v2, TypeScript, Node 20, `asia-south1`).
- **Hosting**: Vercel SPA (`vercel.json` rewrites `/(.*) -> /index.html`). Firebase Spark (free) plan compatible for all client-side operations.

## 2. Folder Structure
- `src/pages/` — Route-level views (`Login`, `Dashboard`, `DailyUpdate`, `Attendance`, `Leaves`, `Calendar`, `History`, `Analytics`, `Migration`)
- `src/components/` — Reusable UI & modals (`Navbar`, `NotificationBell`, `RouteGuards`, `LockedAccountScreen`, `StatsSummary`, `TaskCard`, `TaskFilters`, `AddTaskModal`, `TaskDetailsModal`, `AdminLockManagement`, `AnalyticsCharts`, `Skeletons`, `ToastContext`)
- `src/firebase/` — Firebase initialization & data access (`firebase.ts`, `AuthContext.tsx`, `tasks.ts`, `attendance.ts`, `leaves.ts`, `calendar.ts`, `notifications.ts`)
- `src/utils/` — Pure helpers (`teamConstants.ts`, `dateUtils.ts`, `pureDateUtils.ts`, `leaveUtils.ts`, `analyticsUtils.ts`, `pdfExport.ts`)
- `src/config/` — `attendance.ts` (`TRACKING_START_DATE`, `WORKING_DAYS`, `TIMEZONE`, `FUNCTIONS_REGION`, `ADMIN_EMAIL`)
- `functions/src/` — Cloud Functions (`index.ts`, `config.ts`, `pureDateUtils.ts`, `leaveUtils.ts`)
- Root config: `firestore.rules`, `firestore.indexes.json`, `firebase.json`, `vercel.json`, `tsconfig.json`, `vite.config.ts`, `index.html`

## 3. Authentication & Authorization
- **Auth**: Google Sign-In only (`signInWithPopup` in `AuthContext.tsx`). Email/password and `signInWithRedirect` have been removed.
- **Allowlist (`src/utils/teamConstants.ts`)**:
  - `kaalvion@gmail.com` — **Admin** (`Kaalvion`)
  - `daksh121930@gmail.com` — **Member** (`Daksh Patil`)
  - `swayamthakur369@gmail.com` — **Member** (`Swayam Thakur`)
  - `bhagatharshal49@gmail.com` — **Member** (`Harshal Bhagat`)
  - `atharvbhagat1400@gmail.com` — **Member** (`Atharv Bhagat`)
- **Route Guards (`src/components/RouteGuards.tsx`)**: `PublicOnlyRoute`, `ProtectedRoute` (renders `LockedAccountScreen` if `isLocked && role !== 'admin'`), `AdminRoute` (`role === 'admin'`).
- **Firestore Security (`firestore.rules`)**: Enforces `isAuthorizedTeam()`, `isAdmin()` (`kaalvion@gmail.com`), `isNotLocked()` (checks `accountLocks/{email}`), ownership by lowercase `email`, and atomic `getAfter()`/`!exists()` linkage on `attendance` + `auditLogs`.

## 4. Existing Routes & Feature Inventory
| Route | Page | Access | Core Features |
| :--- | :--- | :--- | :--- |
| `/login` | `LoginPage` | PublicOnly | Google Sign-In, error handling |
| `/` | `DashboardPage` | Protected | Welcome, sync badge, daily update banner, KPI cards, filters, task cards (member grid / admin 4-member collapsible sections), Add/Edit modals, Admin Lock Management |
| `/daily` | `DailyUpdatePage` | Protected | IST today date, summary, hours worked, task multi-select, edit today's update, 14-day history |
| `/attendance` | `AttendancePage` | Protected | Monthly calendar, present/absent counts, Admin member selector, Today's status table, Admin override modal (Spark `runTransaction`), Company Holidays CRUD |
| `/leaves` | `LeavesPage` | Protected | Monthly usage (`X/2`), `2/2` warning, future leave form, leave history, member cancel, Admin approve/reject |
| `/calendar` | `CalendarPage` | Protected | Month/Week views, category badges, event details, Admin create/edit/delete |
| `/history` | `HistoryPage` | Protected | All tasks (incl. soft-deleted), filters, PDF export |
| `/analytics` | `AnalyticsPage` | AdminRoute | Date filter (`This Month`, `Last Month`, `Custom`), 3 KPI cards, sortable table, at-risk highlight, 4 charts, member detail modal, CSV export |
| `/admin/migrate` | `MigrationPage` | AdminRoute | Temporary Phase 2 JSON backup, dry run, batched email-ownership migration |
