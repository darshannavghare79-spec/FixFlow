import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { FixFlowBrandMark } from '@/components/layout/FixFlowLogo';
import { useAuth } from '@/features/auth/AuthContext';
import { DEMO_ACCOUNTS } from '@/lib/constants';
import type { UserRole } from '@/types/database';
import { getErrorMessage } from '@/utils/formatters';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid work or campus email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { profile, isLoading, isConfigured, authError, signInWithPassword, signInWithDemoRole, clearAuthError } =
    useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [activeDemoRole, setActiveDemoRole] = useState<UserRole | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const searchParams = new URLSearchParams(location.search);
  const redirectTarget = searchParams.get('redirectTo') || '/dashboard';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  if (!isLoading && profile) {
    return <Navigate to={redirectTarget} replace />;
  }

  const onSubmit = async (values: LoginFormValues) => {
    setLocalError(null);
    clearAuthError();
    try {
      await signInWithPassword(values.email, values.password);
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setLocalError(getErrorMessage(err, 'Sign in failed. Check your credentials and try again.'));
    }
  };

  const handleDemoLogin = async (role: UserRole) => {
    setLocalError(null);
    clearAuthError();
    setActiveDemoRole(role);
    try {
      await signInWithDemoRole(role);
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setLocalError(getErrorMessage(err, `Unable to sign in as demo ${role}.`));
    } finally {
      setActiveDemoRole(null);
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen bg-light-surface flex flex-col justify-between">
      {/* Top Minimal Header */}
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant/60 px-gutter-lg py-gutter-md">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <FixFlowBrandMark size={36} />
            <div className="flex flex-col">
              <span className="font-title text-title-md text-light-primary leading-none">FixFlow</span>
              <span className="font-label text-label-sm text-light-on-surface-variant">Smart Maintenance</span>
            </div>
          </div>
          <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-accent-container text-on-accent-container font-label text-label-sm">
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              verified_user
            </span>
            <span>Organization-Isolated Access</span>
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center p-gutter-lg lg:p-gutter-xl">
        <div className="max-w-6xl w-full grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          {/* Left 5 Columns: Standard Sign-In Card */}
          <section className="lg:col-span-5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg lg:p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-headline-lg text-light-primary">Sign in to FixFlow</h1>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Access your organization&apos;s maintenance workspace with role-based permissions.
              </p>
            </div>

            {!isConfigured && (
              <div
                role="alert"
                className="rounded-md bg-warning-container text-on-warning-container p-gutter-md flex items-start gap-gutter-sm"
              >
                <span className="material-symbols-outlined text-headline-md shrink-0" aria-hidden="true">
                  settings_alert
                </span>
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md">Supabase environment variables required</span>
                  <p className="font-body text-body-sm">
                    Set <code className="font-mono text-mono-sm">VITE_SUPABASE_URL</code> and{' '}
                    <code className="font-mono text-mono-sm">VITE_SUPABASE_ANON_KEY</code> in{' '}
                    <code className="font-mono text-mono-sm">.env</code> and run the migrations in{' '}
                    <code className="font-mono text-mono-sm">supabase/</code> to enable live authentication.
                  </p>
                </div>
              </div>
            )}

            {displayError && (
              <div
                role="alert"
                className="rounded-md bg-light-error-container text-light-on-error-container p-gutter-md flex items-start gap-gutter-sm"
              >
                <span className="material-symbols-outlined text-headline-md shrink-0" aria-hidden="true">
                  error
                </span>
                <p className="font-body text-body-sm">{displayError}</p>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-gutter-md" noValidate>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Email address</span>
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="maya.lin@northbridge.edu"
                  disabled={!isConfigured || isSubmitting}
                  className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:opacity-60"
                  {...register('email')}
                />
                {errors.email && (
                  <span className="font-body text-body-sm text-light-error">{errors.email.message}</span>
                )}
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Password</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  disabled={!isConfigured || isSubmitting}
                  className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:opacity-60"
                  {...register('password')}
                />
                {errors.password && (
                  <span className="font-body text-body-sm text-light-error">{errors.password.message}</span>
                )}
              </label>

              <button
                type="submit"
                disabled={!isConfigured || isSubmitting || activeDemoRole !== null}
                className="mt-gutter-xs inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-accent text-on-accent font-label text-label-lg shadow-sm hover:bg-light-secondary transition-colors duration-state-change disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                  login
                </span>
                <span>{isSubmitting ? 'Signing in...' : 'Sign In'}</span>
              </button>
            </form>
          </section>

          {/* Right 7 Columns: Demo Role Login (Real Supabase Auth Sessions) */}
          <section className="lg:col-span-7 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg lg:p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
            <div className="flex flex-wrap items-start justify-between gap-gutter-sm border-b border-light-outline-variant/40 pb-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center gap-gutter-sm">
                  <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                    Demo Mode • Sample Data
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    Northbridge University
                  </span>
                </div>
                <h2 className="font-headline text-headline-md text-light-primary">
                  Quick Demo Role Sign-In
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Each role signs into a real Supabase Auth session with PostgreSQL Row-Level Security enforced.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              {DEMO_ACCOUNTS.map((account) => {
                const isRoleLoading = activeDemoRole === account.role;
                return (
                  <button
                    key={account.role}
                    type="button"
                    disabled={!isConfigured || isSubmitting || activeDemoRole !== null}
                    onClick={() => void handleDemoLogin(account.role)}
                    className="group text-left rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/60 p-gutter-md flex flex-col justify-between gap-gutter-md hover:border-accent hover:bg-accent-container/30 transition-colors duration-state-change disabled:opacity-60"
                  >
                    <div className="flex items-start justify-between gap-gutter-sm">
                      <div className="flex items-center gap-gutter-sm">
                        <span className="w-10 h-10 rounded-md bg-accent-container text-on-accent-container flex items-center justify-center shrink-0">
                          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                            {account.icon}
                          </span>
                        </span>
                        <div className="flex flex-col">
                          <span className="font-title text-title-md text-light-primary">
                            {account.title}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {account.personaName} • {account.subtitle}
                          </span>
                        </div>
                      </div>
                      <span
                        className="material-symbols-outlined text-headline-md text-light-outline group-hover:text-accent transition-colors"
                        aria-hidden="true"
                      >
                        arrow_forward
                      </span>
                    </div>

                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {account.summary}
                    </p>

                    <div className="flex items-center justify-between pt-gutter-xs border-t border-light-outline-variant/40">
                      <span className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                        {account.email}
                      </span>
                      <span className="font-label text-label-sm text-accent">
                        {isRoleLoading ? 'Signing in...' : 'Launch Role'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </main>

      <footer className="px-gutter-lg py-gutter-md text-center font-body text-body-sm text-light-on-surface-variant">
        FixFlow • Role-based Maintenance &amp; Asset Intelligence Platform
      </footer>
    </div>
  );
}
