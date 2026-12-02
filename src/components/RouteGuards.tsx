import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../firebase/AuthContext';
import { Loader2 } from 'lucide-react';
import { LockedAccountScreen } from './LockedAccountScreen';

export const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, userProfile, isLocked, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--tt-bg-main)]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)]" />
          <p className="text-sm font-medium text-[var(--tt-text-secondary)]">Checking authorization...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (isLocked && userProfile?.role !== 'admin') {
    return <LockedAccountScreen />;
  }

  return <>{children}</>;
};

export const PublicOnlyRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--tt-bg-main)]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)]" />
          <p className="text-sm font-medium text-[var(--tt-text-secondary)]">Loading portal...</p>
        </div>
      </div>
    );
  }

  if (currentUser) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

/**
 * AdminRoute: Restricts access exclusively to users with role === 'admin'.
 * Redirects unauthorized authenticated users back to Dashboard.
 */
export const AdminRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, userProfile, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--tt-bg-main)]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)]" />
          <p className="text-sm font-medium text-[var(--tt-text-secondary)]">Verifying administrative access...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (userProfile?.role !== 'admin') {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

