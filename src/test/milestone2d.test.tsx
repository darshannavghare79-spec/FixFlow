import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ComplaintDetailsPage } from '@/features/complaints/ComplaintDetailsPage';
import type {
  ComplaintDetailBundle,
  ComplaintWithRelations,
} from '@/features/complaints/api';
import { TechnicianTasksPage } from '@/features/technician/TechnicianTasksPage';
import type { Complaint, UserProfile, WorkLog } from '@/types/database';

const mockUseAuth = vi.fn();
const mockUseOrgComplaints = vi.fn();
const mockUseComplaintDetail = vi.fn();
const mockUseOrgTechnicians = vi.fn();
const mockTransitionComplaintStatus = vi.fn();
const mockCreateWorkLogWithOptionalEvidence = vi.fn();
const mockVerifyComplaintRepair = vi.fn();
const mockFrom = vi.fn();

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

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
    useOrgComplaints: (...args: unknown[]) => mockUseOrgComplaints(...args),
    useComplaintDetail: (...args: unknown[]) => mockUseComplaintDetail(...args),
    useOrgTechnicians: (...args: unknown[]) => mockUseOrgTechnicians(...args),
    transitionComplaintStatus: (...args: unknown[]) => mockTransitionComplaintStatus(...args),
    createWorkLogWithOptionalEvidence: (...args: unknown[]) =>
      mockCreateWorkLogWithOptionalEvidence(...args),
    verifyComplaintRepair: (...args: unknown[]) => mockVerifyComplaintRepair(...args),
  };
});

const techProfile: UserProfile = {
  id: 'tech-david',
  organization_id: 'org-1',
  name: 'David Miller',
  email: 'tech@fixflow.demo',
  role: 'Technician',
  department_title: 'Senior AV & HVAC Tech',
  skills: ['Projectors & Classroom IT', 'AC & Heating'],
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

const adminProfile: UserProfile = {
  ...techProfile,
  id: 'admin-1',
  name: 'Jordan Hayes',
  email: 'admin@fixflow.demo',
  role: 'Admin',
  department_title: 'Facilities Coordinator',
  skills: [],
};

const sampleTasks: ComplaintWithRelations[] = [
  {
    id: 't-1',
    ticket_code: '#FF-2053',
    organization_id: 'org-1',
    reporter_id: 'rep-1',
    asset_id: null,
    location_id: 'loc-1',
    title: 'Lab projector no signal',
    description: 'Check HDMI port',
    category: 'Projectors & Classroom IT',
    priority: 'High',
    status: 'Assigned',
    image_url: null,
    assigned_technician_id: 'tech-david',
    due_at: '2020-01-01T00:00:00Z',
    is_safety_flagged: true,
    ai_suggested_category: null,
    ai_suggested_priority: null,
    ai_suggestion_reason: null,
    created_at: '2026-12-07T10:00:00Z',
    updated_at: '2026-12-08T10:00:00Z',
    resolved_at: null,
    closed_at: null,
    location: { id: 'loc-1', name: 'Lecture Hall 2B', building: 'Wing B', floor: '2', area: null },
    asset: null,
    reporter: { id: 'rep-1', name: 'Maya Lin', email: 'rep@fixflow.demo', department_title: 'Faculty' },
    assigned_technician: techProfile,
  },
  {
    id: 't-2',
    ticket_code: '#FF-2034',
    organization_id: 'org-1',
    reporter_id: 'rep-1',
    asset_id: null,
    location_id: 'loc-1',
    title: 'Resolved projector check',
    description: 'Done',
    category: 'Projectors & Classroom IT',
    priority: 'Medium',
    status: 'Resolved — Awaiting Verification',
    image_url: null,
    assigned_technician_id: 'tech-david',
    due_at: '2099-01-01T00:00:00Z',
    is_safety_flagged: false,
    ai_suggested_category: null,
    ai_suggested_priority: null,
    ai_suggestion_reason: null,
    created_at: '2026-12-05T10:00:00Z',
    updated_at: '2026-12-06T10:00:00Z',
    resolved_at: '2026-12-06T10:00:00Z',
    closed_at: null,
    location: { id: 'loc-1', name: 'Lecture Hall 2B', building: 'Wing B', floor: '2', area: null },
    asset: null,
    reporter: { id: 'rep-1', name: 'Maya Lin', email: 'rep@fixflow.demo', department_title: 'Faculty' },
    assigned_technician: techProfile,
  },
  {
    id: 't-other',
    ticket_code: '#FF-2039',
    organization_id: 'org-1',
    reporter_id: 'rep-1',
    asset_id: null,
    location_id: 'loc-2',
    title: 'Elena task should not show',
    description: 'Other tech',
    category: 'Lights & Electrical Outlets',
    priority: 'Low',
    status: 'Assigned',
    image_url: null,
    assigned_technician_id: 'tech-elena',
    due_at: null,
    is_safety_flagged: false,
    ai_suggested_category: null,
    ai_suggested_priority: null,
    ai_suggestion_reason: null,
    created_at: '2026-12-05T10:00:00Z',
    updated_at: '2026-12-05T10:00:00Z',
    resolved_at: null,
    closed_at: null,
    location: { id: 'loc-2', name: 'Library', building: 'Main', floor: '3', area: null },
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

describe('Milestone 2D Technician Portal & Admin Verification', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({ profile: techProfile });
    mockUseOrgComplaints.mockReturnValue({
      data: sampleTasks,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockUseOrgTechnicians.mockReturnValue({
      data: [techProfile],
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

  it('isolates TechnicianTasksPage to logged-in technician, supports filters, and transitions status', async () => {
    mockTransitionComplaintStatus.mockResolvedValue({
      ...(sampleTasks[0] as Complaint),
      status: 'In Progress',
    });

    renderWithQuery(<TechnicianTasksPage />, ['/technician/tasks']);

    // Other technician's task must not render
    expect(screen.queryByText('#FF-2039')).not.toBeInTheDocument();
    expect(screen.getByText('#FF-2053')).toBeInTheDocument();
    expect(screen.getByText('#FF-2034')).toBeInTheDocument();
    expect(screen.getByText('Safety Review')).toBeInTheDocument();

    // Filter by status tab
    fireEvent.click(screen.getByRole('tab', { name: /awaiting verification \(1\)/i }));
    expect(screen.getByText('#FF-2034')).toBeInTheDocument();
    expect(screen.queryByText('#FF-2053')).not.toBeInTheDocument();

    // Reset to All and click Start Work on #FF-2053
    fireEvent.click(screen.getByRole('tab', { name: /all \(2\)/i }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /start work/i }));
    });

    await waitFor(() => {
      expect(mockTransitionComplaintStatus).toHaveBeenCalledWith({
        complaintId: 't-1',
        newStatus: 'In Progress',
      });
    });
  });

  it('scopes fetchOrgComplaints to assigned_technician_id for Technician role', async () => {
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
    await fetchOrgComplaints(techProfile);

    expect(eqCalls).toContainEqual(['organization_id', techProfile.organization_id]);
    expect(eqCalls).toContainEqual(['assigned_technician_id', techProfile.id]);
  });

  it('submits WorkLogForm with duration, parts, and evidence photo for verification', async () => {
    mockCreateWorkLogWithOptionalEvidence.mockResolvedValue({
      id: 'wl-new',
      complaint_id: 't-1',
      technician_id: 'tech-david',
      diagnosis: 'Bad cable',
      work_performed: 'Replaced HDMI cable',
      parts_used: 'HDMI 2.0 cable',
      downtime_minutes: 45,
      repair_cost: 30,
      is_cost_estimated: false,
      evidence_url: 'org-1/ev.png',
      created_at: '2026-12-08T12:00:00Z',
    } as WorkLog);

    renderWithQuery(<TechnicianTasksPage />, ['/technician/tasks']);

    fireEvent.click(screen.getByRole('button', { name: /log work/i }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.change(screen.getByPlaceholderText(/what caused the fault/i), {
      target: { value: 'Faulty HDMI coupler' },
    });
    fireEvent.change(screen.getByPlaceholderText(/describe repair steps/i), {
      target: { value: 'Replaced coupler and verified signal' },
    });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\., 45/i), {
      target: { value: '45' },
    });
    fireEvent.change(screen.getByPlaceholderText(/hdmi 2\.0 5m cable/i), {
      target: { value: 'HDMI coupler' },
    });

    const fileInput = dialog.querySelector('input[type="file"]') as HTMLInputElement;
    const png = new File(['png'], 'repair.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [png] } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /submit for verification/i }));
    });

    await waitFor(() => {
      expect(mockCreateWorkLogWithOptionalEvidence).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationId: 'org-1',
          complaintId: 't-1',
          technicianId: 'tech-david',
          diagnosis: 'Faulty HDMI coupler',
          workPerformed: 'Replaced coupler and verified signal',
          partsUsed: 'HDMI coupler',
          downtimeMinutes: 45,
          evidenceFile: png,
          markResolved: true,
        })
      );
    });
  });

  it('prevents Technician from verifying own repair, while enabling Admin Confirm and Reopen', async () => {
    const resolvedBundle: ComplaintDetailBundle = {
      complaint: sampleTasks[1],
      statusHistory: [],
      workLogs: [],
      verifications: [],
    };
    mockUseComplaintDetail.mockReturnValue({
      data: resolvedBundle,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockVerifyComplaintRepair.mockResolvedValue({
      ...(sampleTasks[1] as Complaint),
      status: 'Closed',
    });

    // 1. Technician view must NOT show Confirm Repair / Reopen Issue
    const { unmount } = renderWithQuery(
      <Routes>
        <Route path="/complaints/:id" element={<ComplaintDetailsPage />} />
      </Routes>,
      ['/complaints/t-2']
    );
    expect(screen.getByText('Technician Controls')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /confirm repair/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /reopen issue/i })).not.toBeInTheDocument();
    unmount();

    // 2. Admin view shows VerificationPanel and enforces reopen reason before verifyComplaintRepair
    mockUseAuth.mockReturnValue({ profile: adminProfile });
    renderWithQuery(
      <Routes>
        <Route path="/complaints/:id" element={<ComplaintDetailsPage />} />
      </Routes>,
      ['/complaints/t-2']
    );

    expect(screen.getByRole('button', { name: /confirm repair/i })).toBeInTheDocument();

    // Reopen without reason -> validation error
    fireEvent.click(screen.getByRole('button', { name: /reopen issue/i }));
    expect(await screen.findByText(/please provide a brief reason/i)).toBeInTheDocument();
    expect(mockVerifyComplaintRepair).not.toHaveBeenCalled();

    // Reopen with reason -> calls verifyComplaintRepair
    fireEvent.change(screen.getByPlaceholderText(/verification notes or reason/i), {
      target: { value: 'Port 2 still intermittent' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /reopen issue/i }));
    });
    await waitFor(() => {
      expect(mockVerifyComplaintRepair).toHaveBeenCalledWith({
        complaintId: 't-2',
        result: 'Reopened',
        rating: null,
        reason: 'Port 2 still intermittent',
      });
    });

    // Confirm Repair -> calls verifyComplaintRepair with rating
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /confirm repair/i }));
    });
    await waitFor(() => {
      expect(mockVerifyComplaintRepair).toHaveBeenCalledWith({
        complaintId: 't-2',
        result: 'Verified',
        rating: 5,
        reason: 'Port 2 still intermittent',
      });
    });
  });
});
