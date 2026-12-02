# TeamTrack — Redesign Testing Checklist

## 1. Build & TypeScript
- [ ] `npm run build` (`tsc && vite build`) passes with Exit code `0`.

## 2. Theme & Responsive Coverage
- [ ] **Dark Mode** (`#100D20` / `#211A35` / `#7855E9`) renders cleanly on all 9 screens + all modals.
- [ ] **Light Mode** (`#F8F7FC` / `#FFFFFF` / `#6941C6`) renders cleanly on all 9 screens + all modals.
- [ ] Theme switcher toggles immediately and persists across page reloads without flash.
- [ ] **Mobile (`320px`, `375px`, `390px`, `430px`)**: Zero horizontal overflow, hamburger drawer works, modals scroll vertically, `44px` touch targets.
- [ ] **Tablet (`768px`) & Desktop (`1024px`, `1280px+`)**: Left sidebar active, multi-column grids, full tables and charts.

## 3. Functional & Role Regression
- [ ] **Admin (`kaalvion@gmail.com`)**: Sees Analytics, Migrate Tasks, 4 member task sections, Leave approvals, Lock Management, Attendance overrides, Calendar CRUD.
- [ ] **Member (`daksh121930@gmail.com`, etc.)**: Sees only own tasks, own daily updates, own attendance, own leaves, team calendar (read-only), own notifications.
- [ ] **Locked Member**: Blocked by `LockedAccountScreen` with Sign Out working.
