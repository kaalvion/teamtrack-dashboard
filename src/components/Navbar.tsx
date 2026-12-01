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
} from 'lucide-react';
import { useAuth } from '../firebase/AuthContext';
import { NotificationBell } from './NotificationBell';

export const Navbar: React.FC = () => {
  const { userProfile, currentUser, logout } = useAuth();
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

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  const mobileNavLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur shadow-xs">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-200">
            <CheckSquare className="h-5 w-5" />
          </div>
          <div className="truncate">
            <h1 className="text-base font-semibold text-slate-900 leading-tight">TeamTrack</h1>
            <p className="text-[11px] sm:text-xs text-slate-500 truncate">Business Daily Portal</p>
          </div>
        </div>

        {/* Desktop Navigation (preserved for md+) */}
        <nav className="hidden md:flex items-center gap-1.5 lg:gap-2">
          <NavLink to="/" end className={navLinkClass}>
            <LayoutDashboard className="h-4 w-4" />
            <span className="hidden lg:inline">Dashboard</span>
          </NavLink>

          <NavLink to="/daily" className={navLinkClass}>
            <FileText className="h-4 w-4" />
            <span className="hidden lg:inline">Daily Update</span>
          </NavLink>

          <NavLink to="/attendance" className={navLinkClass}>
            <CalendarCheck2 className="h-4 w-4" />
            <span className="hidden lg:inline">Attendance</span>
          </NavLink>

          <NavLink to="/leaves" className={navLinkClass}>
            <CalendarOff className="h-4 w-4" />
            <span className="hidden lg:inline">Leaves</span>
          </NavLink>

          <NavLink to="/calendar" className={navLinkClass}>
            <CalendarDays className="h-4 w-4" />
            <span className="hidden lg:inline">Calendar</span>
          </NavLink>

          <NavLink to="/history" className={navLinkClass}>
            <History className="h-4 w-4" />
            <span className="hidden lg:inline">History</span>
          </NavLink>

          {isAdmin && (
            <>
              <NavLink to="/analytics" className={navLinkClass} title="Admin Analytics">
                <BarChart3 className="h-4 w-4" />
                <span className="hidden lg:inline">Analytics</span>
              </NavLink>
              <NavLink
                to="/admin/migrate"
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-amber-50 text-amber-700'
                      : 'text-amber-700 hover:bg-amber-50'
                  }`
                }
                title="Admin Task Migration"
              >
                <Database className="h-4 w-4 text-amber-600" />
                <span className="hidden xl:inline">Migrate</span>
              </NavLink>
            </>
          )}

          {/* Notifications + User profile + Logout */}
          <div className="ml-2 flex items-center gap-3 border-l border-slate-200 pl-3 lg:ml-3 lg:pl-4">
            <NotificationBell />
            <div className="flex items-center gap-2.5">
              {currentUser?.photoURL || userProfile?.photoURL ? (
                <img
                  src={currentUser?.photoURL || userProfile?.photoURL || ''}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 rounded-full object-cover ring-2 ring-indigo-200"
                />
              ) : (
                <div
                  title={displayName}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 font-semibold text-xs ring-2 ring-indigo-200"
                >
                  {initials}
                </div>
              )}
              <div className="hidden xl:block text-left">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-medium text-slate-800 leading-none">{displayName}</p>
                  {isAdmin && (
                    <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-indigo-500/20">
                      Admin
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-0.5 leading-none">{currentUser?.email}</p>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 transition cursor-pointer"
              title="Logout"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Logout</span>
            </button>
          </div>
        </nav>

        {/* Mobile Controls (< md) */}
        <div className="flex md:hidden items-center gap-2">
          <NotificationBell />
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1 shadow-lg max-h-[calc(100vh-4rem)] overflow-y-auto">
          <NavLink to="/" end className={mobileNavLinkClass} onClick={() => setMobileMenuOpen(false)}>
            <LayoutDashboard className="h-4 w-4" />
            <span>Dashboard</span>
          </NavLink>

          <NavLink to="/daily" className={mobileNavLinkClass} onClick={() => setMobileMenuOpen(false)}>
            <FileText className="h-4 w-4" />
            <span>Daily Update</span>
          </NavLink>

          <NavLink to="/attendance" className={mobileNavLinkClass} onClick={() => setMobileMenuOpen(false)}>
            <CalendarCheck2 className="h-4 w-4" />
            <span>Attendance</span>
          </NavLink>

          <NavLink to="/leaves" className={mobileNavLinkClass} onClick={() => setMobileMenuOpen(false)}>
            <CalendarOff className="h-4 w-4" />
            <span>Leaves</span>
          </NavLink>

          <NavLink to="/calendar" className={mobileNavLinkClass} onClick={() => setMobileMenuOpen(false)}>
            <CalendarDays className="h-4 w-4" />
            <span>Calendar</span>
          </NavLink>

          <NavLink to="/history" className={mobileNavLinkClass} onClick={() => setMobileMenuOpen(false)}>
            <History className="h-4 w-4" />
            <span>History</span>
          </NavLink>

          {isAdmin && (
            <>
              <NavLink to="/analytics" className={mobileNavLinkClass} onClick={() => setMobileMenuOpen(false)}>
                <BarChart3 className="h-4 w-4" />
                <span>Analytics</span>
              </NavLink>
              <NavLink
                to="/admin/migrate"
                className={mobileNavLinkClass}
                onClick={() => setMobileMenuOpen(false)}
              >
                <Database className="h-4 w-4 text-amber-600" />
                <span>Migrate Tasks</span>
              </NavLink>
            </>
          )}

          {/* Mobile User Info & Logout */}
          <div className="mt-3 border-t border-slate-100 pt-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {currentUser?.photoURL || userProfile?.photoURL ? (
                <img
                  src={currentUser?.photoURL || userProfile?.photoURL || ''}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-indigo-200"
                />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 font-semibold text-xs ring-2 ring-indigo-200">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-medium text-slate-800 truncate">{displayName}</p>
                  {isAdmin && (
                    <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                      Admin
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 truncate">{currentUser?.email}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="flex shrink-0 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
