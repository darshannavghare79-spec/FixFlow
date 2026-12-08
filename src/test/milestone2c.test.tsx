import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AdminComplaintQueuePage } from '@/features/admin/AdminComplaintQueuePage';
import { ComplaintDetailsPage } from '@/features/complaints/ComplaintDetailsPage';
import type {
  ComplaintDetailBundle,
  ComplaintWithRelations,
} from '@/features/complaints/api';
import type { Complaint, LocationRecord, UserProfile } from '@/types/database';

const mockUseAuth = vi.fn();
const mockUseOrgComplaints = vi.fn();
const mockUseOrgLocations = vi.fn();
const mockUseOrgTechnicians = vi.fn();
const mockUseComplaintDetail = vi.fn();
const mockAssignComplaintTechnician = vi.fn();
const mockTransitionComplaintStatus = vi.fn();

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/features/complaints/api', async () => {
  const actual = await vi.importActual<typeof import('@/features/complaints/api')>(
    '@/features/complaints/api'
  );
  return {
    ...actual,
    useOrgComplaints: (...args: unknown[]) => mockUseOrgComplaints(...args),
    useOrgLocations: (...args: unknown[]) => mockUseOrgLocations(...args),
    useOrgTechnicians: (...args: unknown[]) => mockUseOrgTechnicians(...args),
    useComplaintDetail: (...args: unknown[]) => mockUseComplaintDetail(...args),
    assignComplaintTechnician: (...args: unknown[]) => mockAssignComplaintTechnician(...args),
    transitionComplaintStatus: (...args: unknown[]) => mockTransitionComplaintStatus(...args),
  };
});

const adminProfile: UserProfile = {
  id: 'admin-1',
  organization_id: 'org-1',
  name: 'Jordan Hayes',
  email: 'admin@fixflow.demo',
  role: 'Admin',
  department_title: 'Facilities Coordinator',
  skills: [],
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

const reporterProfile: UserProfile = {
  ...adminProfile,
  id: 'rep-1',
  name: 'Maya Lin',
  email: 'reporter@fixflow.demo',
  role: 'Reporter',
};

const technicians: UserProfile[] = [
  {
    id: 'tech-david',
    organization_id: 'org-1',
    name: 'David Miller',
    email: 'tech@fixflow.demo',
    role: 'Technician',
    department_title: 'Senior AV & HVAC Tech',
    skills: ['Projectors & Classroom IT', 'AC & Heating'],
    created_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 'tech-elena',
    organization_id: 'org-1',
    name: 'Elena Rostova',
    email: 'elena@fixflow.demo',
    role: 'Technician',
    department_title: 'Electrical & Building Systems',
    skills: ['Lights & Power'],
    created_at: '2026-12-01T00:00:00Z',
  },
];

const locations: LocationRecord[] = [
  {
    id: 'loc-1',
    organization_id: 'org-1',
    name: 'Lecture Hall 2B',
    building: 'Wing B',
    floor: '2',
    area: null,
    created_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 'loc-2',
    organization_id: 'org-1',
    name: 'Science Block • Room 204',
    building: 'Science',
    floor: '2',
    area: null,
    created_at: '2026-12-01T00:00:00Z',
  },
];

const queueComplaints: ComplaintWithRelations[] = [
  {
    id: 'c-1',
    ticket_code: '#FF-2028',
    organization_id: 'org-1',
    reporter_id: 'rep-1',
    asset_id: 'asset-1',
    location_id: 'loc-1',
    title: 'Projector no HDMI signal',
    description: 'No display on podium',
    category: 'Projectors & Classroom IT',
    priority: 'High',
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
    location: locations[0],
    asset: {
      id: 'asset-1',
      asset_code: '#PRJ-104',
      name: 'Epson Laser Projector',
      category: 'Projectors & Classroom IT',
      status: 'Active',
    },
    reporter: { id: 'rep-1', name: 'Maya Lin', email: 'reporter@fixflow.demo', department_title: 'Faculty' },
    assigned_technician: null,
  },
  {
    id: 'c-2',
    ticket_code: '#FF-2041',
    organization_id: 'org-1',
    reporter_id: 'rep-1',
    asset_id: null,
    location_id: 'loc-2',
    title: 'AC not cooling',
    description: 'Warm air only',
    category: 'AC, Heating & Ventilation',
    priority: 'Medium',
    status: 'In Progress',
    image_url: null,
    assigned_technician_id: 'tech-elena',
    due_at: '2099-12-31T00:00:00Z',
    is_safety_flagged: false,
    ai_suggested_category: null,
    ai_suggested_priority: null,
    ai_suggestion_reason: null,
    created_at: '2026-12-06T10:00:00Z',
    updated_at: '2026-12-08T09:00:00Z',
    resolved_at: null,
    closed_at: null,
    location: locations[1],
    asset: null,
    reporter: { id: 'rep-1', name: 'Maya Lin', email: 'reporter@fixflow.demo', department_title: 'Faculty' },
    assigned_technician: {
      id: 'tech-elena',
      name: 'Elena Rostova',
      email: 'elena@fixflow.demo',
      skills: ['Lights & Power'],
    },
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

describe('Milestone 2C Admin Portal', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({ profile: adminProfile });
    mockUseOrgComplaints.mockReturnValue({
      data: queueComplaints,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockUseOrgLocations.mockReturnValue({
      data: locations,
      isLoading: false,
      isError: false,
      error: null,
    });
    mockUseOrgTechnicians.mockReturnValue({
      data: technicians,
      isLoading: false,
      isError: false,
      error: null,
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

  it('renders AdminComplaintQueuePage with live data, safety/overdue highlights, search, and filters', () => {
    renderWithQuery(<AdminComplaintQueuePage />, ['/admin/complaints']);

    expect(screen.getByText('#FF-2028')).toBeInTheDocument();
    expect(screen.getByText('#FF-2041')).toBeInTheDocument();
    expect(screen.getByText(/Epson Laser Projector \(#PRJ-104\)/)).toBeInTheDocument();
    expect(screen.getByText('Safety Review')).toBeInTheDocument();

    // Filter by Assignment -> Unassigned Only
    fireEvent.change(screen.getByLabelText(/filter by assignment/i), {
      target: { value: 'UNASSIGNED' },
    });
    expect(screen.getByText('#FF-2028')).toBeInTheDocument();
    expect(screen.queryByText('#FF-2041')).not.toBeInTheDocument();

    // Reset and filter by Location
    fireEvent.click(screen.getByRole('button', { name: /reset filters/i }));
    fireEvent.change(screen.getByLabelText(/filter by location/i), {
      target: { value: 'loc-2' },
    });
    expect(screen.getByText('#FF-2041')).toBeInTheDocument();
    expect(screen.queryByText('#FF-2028')).not.toBeInTheDocument();

    // Search by ticket code
    fireEvent.click(screen.getByRole('button', { name: /reset filters/i }));
    fireEvent.change(screen.getByPlaceholderText(/search #ff id or title/i), {
      target: { value: '2028' },
    });
    expect(screen.getByText('#FF-2028')).toBeInTheDocument();
    expect(screen.queryByText('#FF-2041')).not.toBeInTheDocument();
  });

  it('handles loading, empty, and error states on AdminComplaintQueuePage', () => {
    mockUseOrgComplaints.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    const { unmount } = renderWithQuery(<AdminComplaintQueuePage />);
    expect(screen.getByRole('status', { name: /loading content/i })).toBeInTheDocument();
    unmount();

    mockUseOrgComplaints.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('RLS check failed'),
      refetch: vi.fn(),
    });
    const { unmount: unmountErr } = renderWithQuery(<AdminComplaintQueuePage />);
    expect(screen.getByText(/rls check failed/i)).toBeInTheDocument();
    unmountErr();

    mockUseOrgComplaints.mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderWithQuery(<AdminComplaintQueuePage />);
    expect(screen.getByText(/no complaints submitted in your organization yet/i)).toBeInTheDocument();
  });

  it('opens AssignTechnicianModal with smart recommendations and lets Admin manually assign', async () => {
    mockAssignComplaintTechnician.mockResolvedValue({
      ...(queueComplaints[0] as Complaint),
      status: 'Assigned',
      assigned_technician_id: 'tech-elena',
    });

    renderWithQuery(<AdminComplaintQueuePage />, ['/admin/complaints']);

    fireEvent.click(screen.getByRole('button', { name: /^Assign$/i }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Top Match')).toBeInTheDocument();
    expect(screen.getByText('Skill Match')).toBeInTheDocument();
    expect(screen.getByText(/Matches skill \(Projectors & Classroom IT\)/)).toBeInTheDocument();

    // Admin manually chooses Elena Rostova instead of top match David Miller and overrides priority
    fireEvent.click(screen.getByRole('radio', { name: /elena rostova/i }));
    fireEvent.change(screen.getByLabelText(/confirm or override priority/i), {
      target: { value: 'Critical' },
    });
    fireEvent.change(screen.getByPlaceholderText(/inspect projector hdmi board/i), {
      target: { value: 'Check immediately' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /confirm assignment/i }));
    });

    await waitFor(() => {
      expect(mockAssignComplaintTechnician).toHaveBeenCalledWith({
        complaintId: 'c-1',
        technicianId: 'tech-elena',
        priority: 'Critical',
        category: 'Projectors & Classroom IT',
        note: 'Check immediately',
      });
    });
  });

  it('shows Admin status transition controls on ComplaintDetailsPage and hides them for Reporter', async () => {
    const bundle: ComplaintDetailBundle = {
      complaint: queueComplaints[0],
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
    mockTransitionComplaintStatus.mockResolvedValue({
      ...(queueComplaints[0] as Complaint),
      status: 'Under Review',
    });

    const { unmount } = renderWithQuery(
      <Routes>
        <Route path="/complaints/:id" element={<ComplaintDetailsPage />} />
      </Routes>,
      ['/complaints/c-1']
    );

    expect(screen.getByText('Admin Controls')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/new complaint status/i), {
      target: { value: 'Under Review' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /apply status transition/i }));
    });

    await waitFor(() => {
      expect(mockTransitionComplaintStatus).toHaveBeenCalledWith({
        complaintId: 'c-1',
        newStatus: 'Under Review',
        note: undefined,
      });
    });
    unmount();

    // Reporter must NOT see Admin Controls
    mockUseAuth.mockReturnValue({ profile: reporterProfile });
    renderWithQuery(
      <Routes>
        <Route path="/complaints/:id" element={<ComplaintDetailsPage />} />
      </Routes>,
      ['/complaints/c-1']
    );
    expect(screen.queryByText('Admin Controls')).not.toBeInTheDocument();
  });
});
