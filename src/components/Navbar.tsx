import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../firebase/AuthContext';
import { subscribeToCalendarEvents } from '../firebase/calendar';
import { CalendarEventDocument } from '../firebase/firebase';
import { getISTDateString } from '../utils/pureDateUtils';
import {
  CheckSquare,
  LogOut,
  History,
  LayoutDashboard,
  FileText,
  CalendarCheck,
  CalendarOff,
  CalendarDays,
  BarChart3,
  Database,
  Sun,
  Moon,
  ArrowLeft,
  ArrowUpRight,
  Video,
  Clock,
} from 'lucide-react';
import { NotificationBell } from './NotificationBell';
import { useTheme } from './ThemeContext';

export const Navbar: React.FC = () => {
  const { currentUser, userProfile, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [todayEvents, setTodayEvents] = useState<CalendarEventDocument[]>([]);

  const isAdmin = userProfile?.role === 'admin';
  const todayIST = getISTDateString();

  useEffect(() => {
    const unsub = subscribeToCalendarEvents((events) => {
      const todays = events
        .filter((e) => e.date === todayIST)
        .sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
      setTodayEvents(todays);
    });
    return () => unsub();
  }, [todayIST]);

  const handleSignOut = async () => {
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (err) {
      console.error('Failed to sign out:', err);
    }
  };

  const navItems = [
    { to: '/', label: 'Workspace', icon: LayoutDashboard, end: true },
    { to: '/daily', label: 'Daily Update', icon: FileText },
    { to: '/attendance', label: 'Attendance', icon: CalendarCheck },
    { to: '/leaves', label: 'Leaves', icon: CalendarOff },
    { to: '/calendar', label: 'Calendar', icon: CalendarDays },
    { to: '/history', label: 'History', icon: History },
    ...(isAdmin
      ? [
          { to: '/analytics', label: 'Analytics', icon: BarChart3 },
          { to: '/admin/migrate', label: 'Migrate', icon: Database },
        ]
      : []),
  ];

  const nowTime = new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  });

  const displayName = userProfile?.name || currentUser?.displayName || 'Member';
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <>
      {/* 1. Slim Left Icon Sidebar (Desktop lg+) */}
      <aside className="hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:w-20 lg:flex-col lg:items-center lg:justify-between lg:border-r lg:border-[var(--tt-border)] lg:bg-[var(--tt-bg-secondary)] lg:py-5 lg:z-40">
        {/* Top: Logo + Back */}
        <div className="flex flex-col items-center gap-4">
          <NavLink
            to="/"
            title="TeamTrack Workspace"
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--tt-accent-primary)] text-[#0B0B0C] shadow-lg shadow-[#FFA13A]/25 transition hover:scale-105"
          >
            <CheckSquare className="h-5 w-5" />
          </NavLink>

          <button
            type="button"
            onClick={() => navigate(-1)}
            title="Go Back"
            aria-label="Go Back"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--tt-border)] bg-[var(--tt-bg-card)] text-[var(--tt-text-secondary)] hover:text-[var(--tt-text-primary)] hover:border-[var(--tt-accent-primary)]/50 transition cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        </div>

        {/* Center: Icon-only Navigation */}
        <nav aria-label="Primary Navigation" className="flex flex-col items-center gap-2.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                title={item.label}
                aria-label={item.label}
                className={({ isActive }) =>
                  `flex h-11 w-11 items-center justify-center rounded-full transition-all ${
                    isActive
                      ? 'ring-2 ring-[#FFA13A] bg-[#FFA13A]/15 text-[#FFA13A] shadow-md shadow-[#FFA13A]/15'
                      : 'text-[var(--tt-text-secondary)] hover:bg-[var(--tt-bg-card)] hover:text-[var(--tt-text-primary)]'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom: Theme Toggle + Sign Out */}
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label="Toggle Theme"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--tt-border)] bg-[var(--tt-bg-card)] text-[var(--tt-text-secondary)] hover:text-[#FFA13A] transition cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-[#FFA13A]" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            title="Sign Out"
            aria-label="Sign Out"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-rose-500/20 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 transition cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* 2. Top Bar with White Pill "Your Schedule" Strip + Bell + Google Avatar */}
      <header className="sticky top-0 z-30 lg:pl-20 bg-[var(--tt-bg-main)]/85 backdrop-blur-md border-b border-[var(--tt-border)]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          {/* White Pill-Shaped "Your Schedule" Strip */}
          <div className="flex flex-1 items-center justify-between gap-3 rounded-full bg-white text-[#0B0B0C] px-3 py-1.5 shadow-sm border border-black/5 min-w-0 max-w-3xl">
            <div className="flex items-center gap-2.5 min-w-0 overflow-hidden">
              <span className="shrink-0 rounded-full bg-[#0B0B0C] text-white px-3 py-1 text-xs font-semibold">
                {todayIST}
              </span>
              <span className="hidden sm:inline text-xs font-semibold tracking-tight text-[#0B0B0C] shrink-0">
                Your Schedule
              </span>

              {/* Orange Timeline */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFA13A]/15 text-[#D96B27] px-2.5 py-0.5 text-[11px] font-semibold shrink-0">
                  <Clock className="h-3 w-3" />
                  Now {nowTime}
                </span>

                {todayEvents.length === 0 ? (
                  <span className="text-xs text-[#6B6B6E] truncate">No events scheduled today</span>
                ) : (
                  todayEvents.slice(0, 3).map((ev) => (
                    <span
                      key={ev.id}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#FFA13A] text-[#0B0B0C] px-2.5 py-0.5 text-[11px] font-semibold shrink-0"
                    >
                      {ev.category === 'meeting' && <Video className="h-3 w-3" />}
                      <span className="truncate max-w-[110px]">{ev.title}</span>
                      <span className="opacity-75">{ev.startTime}</span>
                    </span>
                  ))
                )}
              </div>
            </div>

            <NavLink
              to="/calendar"
              title="Open Full Calendar"
              aria-label="Open Full Calendar"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0B0B0C] text-white hover:bg-[#FFA13A] hover:text-[#0B0B0C] transition"
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
            </NavLink>
          </div>

          {/* Right: Notification Bell + User Avatar */}
          <div className="flex items-center gap-2.5 shrink-0">
            <NotificationBell />

            {currentUser?.photoURL ? (
              <img
                src={currentUser.photoURL}
                alt={displayName}
                title={`${displayName} (${currentUser.email})`}
                className="h-9 w-9 rounded-full object-cover ring-2 ring-[#FFA13A]/60"
              />
            ) : (
              <div
                title={displayName}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FFA13A] text-[#0B0B0C] text-xs font-bold"
              >
                {initial}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 3. Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 flex items-center justify-around border-t border-[var(--tt-border)] bg-[var(--tt-bg-secondary)]/95 backdrop-blur-md py-2 px-2"
      >
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              aria-label={item.label}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 rounded-full p-2 transition ${
                  isActive
                    ? 'text-[#FFA13A] ring-1 ring-[#FFA13A]/50 bg-[#FFA13A]/10'
                    : 'text-[var(--tt-text-secondary)]'
                }`
              }
            >
              <Icon className="h-5 w-5" />
            </NavLink>
          );
        })}
      </nav>
    </>
  );
};
