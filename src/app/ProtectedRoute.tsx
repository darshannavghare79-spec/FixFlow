import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/features/auth/AuthContext';
import type { UserRole } from '@/types/database';

interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
  pageTitle: string;
  breadcrumbParent?: { label: string; to: string };
  children: ReactNode;
}

export function ProtectedRoute({
  allowedRoles,
  pageTitle,
  breadcrumbParent,
  children,
}: ProtectedRouteProps) {
  const { profile, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-light-surface flex items-center justify-center p-gutter-lg">
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-xl shadow-sm flex flex-col items-center gap-gutter-md">
          <span className="w-10 h-10 rounded-full bg-accent-container text-on-accent-container flex items-center justify-center animate-pulse">
            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
              sync
            </span>
          </span>
          <span className="font-label text-label-lg text-light-primary">
            Verifying FixFlow session...
          </span>
        </div>
      </div>
    );
  }

  if (!profile) {
    const redirectTo = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?redirectTo=${encodeURIComponent(redirectTo)}`} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    return (
      <AppShell pageTitle="Access Restricted">
        <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-xl shadow-sm flex flex-col items-start gap-gutter-md max-w-2xl">
          <span className="w-12 h-12 rounded-md bg-light-error-container text-light-on-error-container flex items-center justify-center">
            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
              lock
            </span>
          </span>
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-md text-light-primary">
              Access restricted for {profile.role} role
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Your current role (<span className="font-label text-label-md">{profile.role}</span>) does not
              have permission to open <code className="font-mono text-mono-sm">{location.pathname}</code>.
            </p>
          </div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-gutter-xs min-h-[40px] px-gutter-md py-gutter-xs rounded bg-accent text-on-accent font-label text-label-md hover:bg-light-secondary transition-colors"
          >
            Return to Dashboard
          </Link>
        </section>
      </AppShell>
    );
  }

  const resolvedBreadcrumb =
    breadcrumbParent ??
    (pageTitle === 'Complaint Details'
      ? profile.role === 'Admin'
        ? { label: 'Complaint Queue', to: '/admin/complaints' }
        : profile.role === 'Technician'
          ? { label: 'Assigned Tasks', to: '/technician/tasks' }
          : { label: 'My Complaints', to: '/my-complaints' }
      : pageTitle === 'Asset Details'
        ? profile.role === 'Reporter'
          ? { label: 'Home', to: '/dashboard' }
          : { label: 'Asset Register', to: '/assets' }
        : undefined);

  return (
    <AppShell pageTitle={pageTitle} breadcrumbParent={resolvedBreadcrumb}>
      {children}
    </AppShell>
  );
}
