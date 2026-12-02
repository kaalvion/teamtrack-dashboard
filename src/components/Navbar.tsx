import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  History,
  LogOut,
  CheckSquare,
  Database,
  FileText,
  CalendarCheck2,
  CalendarOff,
  CalendarDays,
  BarChart3,
  Menu,
  X,
  Sun,
  Moon,
} from 'lucide-react';
import { useAuth } from '../firebase/AuthContext';
import { useTheme } from './ThemeContext';
import { NotificationBell } from './NotificationBell';

export const Navbar: React.FC = () => {
  const { userProfile, currentUser, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    try {
      setMobileMenuOpen(false);
      await logout();
      navigate('/login');
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  const displayName =
    userProfile?.name ||
    currentUser?.displayName ||
    currentUser?.email?.split('@')[0] ||
    'Team Member';

  const initials =
    displayName
      .split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || 'TM';

  const isAdmin = userProfile?.role === 'admin';

  const sidebarLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
      isActive
        ? 'bg-[#6941C6]/12 text-[#6941C6] dark:bg-[#7855E9]/20 dark:text-[#A98BFF] ring-1 ring-[#6941C6]/20 dark:ring-[#7855E9]/30'
        : 'text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-secondary)]/70 dark:hover:bg-white/5 hover:text-[var(--tt-text-primary)]'
    }`;

  const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition-all ${
      isActive
        ? 'bg-[#6941C6]/12 text-[#6941C6] dark:bg-[#7855E9]/20 dark:text-[#A98BFF]'
        : 'text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-secondary)]/70 dark:hover:bg-white/5 hover:text-[var(--tt-text-primary)]'
    }`;

  return (
    <>
      {/* Desktop Left Sidebar (lg+) */}
      <aside className="hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:w-64 lg:flex-col border-r border-[var(--tt-border)] bg-[var(--tt-bg-secondary)]">
        {/* Brand */}
        <div className="flex h-16 items-center gap-3 px-5 border-b border-[var(--tt-border)]">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#7855E9] to-[#A98BFF] text-white shadow-sm">
            <CheckSquare className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold tracking-tight text-[var(--tt-text-primary)] leading-tight">
              TeamTrack
            </h1>
            <p className="text-[11px] text-[var(--tt-text-secondary)] truncate">
              Business Daily Portal
            </p>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          <NavLink to="/" end className={sidebarLinkClass}>
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            <span>Dashboard</span>
          </NavLink>
          <NavLink to="/daily" className={sidebarLinkClass}>
            <FileText className="h-4 w-4 shrink-0" />
            <span>Daily Update</span>
          </NavLink>
          <NavLink to="/attendance" className={sidebarLinkClass}>
            <CalendarCheck2 className="h-4 w-4 shrink-0" />
            <span>Attendance</span>
          </NavLink>
          <NavLink to="/leaves" className={sidebarLinkClass}>
            <CalendarOff className="h-4 w-4 shrink-0" />
            <span>Leaves</span>
          </NavLink>
          <NavLink to="/calendar" className={sidebarLinkClass}>
            <CalendarDays className="h-4 w-4 shrink-0" />
            <span>Calendar</span>
          </NavLink>
          <NavLink to="/history" className={sidebarLinkClass}>
            <History className="h-4 w-4 shrink-0" />
            <span>History</span>
          </NavLink>

          {isAdmin && (
            <div className="pt-3 mt-3 border-t border-[var(--tt-border)] space-y-1">
              <p className="px-3.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--tt-text-secondary)]">
                Admin
              </p>
              <NavLink to="/analytics" className={sidebarLinkClass}>
                <BarChart3 className="h-4 w-4 shrink-0" />
                <span>Analytics</span>
              </NavLink>
              <NavLink to="/admin/migrate" className={sidebarLinkClass}>
                <Database className="h-4 w-4 shrink-0 text-amber-500" />
                <span>Migrate Tasks</span>
              </NavLink>
            </div>
          )}
        </nav>

        {/* Bottom Theme Switcher + Profile + Logout */}
        <div className="border-t border-[var(--tt-border)] p-3 space-y-3">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex w-full items-center justify-between rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-main)] px-3 py-2 text-xs font-medium text-[var(--tt-text-primary)] hover:opacity-90 transition cursor-pointer"
            aria-label="Toggle theme"
          >
            <span className="flex items-center gap-2">
              {theme === 'dark' ? (
                <Moon className="h-3.5 w-3.5 text-[#A98BFF]" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-amber-500" />
              )}
              <span>{theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</span>
            </span>
            <span className="text-[10px] uppercase tracking-wider text-[var(--tt-text-secondary)]">
              Switch
            </span>
          </button>

          <div className="flex items-center gap-2.5 px-1">
            {currentUser?.photoURL || userProfile?.photoURL ? (
              <img
                src={currentUser?.photoURL || userProfile?.photoURL || ''}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-[#7855E9]/40"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#7855E9]/20 text-[#A98BFF] font-semibold text-xs ring-2 ring-[#7855E9]/40">
                {initials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-semibold text-[var(--tt-text-primary)] truncate">
                  {displayName}
                </p>
                {isAdmin && (
                  <span className="rounded bg-[#7855E9]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#A98BFF]">
                    Admin
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[var(--tt-text-secondary)] truncate">
                {currentUser?.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-500/20 transition cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Top Header Bar (Desktop Notification Bar + Mobile/Tablet Header) */}
      <header className="sticky top-0 z-30 lg:pl-64 border-b border-[var(--tt-border)] bg-[var(--tt-bg-secondary)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          {/* Mobile/Tablet Brand (< lg) */}
          <div className="flex lg:hidden items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#7855E9] to-[#A98BFF] text-white shadow-sm">
              <CheckSquare className="h-5 w-5" />
            </div>
            <div className="truncate">
              <h1 className="text-base font-bold text-[var(--tt-text-primary)] leading-tight">
                TeamTrack
              </h1>
              <p className="text-[11px] text-[var(--tt-text-secondary)] truncate">
                Business Daily Portal
              </p>
            </div>
          </div>

          {/* Desktop subtle spacer */}
          <div className="hidden lg:block text-xs font-medium text-[var(--tt-text-secondary)]">
            KAALVION Workspace
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {/* Theme toggle on Mobile/Tablet */}
            <button
              type="button"
              onClick={toggleTheme}
              className="flex lg:hidden h-10 w-10 items-center justify-center rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-main)] text-[var(--tt-text-primary)] transition cursor-pointer"
              aria-label="Toggle theme"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-[#6941C6]" />
              )}
            </button>

            <NotificationBell />

            {/* Hamburger (< lg) */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="flex lg:hidden h-10 w-10 items-center justify-center rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-main)] text-[var(--tt-text-primary)] transition cursor-pointer"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile/Tablet Slide-Down Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[var(--tt-border)] bg-[var(--tt-bg-secondary)] px-4 py-3 space-y-1 shadow-xl max-h-[calc(100vh-4rem)] overflow-y-auto">
            <NavLink to="/" end className={mobileLinkClass} onClick={() => setMobileMenuOpen(false)}>
              <LayoutDashboard className="h-4 w-4" />
              <span>Dashboard</span>
            </NavLink>
            <NavLink to="/daily" className={mobileLinkClass} onClick={() => setMobileMenuOpen(false)}>
              <FileText className="h-4 w-4" />
              <span>Daily Update</span>
            </NavLink>
            <NavLink to="/attendance" className={mobileLinkClass} onClick={() => setMobileMenuOpen(false)}>
              <CalendarCheck2 className="h-4 w-4" />
              <span>Attendance</span>
            </NavLink>
            <NavLink to="/leaves" className={mobileLinkClass} onClick={() => setMobileMenuOpen(false)}>
              <CalendarOff className="h-4 w-4" />
              <span>Leaves</span>
            </NavLink>
            <NavLink to="/calendar" className={mobileLinkClass} onClick={() => setMobileMenuOpen(false)}>
              <CalendarDays className="h-4 w-4" />
              <span>Calendar</span>
            </NavLink>
            <NavLink to="/history" className={mobileLinkClass} onClick={() => setMobileMenuOpen(false)}>
              <History className="h-4 w-4" />
              <span>History</span>
            </NavLink>

            {isAdmin && (
              <>
                <NavLink to="/analytics" className={mobileLinkClass} onClick={() => setMobileMenuOpen(false)}>
                  <BarChart3 className="h-4 w-4" />
                  <span>Analytics</span>
                </NavLink>
                <NavLink to="/admin/migrate" className={mobileLinkClass} onClick={() => setMobileMenuOpen(false)}>
                  <Database className="h-4 w-4 text-amber-500" />
                  <span>Migrate Tasks</span>
                </NavLink>
              </>
            )}

            <div className="mt-3 border-t border-[var(--tt-border)] pt-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {currentUser?.photoURL || userProfile?.photoURL ? (
                  <img
                    src={currentUser?.photoURL || userProfile?.photoURL || ''}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-[#7855E9]/40"
                  />
                ) : (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#7855E9]/20 text-[#A98BFF] font-semibold text-xs">
                    {initials}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--tt-text-primary)] truncate">
                    {displayName}
                  </p>
                  <p className="text-xs text-[var(--tt-text-secondary)] truncate">
                    {currentUser?.email}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="flex shrink-0 items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-500/20 transition cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        )}
      </header>
    </>
  );
};
