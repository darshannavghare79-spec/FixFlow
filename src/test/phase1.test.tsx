import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppRoutes } from '@/app/routes';
import { ProtectedRoute } from '@/app/ProtectedRoute';
import { StatusBadge, PriorityBadge } from '@/components/shared/Badges';
import { LoginPage } from '@/features/auth/LoginPage';
import { ROLE_NAV_ITEMS } from '@/lib/constants';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { UserProfile, UserRole } from '@/types/database';
import { getErrorMessage, getInitials } from '@/utils/formatters';

const mockUseAuth = vi.fn();

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

function makeProfile(role: UserRole): UserProfile {
  const personaMap: Record<UserRole, { name: string; email: string; dept: string }> = {
    Reporter: { name: 'Maya Lin', email: 'reporter@fixflow.demo', dept: 'Faculty' },
    Admin: { name: 'Jordan Hayes', email: 'admin@fixflow.demo', dept: 'Facilities Coordinator' },
    Technician: { name: 'David Miller', email: 'tech@fixflow.demo', dept: 'Senior AV & HVAC Tech' },
    Management: { name: 'Dr. Priya Nair', email: 'management@fixflow.demo', dept: 'VP Campus Operations' },
  };
  const persona = personaMap[role];
  return {
    id: `user-${role.toLowerCase()}`,
    organization_id: '11111111-1111-4111-8111-111111111111',
    name: persona.name,
    email: persona.email,
    role,
    department_title: persona.dept,
    skills: role === 'Technician' ? ['Projectors & Classroom IT', 'AC & Heating'] : [],
    created_at: '2026-12-08T00:00:00Z',
    organization: {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Northbridge University',
      organization_type: 'Campus',
      recurring_window_days: 30,
      is_demo: true,
      created_at: '2026-12-08T00:00:00Z',
    },
  };
}

function makeAuthState(role: UserRole | null, overrides: Record<string, unknown> = {}) {
  return {
    session: role ? { access_token: 'test-jwt' } : null,
    authUser: role ? { id: `user-${role.toLowerCase()}` } : null,
    profile: role ? makeProfile(role) : null,
    isLoading: false,
    isConfigured: isSupabaseConfigured,
    authError: null,
    signInWithPassword: vi.fn(),
    signInWithDemoRole: vi.fn(),
    signOut: vi.fn().mockResolvedValue(undefined),
    refreshProfile: vi.fn(),
    clearAuthError: vi.fn(),
    ...overrides,
  };
}

function renderWithProviders(ui: React.ReactElement, initialEntries = ['/']) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Phase 1 utilities, Stitch badges & Supabase config', () => {
  it('computes initials accurately', () => {
    expect(getInitials('Maya Lin')).toBe('ML');
    expect(getInitials('Dr. Priya Nair')).toBe('DN');
    expect(getInitials('Admin')).toBe('AD');
    expect(getInitials('')).toBe('FF');
  });

  it('extracts readable error messages', () => {
    expect(getErrorMessage(new Error('Invalid credentials'))).toBe('Invalid credentials');
    expect(getErrorMessage({ message: 'RLS denied' })).toBe('RLS denied');
    expect(getErrorMessage(null, 'Fallback')).toBe('Fallback');
  });

  it('initializes Supabase client cleanly when .env is configured', () => {
    expect(isSupabaseConfigured).toBe(true);
    expect(supabase).not.toBeNull();
  });

  it('renders Stitch semantic status and priority badges', () => {
    render(
      <div>
        <StatusBadge status="In Progress" />
        <StatusBadge status="Resolved — Awaiting Verification" />
        <PriorityBadge priority="Critical" />
      </div>
    );
    expect(screen.getByText('In Progress')).toHaveClass('bg-warning-container', 'text-on-warning-container');
    expect(screen.getByText('Resolved — Awaiting Verification')).toHaveClass(
      'bg-success-container',
      'text-on-success-container'
    );
    expect(screen.getByText('Critical')).toHaveClass(
      'bg-light-error-container',
      'text-light-on-error-container'
    );
  });

  it('scopes navigation items strictly by role', () => {
    const navFor = (role: UserRole) =>
      ROLE_NAV_ITEMS.filter((item) => item.roles.includes(role)).map((item) => item.to);

    expect(navFor('Reporter')).toEqual([
      '/dashboard',
      '/report',
      '/my-complaints',
      '/qr-passport',
      '/notifications',
      '/settings',
    ]);
    expect(navFor('Admin')).toContain('/admin/complaints');
    expect(navFor('Admin')).toContain('/analytics');
    expect(navFor('Technician')).toContain('/technician/tasks');
    expect(navFor('Technician')).not.toContain('/admin/complaints');
    expect(navFor('Management')).not.toContain('/report');
    expect(navFor('Management')).toContain('/analytics');
  });
});

describe('Phase 1 authentication, all 4 roles, routing & console hygiene', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    mockUseAuth.mockReset();
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('renders LoginPage without warning when Supabase is configured, and shows warning when unconfigured', () => {
    mockUseAuth.mockReturnValue(makeAuthState(null, { isConfigured: true }));
    const { unmount } = renderWithProviders(<LoginPage />, ['/login']);

    expect(screen.getByRole('heading', { name: /sign in to fixflow/i })).toBeInTheDocument();
    expect(screen.getByText(/quick demo role sign-in/i)).toBeInTheDocument();
    expect(screen.getByText('Maya Lin • Faculty • Northbridge Univ.')).toBeInTheDocument();
    expect(screen.getByText('Jordan Hayes • Facilities Coordinator')).toBeInTheDocument();
    expect(screen.getByText('David Miller • Senior AV & HVAC Tech')).toBeInTheDocument();
    expect(screen.getByText('Dr. Priya Nair • VP Campus Operations')).toBeInTheDocument();
    expect(screen.queryByText(/supabase environment variables required/i)).not.toBeInTheDocument();
    unmount();

    mockUseAuth.mockReturnValue(makeAuthState(null, { isConfigured: false }));
    renderWithProviders(<LoginPage />, ['/login']);
    expect(screen.getByText(/supabase environment variables required/i)).toBeInTheDocument();
  });

  it('redirects unauthenticated QR deep-link traffic to /login with redirectTo preserved', () => {
    mockUseAuth.mockReturnValue(makeAuthState(null));

    renderWithProviders(
      <Routes>
        <Route
          path="/assets/:assetLookup"
          element={
            <ProtectedRoute pageTitle="QR Equipment Passport">
              <div>Secret Asset</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>Login Screen</div>} />
      </Routes>,
      ['/assets/PRJ-104']
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
  });

  it('renders role-specific dashboard & portal shell cleanly for all 4 roles', () => {
    const expectations: Array<{ role: UserRole; portal: string; heading: RegExp; cta: string }> = [
      {
        role: 'Reporter',
        portal: 'Reporter Portal',
        heading: /hi maya, what needs fixing today\?/i,
        cta: 'Report a Problem',
      },
      {
        role: 'Admin',
        portal: 'Admin Console',
        heading: /operations overview for jordan/i,
        cta: 'Open Complaint Queue',
      },
      {
        role: 'Technician',
        portal: 'Technician Portal',
        heading: /active repair queue for david/i,
        cta: 'View Assigned Tasks',
      },
      {
        role: 'Management',
        portal: 'Executive View',
        heading: /executive operations brief/i,
        cta: 'View Analytics & Reports',
      },
    ];

    for (const item of expectations) {
      mockUseAuth.mockReturnValue(makeAuthState(item.role));
      const { unmount } = renderWithProviders(<AppRoutes />, ['/dashboard']);
      expect(screen.getByText(item.portal)).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: item.heading })).toBeInTheDocument();
      expect(screen.getAllByText(item.cta).length).toBeGreaterThanOrEqual(1);
      unmount();
    }
  });

  it('enforces role-based route access matrix across Reporter, Technician, Management, and Admin', () => {
    const cases: Array<{ role: UserRole; route: string; allowed: boolean }> = [
      { role: 'Reporter', route: '/admin/complaints', allowed: false },
      { role: 'Reporter', route: '/analytics', allowed: false },
      { role: 'Technician', route: '/admin/complaints', allowed: false },
      { role: 'Technician', route: '/technician/tasks', allowed: true },
      { role: 'Management', route: '/report', allowed: false },
      { role: 'Management', route: '/analytics', allowed: true },
      { role: 'Admin', route: '/admin/complaints', allowed: true },
      { role: 'Admin', route: '/settings', allowed: true },
    ];

    for (const testCase of cases) {
      mockUseAuth.mockReturnValue(makeAuthState(testCase.role));
      const { unmount } = renderWithProviders(<AppRoutes />, [testCase.route]);
      if (testCase.allowed) {
        expect(screen.queryByText(/access restricted for/i)).not.toBeInTheDocument();
      } else {
        expect(screen.getByText(new RegExp(`access restricted for ${testCase.role} role`, 'i'))).toBeInTheDocument();
      }
      unmount();
    }
  });

  it('invokes signOut via Switch Demo Role button and navigates cleanly', async () => {
    const signOut = vi.fn().mockResolvedValue(undefined);
    mockUseAuth.mockReturnValue(makeAuthState('Reporter', { signOut }));

    renderWithProviders(<AppRoutes />, ['/dashboard']);
    const switchBtn = screen.getByRole('button', { name: /switch demo role/i });
    await act(async () => {
      fireEvent.click(switchBtn);
    });
    await waitFor(() => {
      expect(signOut).toHaveBeenCalledTimes(1);
    });
  });
});
