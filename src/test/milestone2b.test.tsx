import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ComplaintDetailsPage } from '@/features/complaints/ComplaintDetailsPage';
import { MyComplaintsPage } from '@/features/complaints/MyComplaintsPage';
import { ReportProblemPage } from '@/features/complaints/ReportProblemPage';
import type {
  ComplaintDetailBundle,
  ComplaintWithRelations,
} from '@/features/complaints/api';
import type { Asset, Complaint, LocationRecord, UserProfile } from '@/types/database';

const mockUseAuth = vi.fn();
const mockUseOrgLocations = vi.fn();
const mockUseOrgAssets = vi.fn();
const mockUseOrgComplaints = vi.fn();
const mockUseComplaintDetail = vi.fn();
const mockCreateComplaintWithOptionalImage = vi.fn();
const mockCreateSignedStorageUrl = vi.fn();
const mockFrom = vi.fn();

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/lib/storage', async () => {
  const actual = await vi.importActual<typeof import('@/lib/storage')>('@/lib/storage');
  return {
    ...actual,
    createSignedStorageUrl: (...args: unknown[]) => mockCreateSignedStorageUrl(...args),
  };
});

vi.mock('@/lib/supabase', async () => {
  const actual = await vi.importActual<typeof import('@/lib/supabase')>('@/lib/supabase');
  return {
    ...actual,
    isSupabaseConfigured: true,
    supabase: { from: (...args: unknown[]) => mockFrom(...args) },
    getSupabaseClient: () => ({ from: (...args: unknown[]) => mockFrom(...args) }),
  };
});

vi.mock('@/features/complaints/api', async () => {
  const actual = await vi.importActual<typeof import('@/features/complaints/api')>(
    '@/features/complaints/api'
  );
  return {
    ...actual,
    useOrgLocations: (...args: unknown[]) => mockUseOrgLocations(...args),
    useOrgAssets: (...args: unknown[]) => mockUseOrgAssets(...args),
    useOrgComplaints: (...args: unknown[]) => mockUseOrgComplaints(...args),
    useComplaintDetail: (...args: unknown[]) => mockUseComplaintDetail(...args),
    createComplaintWithOptionalImage: (...args: unknown[]) =>
      mockCreateComplaintWithOptionalImage(...args),
  };
});

const reporterProfile: UserProfile = {
  id: '22222222-2222-4222-8222-222222222201',
  organization_id: '11111111-1111-4111-8111-111111111111',
  name: 'Maya Lin',
  email: 'reporter@fixflow.demo',
  role: 'Reporter',
  department_title: 'Faculty',
  skills: [],
  created_at: '2026-12-01T00:00:00Z',
  organization: {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Northbridge University',
    organization_type: 'Campus',
    recurring_window_days: 30,
    is_demo: true,
    created_at: '2026-12-01T00:00:00Z',
  },
};

const sampleLocations: LocationRecord[] = [
  {
    id: '33333333-3333-4333-8333-333333333301',
    organization_id: reporterProfile.organization_id,
    name: 'Lecture Hall 2B',
    building: 'Academic Wing B',
    floor: 'Floor 2',
    area: 'Ceiling Mount',
    created_at: '2026-12-01T00:00:00Z',
  },
  {
    id: '33333333-3333-4333-8333-333333333302',
    organization_id: reporterProfile.organization_id,
    name: 'Science Block • Room 204',
    building: 'Science Block',
    floor: 'Floor 2',
    area: 'Room 204',
    created_at: '2026-12-01T00:00:00Z',
  },
];

const sampleAssets: Asset[] = [
  {
    id: '44444444-4444-4444-8444-444444444401',
    organization_id: reporterProfile.organization_id,
    asset_code: '#PRJ-104',
    name: 'Epson Laser Projector EB-L530U',
    category: 'Projectors & Classroom IT',
    location_id: sampleLocations[0].id,
    make_model: 'Epson EB-L530U',
    installation_date: '2024-08-15',
    status: 'Active',
    maintenance_interval_days: 90,
    next_inspection_date: '2027-02-15',
    created_at: '2026-12-01T00:00:00Z',
  },
];

const sampleComplaints: ComplaintWithRelations[] = [
  {
    id: 'c-1',
    ticket_code: '#FF-2041',
    organization_id: reporterProfile.organization_id,
    reporter_id: reporterProfile.id,
    asset_id: null,
    location_id: sampleLocations[1].id,
    title: 'AC not cooling',
    description: 'Warm air only',
    category: 'AC, Heating & Ventilation',
    priority: 'High',
    status: 'In Progress',
    image_url: null,
    assigned_technician_id: 'tech-1',
    due_at: '2099-12-09T00:00:00Z',
    is_safety_flagged: false,
    ai_suggested_category: null,
    ai_suggested_priority: null,
    ai_suggestion_reason: null,
    created_at: '2026-12-07T10:00:00Z',
    updated_at: '2026-12-08T10:00:00Z',
    resolved_at: null,
    closed_at: null,
    location: sampleLocations[1],
    asset: null,
    reporter: reporterProfile,
    assigned_technician: {
      id: 'tech-1',
      name: 'David Miller',
      email: 'tech@fixflow.demo',
      skills: [],
    },
  },
  {
    id: 'c-2',
    ticket_code: '#FF-2034',
    organization_id: reporterProfile.organization_id,
    reporter_id: reporterProfile.id,
    asset_id: sampleAssets[0].id,
    location_id: sampleLocations[0].id,
    title: 'Projector no HDMI signal',
    description: 'No signal on podium input',
    category: 'Projectors & Classroom IT',
    priority: 'Critical',
    status: 'Resolved — Awaiting Verification',
    image_url: '11111111-1111-4111-8111-111111111111/photo.png',
    assigned_technician_id: 'tech-1',
    due_at: '2020-01-01T00:00:00Z',
    is_safety_flagged: true,
    ai_suggested_category: null,
    ai_suggested_priority: null,
    ai_suggestion_reason: null,
    created_at: '2026-12-04T10:00:00Z',
    updated_at: '2026-12-06T16:15:00Z',
    resolved_at: '2026-12-06T16:15:00Z',
    closed_at: null,
    location: sampleLocations[0],
    asset: sampleAssets[0],
    reporter: reporterProfile,
    assigned_technician: {
      id: 'tech-1',
      name: 'David Miller',
      email: 'tech@fixflow.demo',
      skills: [],
    },
  },
  {
    id: 'c-other',
    ticket_code: '#FF-9999',
    organization_id: reporterProfile.organization_id,
    reporter_id: 'another-user-id',
    asset_id: null,
    location_id: sampleLocations[0].id,
    title: 'Other reporter issue',
    description: 'Should never be shown to Maya',
    category: 'Doors, Desks & Furniture',
    priority: 'Low',
    status: 'Submitted',
    image_url: null,
    assigned_technician_id: null,
    due_at: null,
    is_safety_flagged: false,
    ai_suggested_category: null,
    ai_suggested_priority: null,
    ai_suggestion_reason: null,
    created_at: '2026-12-05T10:00:00Z',
    updated_at: '2026-12-05T10:00:00Z',
    resolved_at: null,
    closed_at: null,
    location: sampleLocations[0],
    asset: null,
    reporter: null,
    assigned_technician: null,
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

describe('Milestone 2B Reporter Portal', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({ profile: reporterProfile });
    mockUseOrgLocations.mockReturnValue({
      data: sampleLocations,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockUseOrgAssets.mockReturnValue({
      data: sampleAssets,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockUseOrgComplaints.mockReturnValue({
      data: sampleComplaints,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockCreateSignedStorageUrl.mockResolvedValue('https://signed.example/image.png');
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('validates ReportProblemPage, updates priority/safety preview, attaches image, prevents duplicate submits, and shows confirmation', async () => {
    let resolveSubmission!: (val: Complaint) => void;
    mockCreateComplaintWithOptionalImage.mockImplementation(
      () =>
        new Promise<Complaint>((resolve) => {
          resolveSubmission = resolve;
        })
    );

    const { container } = renderWithQuery(<ReportProblemPage />, ['/report']);

    const submitBtn = screen.getByRole('button', { name: /submit problem report/i });
    await act(async () => {
      fireEvent.click(submitBtn);
    });
    expect(await screen.findByText(/at least 4 characters/i)).toBeInTheDocument();
    expect(mockCreateComplaintWithOptionalImage).not.toHaveBeenCalled();

    const titleInput = screen.getByPlaceholderText(/projector screen flickering/i);
    fireEvent.change(titleInput, { target: { value: 'Sparks from wall outlet' } });
    expect(screen.getByText('Critical')).toBeInTheDocument();
    expect(screen.getByText('Safety Review')).toBeInTheDocument();

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const pngFile = new File(['img'], 'outlet.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });
    expect(screen.getByText('outlet.png')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(submitBtn);
    });
    // Second click while pending must not trigger a duplicate submission
    await act(async () => {
      fireEvent.click(submitBtn);
    });

    await waitFor(() => {
      expect(mockCreateComplaintWithOptionalImage).toHaveBeenCalledTimes(1);
    });

    expect(mockCreateComplaintWithOptionalImage).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: reporterProfile.organization_id,
        reporterId: reporterProfile.id,
        title: 'Sparks from wall outlet',
        locationId: sampleLocations[0].id,
        imageFile: pngFile,
      })
    );

    await act(async () => {
      resolveSubmission({
        ...(sampleComplaints[0] as Complaint),
        id: 'created-99',
        ticket_code: '#FF-2050',
        priority: 'Critical',
        is_safety_flagged: true,
      });
    });

    expect(await screen.findByText('Ticket #FF-2050')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /your problem report has been submitted/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /track complaint/i })).toHaveAttribute(
      'href',
      '/complaints/created-99'
    );
  });

  it('displays error banner when complaint submission or upload fails', async () => {
    mockCreateComplaintWithOptionalImage.mockRejectedValue(
      new Error('Storage upload failed for complaint image')
    );

    renderWithQuery(<ReportProblemPage />, ['/report']);

    fireEvent.change(screen.getByPlaceholderText(/projector screen flickering/i), {
      target: { value: 'Water leak near sink' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /submit problem report/i }));
    });

    expect(await screen.findByText(/storage upload failed for complaint image/i)).toBeInTheDocument();
  });

  it('lists only the logged-in reporter complaints and supports search, status, and priority filters', () => {
    renderWithQuery(<MyComplaintsPage />, ['/my-complaints']);

    // Other reporter's complaint must be excluded
    expect(screen.queryByText('#FF-9999')).not.toBeInTheDocument();
    expect(screen.getByText('#FF-2041')).toBeInTheDocument();
    expect(screen.getByText('#FF-2034')).toBeInTheDocument();

    // Filter by status tab
    fireEvent.click(screen.getByRole('tab', { name: /in progress \(1\)/i }));
    expect(screen.getByText('#FF-2041')).toBeInTheDocument();
    expect(screen.queryByText('#FF-2034')).not.toBeInTheDocument();

    // Reset to All and filter by Priority
    fireEvent.click(screen.getByRole('tab', { name: /all \(2\)/i }));
    fireEvent.change(screen.getByLabelText(/filter by priority/i), {
      target: { value: 'Critical' },
    });
    expect(screen.getByText('#FF-2034')).toBeInTheDocument();
    expect(screen.queryByText('#FF-2041')).not.toBeInTheDocument();

    // Filter by search text with no match -> EmptyState
    fireEvent.change(screen.getByPlaceholderText(/filter by id, room, or issue/i), {
      target: { value: 'nonexistent-room-xyz' },
    });
    expect(screen.getByText(/no complaints match your filters/i)).toBeInTheDocument();
  });

  it('scopes fetchOrgComplaints query strictly to reporter_id and organization_id for Reporter role', async () => {
    const eqCalls: Array<[string, string]> = [];
    const chain = {
      select: () => chain,
      eq: (col: string, val: string) => {
        eqCalls.push([col, val]);
        return chain;
      },
      order: () => chain,
      then: (resolve: (value: { data: unknown[]; error: null }) => void) =>
        resolve({ data: [], error: null }),
    };
    mockFrom.mockReturnValue(chain);

    const { fetchOrgComplaints } = await vi.importActual<
      typeof import('@/features/complaints/api')
    >('@/features/complaints/api');
    await fetchOrgComplaints(reporterProfile);

    expect(eqCalls).toContainEqual(['organization_id', reporterProfile.organization_id]);
    expect(eqCalls).toContainEqual(['reporter_id', reporterProfile.id]);
  });

  it('renders ComplaintDetailsPage with status history, uploaded photo, and repair evidence', async () => {
    const detailBundle: ComplaintDetailBundle = {
      complaint: sampleComplaints[1],
      statusHistory: [
        {
          id: 'sh-2',
          complaint_id: 'c-2',
          changed_by: 'tech-1',
          old_status: 'In Progress',
          new_status: 'Resolved — Awaiting Verification',
          note: 'Replaced lamp module and tested HDMI',
          created_at: '2026-12-06T16:15:00Z',
          actor: { id: 'tech-1', name: 'David Miller', role: 'Technician' },
        },
        {
          id: 'sh-1',
          complaint_id: 'c-2',
          changed_by: reporterProfile.id,
          old_status: null,
          new_status: 'Submitted',
          note: 'Fault report submitted',
          created_at: '2026-12-04T10:00:00Z',
          actor: { id: reporterProfile.id, name: 'Maya Lin', role: 'Reporter' },
        },
      ],
      workLogs: [
        {
          id: 'wl-1',
          complaint_id: 'c-2',
          technician_id: 'tech-1',
          diagnosis: 'Worn HDMI cable at podium',
          work_performed: 'Replaced cable and verified 1080p projection',
          parts_used: 'HDMI 2.0 5m cable',
          downtime_minutes: 95,
          repair_cost: 185,
          is_cost_estimated: false,
          evidence_url: '11111111-1111-4111-8111-111111111111/evidence.png',
          created_at: '2026-12-06T16:14:00Z',
          technician: {
            id: 'tech-1',
            name: 'David Miller',
            department_title: 'Senior AV & HVAC Tech',
          },
        },
      ],
      verifications: [],
    };

    mockUseComplaintDetail.mockReturnValue({
      data: detailBundle,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });

    renderWithQuery(
      <Routes>
        <Route path="/complaints/:id" element={<ComplaintDetailsPage />} />
      </Routes>,
      ['/complaints/c-2']
    );

    expect(screen.getByText('#FF-2034')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Projector no HDMI signal' })).toBeInTheDocument();
    expect(screen.getByText(/replaced lamp module and tested hdmi/i)).toBeInTheDocument();
    expect(screen.getByText(/worn hdmi cable at podium/i)).toBeInTheDocument();
    expect(screen.getByText(/hdmi 2.0 5m cable/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(mockCreateSignedStorageUrl).toHaveBeenCalledWith(
        'complaint-images',
        '11111111-1111-4111-8111-111111111111/photo.png'
      );
      expect(mockCreateSignedStorageUrl).toHaveBeenCalledWith(
        'repair-evidence',
        '11111111-1111-4111-8111-111111111111/evidence.png'
      );
    });
  });
});
