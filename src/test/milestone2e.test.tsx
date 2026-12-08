import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { ComplaintDetailsPage } from '@/features/complaints/ComplaintDetailsPage';
import type {
  ComplaintDetailBundle,
  ComplaintWithRelations,
} from '@/features/complaints/api';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';
import type { AppNotification, Complaint, UserProfile } from '@/types/database';

const mockUseAuth = vi.fn();
const mockUseOrgComplaints = vi.fn();
const mockUseOrgTechnicians = vi.fn();
const mockUseComplaintDetail = vi.fn();
const mockVerifyComplaintRepair = vi.fn();
const mockUseUserNotifications = vi.fn();
const mockMarkReadMutate = vi.fn();
const mockMarkReadMutateAsync = vi.fn();
const mockMarkAllMutate = vi.fn();

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/features/realtime/useRealtimeSync', () => ({
  useRealtimeSync: vi.fn(),
}));

vi.mock('@/features/complaints/api', async () => {
  const actual = await vi.importActual<typeof import('@/features/complaints/api')>(
    '@/features/complaints/api'
  );
  return {
    ...actual,
    useOrgComplaints: (...args: unknown[]) => mockUseOrgComplaints(...args),
    useOrgTechnicians: (...args: unknown[]) => mockUseOrgTechnicians(...args),
    useComplaintDetail: (...args: unknown[]) => mockUseComplaintDetail(...args),
    verifyComplaintRepair: (...args: unknown[]) => mockVerifyComplaintRepair(...args),
  };
});

vi.mock('@/features/notifications/api', async () => {
  const actual = await vi.importActual<typeof import('@/features/notifications/api')>(
    '@/features/notifications/api'
  );
  return {
    ...actual,
    useUserNotifications: (...args: unknown[]) => mockUseUserNotifications(...args),
    useMarkNotificationRead: () => ({
      mutate: mockMarkReadMutate,
      mutateAsync: mockMarkReadMutateAsync,
      isPending: false,
    }),
    useMarkAllNotificationsRead: () => ({
      mutate: mockMarkAllMutate,
      isPending: false,
      isError: false,
      error: null,
    }),
  };
});

function makeProfile(role: UserProfile['role'], id = `user-${role.toLowerCase()}`): UserProfile {
  return {
    id,
    organization_id: 'org-1',
    name:
      role === 'Reporter'
        ? 'Maya Lin'
        : role === 'Admin'
          ? 'Jordan Hayes'
          : role === 'Technician'
            ? 'David Miller'
            : 'Dr. Priya Nair',
    email: `${role.toLowerCase()}@fixflow.demo`,
    role,
    department_title: role === 'Reporter' ? 'Faculty' : 'Facilities',
    skills: role === 'Technician' ? ['Projectors & Classroom IT'] : [],
    created_at: '2026-12-01T00:00:00Z',
    organization: {
      id: 'org-1',
      name: 'Northbridge University',
      organization_type: 'Campus',
      recurring_window_days: 30,
      is_demo: true,
      created_at: '2026-12-01T00:00:00Z',
    },
  };
}

const sampleComplaints: ComplaintWithRelations[] = [
  {
    id: 'c-awaiting',
    ticket_code: '#FF-2034',
    organization_id: 'org-1',
    reporter_id: 'user-reporter',
    asset_id: null,
    location_id: 'loc-1',
    title: 'Projector no HDMI signal',
    description: 'No display',
    category: 'Projectors & Classroom IT',
    priority: 'High',
    status: 'Resolved — Awaiting Verification',
    image_url: null,
    assigned_technician_id: 'user-technician',
    due_at: '2099-01-01T00:00:00Z',
    is_safety_flagged: false,
    ai_suggested_category: null,
    ai_suggested_priority: null,
    ai_suggestion_reason: null,
    created_at: '2026-12-04T10:00:00Z',
    updated_at: '2026-12-06T16:15:00Z',
    resolved_at: '2026-12-06T16:15:00Z',
    closed_at: null,
    location: { id: 'loc-1', name: 'Lecture Hall 2B', building: 'Wing B', floor: '2', area: null },
    asset: null,
    reporter: { id: 'user-reporter', name: 'Maya Lin', email: 'reporter@fixflow.demo', department_title: 'Faculty' },
    assigned_technician: {
      id: 'user-technician',
      name: 'David Miller',
      email: 'tech@fixflow.demo',
      skills: ['Projectors & Classroom IT'],
    },
  },
  {
    id: 'c-unassigned',
    ticket_code: '#FF-2041',
    organization_id: 'org-1',
    reporter_id: 'user-reporter',
    asset_id: null,
    location_id: 'loc-2',
    title: 'AC not cooling',
    description: 'Warm air',
    category: 'AC, Heating & Ventilation',
    priority: 'Critical',
    status: 'Submitted',
    image_url: null,
    assigned_technician_id: null,
    due_at: '2020-01-01T00:00:00Z',
    is_safety_flagged: true,
    ai_suggested_category: null,
    ai_suggested_priority: null,
    ai_suggestion_reason: null,
    created_at: '2026-12-07T10:00:00Z',
    updated_at: '2026-12-08T10:00:00Z',
    resolved_at: null,
    closed_at: null,
    location: { id: 'loc-2', name: 'Science Block • Room 204', building: 'Science', floor: '2', area: null },
    asset: null,
    reporter: { id: 'user-reporter', name: 'Maya Lin', email: 'reporter@fixflow.demo', department_title: 'Faculty' },
    assigned_technician: null,
  },
];

const sampleNotifications: AppNotification[] = [
  {
    id: 'n-1',
    user_id: 'user-reporter',
    complaint_id: 'c-awaiting',
    title: 'Repair ready for your confirmation — #FF-2034',
    message: 'David Miller finished repairing Projector in Lecture Hall 2B.',
    is_read: false,
    created_at: '2026-12-08T10:00:00Z',
  },
  {
    id: 'n-2',
    user_id: 'user-reporter',
    complaint_id: 'c-unassigned',
    title: 'Technician assigned — #FF-2041',
    message: 'Assigned to team.',
    is_read: true,
    created_at: '2026-12-08T09:00:00Z',
  },
];

function renderWithQuery(ui: React.ReactElement, initialEntries = ['/']) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Milestone 2E Final Application Completion', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockMarkReadMutateAsync.mockResolvedValue(undefined);
    mockUseOrgComplaints.mockReturnValue({
      data: sampleComplaints,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockUseOrgTechnicians.mockReturnValue({
      data: [makeProfile('Technician', 'user-technician')],
      isLoading: false,
      isError: false,
      error: null,
    });
    mockUseUserNotifications.mockReturnValue({
      data: sampleNotifications,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('enables Reporter owner verification and reopening, while blocking non-owner Reporter', async () => {
    const bundle: ComplaintDetailBundle = {
      complaint: sampleComplaints[0],
      statusHistory: [],
      workLogs: [],
      verifications: [],
    };
    mockUseComplaintDetail.mockReturnValue({
      data: bundle,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockVerifyComplaintRepair.mockResolvedValue({
      ...(sampleComplaints[0] as Complaint),
      status: 'Closed',
    });

    // 1. Original reporter sees VerificationPanel and can Confirm with star rating
    mockUseAuth.mockReturnValue({ profile: makeProfile('Reporter', 'user-reporter'), signOut: vi.fn() });
    const { unmount } = renderWithQuery(
      <Routes>
        <Route path="/complaints/:id" element={<ComplaintDetailsPage />} />
      </Routes>,
      ['/complaints/c-awaiting']
    );

    expect(screen.getByRole('button', { name: /confirm repair/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '4 stars' }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /confirm repair/i }));
    });
    await waitFor(() => {
      expect(mockVerifyComplaintRepair).toHaveBeenCalledWith({
        complaintId: 'c-awaiting',
        result: 'Verified',
        rating: 4,
        reason: undefined,
      });
    });
    unmount();

    // 2. Non-owner Reporter must NOT see VerificationPanel
    mockUseAuth.mockReturnValue({ profile: makeProfile('Reporter', 'other-reporter'), signOut: vi.fn() });
    renderWithQuery(
      <Routes>
        <Route path="/complaints/:id" element={<ComplaintDetailsPage />} />
      </Routes>,
      ['/complaints/c-awaiting']
    );
    expect(screen.queryByRole('button', { name: /confirm repair/i })).not.toBeInTheDocument();
  });

  it('renders NotificationsPage, marks individual and all read, and navigates on click', async () => {
    mockUseAuth.mockReturnValue({ profile: makeProfile('Reporter'), signOut: vi.fn() });

    renderWithQuery(
      <Routes>
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/complaints/:id" element={<div>Complaint Target Page</div>} />
      </Routes>,
      ['/notifications']
    );

    expect(
      screen.getByText('Repair ready for your confirmation — #FF-2034')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /mark all as read/i }));
    expect(mockMarkAllMutate).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /mark read/i }));
    expect(mockMarkReadMutate).toHaveBeenCalledWith('n-1');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /confirm repair/i }));
    });
    await waitFor(() => {
      expect(mockMarkReadMutateAsync).toHaveBeenCalledWith('n-1');
    });
    expect(await screen.findByText('Complaint Target Page')).toBeInTheDocument();
  });

  it('renders live KPI dashboards for Reporter, Admin, and Technician roles', () => {
    // Reporter
    mockUseAuth.mockReturnValue({ profile: makeProfile('Reporter'), signOut: vi.fn() });
    const { unmount: u1 } = renderWithQuery(<DashboardPage />, ['/dashboard']);
    expect(screen.getByRole('heading', { name: /hi maya, what needs fixing today\?/i })).toBeInTheDocument();
    expect(screen.getByText('My Reported Issues')).toBeInTheDocument();
    expect(screen.getByText('Confirm or Reopen')).toBeInTheDocument();
    expect(screen.getByText('Recent Updates')).toBeInTheDocument();
    u1();

    // Admin
    mockUseAuth.mockReturnValue({ profile: makeProfile('Admin'), signOut: vi.fn() });
    const { unmount: u2 } = renderWithQuery(<DashboardPage />, ['/dashboard']);
    expect(screen.getByRole('heading', { name: /operations overview for jordan/i })).toBeInTheDocument();
    expect(screen.getByText('Priority Attention Queue')).toBeInTheDocument();
    expect(screen.getByText('Technician Workload')).toBeInTheDocument();
    expect(screen.getByText('David Miller')).toBeInTheDocument();
    u2();

    // Technician
    mockUseAuth.mockReturnValue({ profile: makeProfile('Technician'), signOut: vi.fn() });
    renderWithQuery(<DashboardPage />, ['/dashboard']);
    expect(screen.getByRole('heading', { name: /active repair queue for david/i })).toBeInTheDocument();
    expect(screen.getByText('My Active Tasks')).toBeInTheDocument();
  });

  it('implements functional global topbar search navigating to complaint details', async () => {
    mockUseAuth.mockReturnValue({ profile: makeProfile('Admin'), signOut: vi.fn() });

    renderWithQuery(
      <Routes>
        <Route
          path="/dashboard"
          element={
            <AppShell pageTitle="Home">
              <div>Dashboard Body</div>
            </AppShell>
          }
        />
        <Route path="/complaints/:id" element={<div>Navigated to #FF-2041</div>} />
      </Routes>,
      ['/dashboard']
    );

    const searchInput = screen.getByLabelText(/global complaint search/i);
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: '2041' } });

    const matchButton = await screen.findByRole('button', { name: /ac not cooling/i });
    fireEvent.click(matchButton);

    expect(await screen.findByText('Navigated to #FF-2041')).toBeInTheDocument();
  });
});
