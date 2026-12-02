import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { DashboardPage, HistoryPage, LoginPage, MigrationPage, DailyUpdatePage, AttendancePage, LeavesPage, CalendarPage, AnalyticsPage } from './pages';
import { ProtectedRoute, PublicOnlyRoute, AdminRoute } from './components/RouteGuards';
import { useAuth } from './firebase/AuthContext';

export const App: React.FC = () => {
  const { currentUser, isLocked, userProfile } = useAuth();
  const showNavbar = Boolean(currentUser) && !(isLocked && userProfile?.role !== 'admin');

  return (
    <div className="min-h-screen bg-[var(--tt-bg-main)] text-[var(--tt-text-primary)] flex flex-col font-sans">
      {/* Navbar + Sidebar only visible to authenticated, unlocked users */}
      {showNavbar && <Navbar />}

      <main className={`flex-1 ${showNavbar ? 'lg:pl-20 pb-20 lg:pb-6' : ''}`}>
        <Routes>
          {/* Public login route: If logged in, redirects automatically to Dashboard */}
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />

          {/* Protected routes: Any unauthenticated visit redirects to /login */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/history"
            element={
              <ProtectedRoute>
                <HistoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/daily"
            element={
              <ProtectedRoute>
                <DailyUpdatePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/attendance"
            element={
              <ProtectedRoute>
                <AttendancePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/leaves"
            element={
              <ProtectedRoute>
                <LeavesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/calendar"
            element={
              <ProtectedRoute>
                <CalendarPage />
              </ProtectedRoute>
            }
          />

          {/* Admin-only Routes */}
          <Route
            path="/analytics"
            element={
              <AdminRoute>
                <AnalyticsPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/migrate"
            element={
              <AdminRoute>
                <MigrationPage />
              </AdminRoute>
            }
          />

          {/* Catch-all route redirects back to root (which triggers auth guard) */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
};

export default App;
