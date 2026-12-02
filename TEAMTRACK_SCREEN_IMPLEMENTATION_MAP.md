# TeamTrack — Screen Implementation Map

| Step | Screen / Module | Route | Primary Files |
| :--- | :--- | :--- | :--- |
| 1 | Global Design System & Theme | — | `src/style.css`, `index.html`, `src/components/ThemeContext.tsx` (new) |
| 2 | Global Navigation (Sidebar + Mobile Drawer + Bell) | — | `src/components/Navbar.tsx`, `src/components/NotificationBell.tsx`, `src/App.tsx` |
| 3 | Dashboard | `/` | `src/pages/Dashboard.tsx`, `src/components/StatsSummary.tsx`, `src/components/TaskCard.tsx`, `src/components/TaskFilters.tsx`, `src/components/AdminLockManagement.tsx` |
| 4 | Daily Update | `/daily` | `src/pages/DailyUpdate.tsx` |
| 5 | Attendance | `/attendance` | `src/pages/Attendance.tsx` |
| 6 | Leave Management | `/leaves` | `src/pages/Leaves.tsx` |
| 7 | Calendar Events | `/calendar` | `src/pages/Calendar.tsx` |
| 8 | History | `/history` | `src/pages/History.tsx` |
| 9 | Admin Analytics | `/analytics` | `src/pages/Analytics.tsx`, `src/components/AnalyticsCharts.tsx` |
| 10 | Login & Locked Account | `/login` | `src/pages/Login.tsx`, `src/components/LockedAccountScreen.tsx` |
| 11 | Shared Modals & Skeletons | — | `src/components/AddTaskModal.tsx`, `src/components/TaskDetailsModal.tsx`, `src/components/Skeletons.tsx` |

**Note**: All existing Firebase services (`src/firebase/*.ts`), utilities (`src/utils/*.ts`), and `firestore.rules` remain intact.
