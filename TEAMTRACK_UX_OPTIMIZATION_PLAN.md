# TeamTrack — UX Optimization & Feature Consolidation Plan

## 1. Current UX & Information Architecture Findings
1. **Repeated Stats & Status Indicators**:
   - Today's daily update status appears on both `/` (banner) and `/daily` (header badge).
   - Monthly leave/absence usage (`X/2`) appears on `/leaves` and in `AdminLockManagement` on `/`.
2. **Navigation Density**:
   - 8 top-level routes for Admin (`Dashboard`, `Daily Update`, `Attendance`, `Leaves`, `Calendar`, `History`, `Analytics`, `Migrate Tasks`) crowd a horizontal top bar; a **Desktop Left Sidebar + Mobile Slide-Out Drawer** cleanly solves this.
3. **Admin Lock Management Placement**:
   - Currently sits at the bottom of `/` (`DashboardPage`), making the Admin Dashboard long. Keeping a compact summary or quick-link on `/` while also making it easy to reach in the Admin workflow improves scanability.
4. **Filter Bars**:
   - `Dashboard` (`TaskFilters`) and `History` duplicate search, member, status, and date-range filter controls. These can share a unified, theme-aware filter bar component.

## 2. Recommended Consolidations (Preserving All Routes & Functionality)
- **Unified AppShell (`Sidebar` on Desktop + `TopBar`/`Drawer` on Mobile)**:
  - Consolidates navigation, theme switcher (Dark/Light), Notification Bell, and User Profile into one consistent shell across all protected routes.
- **Shared UI Primitives**:
  - Consolidate duplicated status badges, priority badges, modal wrappers, empty states, and table containers into reusable themed components.
- **Screens to Keep Independent**:
  - `/`, `/daily`, `/attendance`, `/leaves`, `/calendar`, `/history`, `/analytics`, `/admin/migrate`, `/login` all have distinct workflows and must remain separate routes.

## 3. Admin vs. Member Experience
- **Member**: Focused on personal tasks, quick daily update submission, personal attendance calendar, leave requests (`X/2` allowance), team calendar, and personal history.
- **Admin (`kaalvion@gmail.com`)**: Full team visibility, member-wise task sections, task delegation, attendance overrides, leave approvals, lock management, event scheduling, and read-only analytics.
