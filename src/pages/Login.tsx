import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../firebase/AuthContext';
import { AlertCircle, Loader2, CheckSquare } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { signInWithGoogle } = useAuth();
  const navigate = useNavigate();

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);

    try {
      await signInWithGoogle();
      navigate('/', { replace: true });
    } catch (err: any) {
      console.error('Google Sign-In Error:', err);
      const code = err?.code || '';
      const message = err?.message || '';

      if (message.includes('Access not granted') || message === 'NOT_ALLOWED') {
        setError('Access not granted. Contact admin.');
      } else if (code === 'auth/popup-closed-by-user') {
        setError('Sign-in cancelled. The Google popup was closed before completing authentication.');
      } else if (code === 'auth/popup-blocked') {
        setError('Google popup was blocked by your browser. Redirecting to Google...');
      } else if (code === 'auth/network-request-failed') {
        setError('Network error: Unable to reach Google/Firebase servers. Please check your internet connection.');
      } else if (code === 'auth/unauthorized-domain') {
        setError('This domain is not authorized in Firebase Console for OAuth. Please add it to Authorized Domains.');
      } else {
        setError(message || 'Failed to sign in with Google. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--tt-bg-main)] px-4 py-12 sm:px-6 lg:px-8">
      <div className="tt-card w-full max-w-md space-y-8 p-8 sm:p-10">
        {/* Brand / Header */}
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--tt-accent-primary)] text-white shadow-lg shadow-[#7855E9]/30">
            <CheckSquare className="h-7 w-7" />
          </div>
          <h2 className="mt-5 text-2xl font-bold tracking-tight text-[var(--tt-text-primary)]">
            Sign in to TeamTrack
          </h2>
          <p className="mt-2 text-sm text-[var(--tt-text-secondary)]">
            Business Daily Task Portal for the 4-member core team
          </p>
        </div>

        {/* Error notification alert */}
        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-600 dark:text-rose-300 animate-in fade-in">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-500 mt-0.5" />
            <div className="flex-1 font-medium">{error}</div>
          </div>
        )}

        {/* Google-Only Sign-In Button */}
        <div className="mt-6 space-y-4">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-[var(--tt-border)] bg-[var(--tt-bg-secondary)] px-4 py-3 text-sm font-semibold text-[var(--tt-text-primary)] shadow-xs hover:border-[var(--tt-accent-primary)]/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tt-accent-primary)] disabled:opacity-70 transition cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin text-[var(--tt-accent-primary)] dark:text-[var(--tt-accent-secondary)]" />
                <span>Connecting to Google...</span>
              </>
            ) : (
              <>
                <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Sign in with Google</span>
              </>
            )}
          </button>
        </div>

        <div className="pt-2 text-center text-xs text-[var(--tt-text-secondary)] border-t border-[var(--tt-border)]">
          Internal access restricted to registered team members.
        </div>
      </div>
    </div>
  );
};
