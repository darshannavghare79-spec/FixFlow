import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { AssetWithLocation } from '@/features/assets/api';
import { ProtectedRoute } from '@/app/ProtectedRoute';
import { ComplaintDetailsPage } from '@/features/complaints/ComplaintDetailsPage';
import type {
  ComplaintHistoryBundle,
  ComplaintDetailBundle,
  ComplaintWithRelations,
  StatusHistoryWithActor,
  VerificationWithActor,
  WorkLogWithTechnician,
} from '@/features/complaints/api';
import { fetchOrgAssetComplaints } from '@/features/complaints/api';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { RecurringFaultsPage } from '@/features/recurrence/RecurringFaultsPage';
import type { LocationRecord, Organization, UserProfile } from '@/types/database';
import {
  detectRecurringFaults,
  getRecurringNotificationDedupeKey,
} from '@/utils/recurrence';

const { mockSupabaseClient } = vi.hoisted(() => ({
  mockSupabaseClient: { from: vi.fn() },
}));
const mockUseAuth = vi.fn();
const mockRefreshProfile = vi.fn();
const mockUseOrgAssetComplaints = vi.fn();
const mockUseOrgComplaints = vi.fn();
const mockUseOrgTechnicians = vi.fn();
const mockUseOrgAssets = vi.fn();
const mockUseOrgAssetsWithRelations = vi.fn();
const mockUseOrgLocations = vi.fn();
const mockUseComplaintDetail = vi.fn();
const mockUseComplaintHistory = vi.fn();
const mockUpdateOrgRecurringSettings = vi.fn();
const mockUseUserNotifications = vi.fn();

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/lib/supabase', () => ({
  getSupabaseClient: () => mockSupabaseClient,
  isSupabaseConfigured: false,
  supabase: null,
}));

vi.mock('@/features/complaints/api', async () => {
  const actual = await vi.importActual<typeof import('@/features/complaints/api')>(
    '@/features/complaints/api'
  );
  return {
    ...actual,
    useOrgAssetComplaints: (...args: unknown[]) => mockUseOrgAssetComplaints(...args),
    useOrgComplaints: (...args: unknown[]) => mockUseOrgComplaints(...args),
    useOrgTechnicians: (...args: unknown[]) => mockUseOrgTechnicians(...args),
    useOrgAssets: (...args: unknown[]) => mockUseOrgAssets(...args),
    useOrgLocations: (...args: unknown[]) => mockUseOrgLocations(...args),
    useComplaintDetail: (...args: unknown[]) => mockUseComplaintDetail(...args),
    useComplaintHistory: (...args: unknown[]) => mockUseComplaintHistory(...args),
    updateOrgRecurringSettings: (...args: unknown[]) => mockUpdateOrgRecurringSettings(...args),
  };
});

vi.mock('@/features/assets/api', async () => {
  const actual = await vi.importActual<typeof import('@/features/assets/api')>(
    '@/features/assets/api'
  );
  return {
    ...actual,
    useOrgAssetsWithRelations: (...args: unknown[]) => mockUseOrgAssetsWithRelations(...args),
  };
});

vi.mock('@/features/notifications/api', async () => {
  const actual = await vi.importActual<typeof import('@/features/notifications/api')>(
    '@/features/notifications/api'
  );
  return {
    ...actual,
    useUserNotifications: (...args: unknown[]) => mockUseUserNotifications(...args),
  };
});

const ORG_ID = '11111111-1111-4111-8111-111111111111';

const sampleOrg: Organization = {
  id: ORG_ID,
  name: 'Northbridge University',
  organization_type: 'Campus',
  recurring_window_days: 30,
  recurring_min_occurrences: 3,
  is_demo: true,
  created_at: '2026-11-01T00:00:00Z',
};

function makeProfile(role: UserProfile['role']): UserProfile {
  return {
    id: `user-${role.toLowerCase()}`,
    organization_id: ORG_ID,
    name:
      role === 'Admin'
        ? 'Jordan Hayes'
        : role === 'Management'
          ? 'Elena Vance'
          : role === 'Technician'
            ? 'Sam Rivera'
            : 'Maya Lin',
    email: `${role.toLowerCase()}@fixflow.demo`,
    role,
    department_title: 'Facilities',
    skills: [],
    created_at: '2026-11-01T00:00:00Z',
    organization: sampleOrg,
  };
}

const locHall: LocationRecord = {
  id: 'loc-hall',
  organization_id: ORG_ID,
  name: 'Lecture Hall 2B',
  building: 'Academic Wing B',
  floor: '2',
  area: null,
  created_at: '2026-11-01T00:00:00Z',
};

const locLab: LocationRecord = {
  id: 'loc-lab',
  organization_id: ORG_ID,
  name: 'Chemistry Lab 104',
  building: 'Science Block',
  floor: '1',
  area: null,
  created_at: '2026-11-01T00:00:00Z',
};

const projectorAsset: AssetWithLocation = {
  id: 'asset-proj',
  organization_id: ORG_ID,
  asset_code: '#PROJ-204',
  name: 'Laser Ceiling Projector',
  category: 'Projectors & Classroom IT',
  location_id: locHall.id,
  make_model: 'Epson EB-L630U',
  installation_date: '2025-01-10',
  status: 'Active',
  maintenance_interval_days: null,
  next_inspection_date: null,
  created_at: '2026-11-01T00:00:00Z',
  location: locHall,
};

const hvacAsset: AssetWithLocation = {
  id: 'asset-hvac',
  organization_id: ORG_ID,
  asset_code: '#HVAC-101',
  name: 'Lab Fume Hood Exhaust',
  category: 'AC, Heating & Ventilation',
  location_id: locLab.id,
  make_model: 'Carrier ProFlow',
  installation_date: '2024-06-15',
  status: 'Under Maintenance',
  maintenance_interval_days: 90,
  next_inspection_date: '2026-12-20',
  created_at: '2026-11-01T00:00:00Z',
  location: locLab,
};

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

function makeComplaint(overrides: Partial<ComplaintWithRelations>): ComplaintWithRelations {
  return {
    id: overrides.id ?? 'cmp-default',
    ticket_code: overrides.ticket_code ?? 'FF-2026-100',
    organization_id: ORG_ID,
    reporter_id: 'user-reporter',
    asset_id: projectorAsset.id,
    location_id: locHall.id,
    title: 'Projector lamp shuts off mid-lecture',
    description: 'Turns off after 15 minutes with thermal blinking LED.',
    category: 'Projectors & Classroom IT',
    priority: 'Medium',
    status: 'Submitted',
    image_url: null,
    assigned_technician_id: null,
    due_at: null,
    is_safety_flagged: false,
    ai_suggested_category: null,
    ai_suggested_priority: null,
    ai_suggestion_reason: null,
    created_at: daysAgoIso(2),
    updated_at: daysAgoIso(1),
    resolved_at: null,
    closed_at: null,
    location: locHall,
    asset: projectorAsset,
    reporter: {
      id: 'user-reporter',
      name: 'Maya Lin',
      email: 'reporter@fixflow.demo',
      department_title: 'Academic',
    },
    assigned_technician: null,
    ...overrides,
  };
}

function renderWithRouter(ui: React.ReactElement, initialPath = '/recurring-faults') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Milestone 3C Recurring Fault Detection', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;
  let consoleWarnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    mockRefreshProfile.mockResolvedValue(undefined);
    mockUseOrgComplaints.mockReturnValue({ data: [], isLoading: false, error: null });
    mockUseOrgTechnicians.mockReturnValue({ data: [], isLoading: false, error: null });
    mockUseOrgAssets.mockReturnValue({ data: [], isLoading: false, error: null });
    mockUseUserNotifications.mockReturnValue({ data: [], isLoading: false, error: null });
    mockUseComplaintHistory.mockReturnValue({
      data: { workLogs: [], statusHistory: [], verifications: [] } satisfies ComplaintHistoryBundle,
      isLoading: false,
      error: null,
    });
    mockUseOrgLocations.mockReturnValue({
      data: [locHall, locLab],
      isLoading: false,
      error: null,
    });
    mockUseOrgAssetsWithRelations.mockReturnValue({
      data: [projectorAsset, hvacAsset],
      isLoading: false,
      error: null,
    });
  });

  afterEach(() => {
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    expect(consoleWarnSpy).not.toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
    consoleWarnSpy.mockRestore();
  });

  it('clusters same asset + category within window, deduplicates duplicate IDs, separates different categories, and computes severity', () => {
    const now = new Date('2026-12-08T12:00:00Z').getTime();
    const isoDaysBefore = (days: number) => new Date(now - days * 86_400_000).toISOString();

    const safetyProjector1 = makeComplaint({
      id: 'c-1',
      ticket_code: 'FF-2026-001',
      asset_id: projectorAsset.id,
      category: 'Projectors & Classroom IT',
      priority: 'Critical',
      is_safety_flagged: true,
      created_at: isoDaysBefore(3),
    });
    const safetyProjector2 = makeComplaint({
      id: 'c-2',
      ticket_code: 'FF-2026-002',
      asset_id: projectorAsset.id,
      category: 'projectors & classroom it', // case-insensitive match
      priority: 'Medium',
      status: 'Closed',
      created_at: isoDaysBefore(10),
    });
    // Different category on same projector should NOT merge into the IT cluster
    const projectorElectricalOnlyOnce = makeComplaint({
      id: 'c-3',
      ticket_code: 'FF-2026-003',
      asset_id: projectorAsset.id,
      category: 'Lights & Electrical Outlets',
      priority: 'Low',
      created_at: isoDaysBefore(4),
    });
    // Outside 30d window
    const oldProjectorReport = makeComplaint({
      id: 'c-old',
      ticket_code: 'FF-2026-000',
      asset_id: projectorAsset.id,
      category: 'Projectors & Classroom IT',
      created_at: isoDaysBefore(45),
    });
    // Moderate cluster (2 Low/Medium non-safety reports, only 1 open)
    const modHvac1 = makeComplaint({
      id: 'c-h1',
      ticket_code: 'FF-2026-010',
      asset_id: hvacAsset.id,
      location_id: locLab.id,
      asset: hvacAsset,
      location: locLab,
      category: 'AC, Heating & Ventilation',
      priority: 'Medium',
      status: 'Closed',
      created_at: isoDaysBefore(12),
    });
    const modHvac2 = makeComplaint({
      id: 'c-h2',
      ticket_code: 'FF-2026-011',
      asset_id: hvacAsset.id,
      location_id: locLab.id,
      asset: hvacAsset,
      location: locLab,
      category: 'AC, Heating & Ventilation',
      priority: 'Low',
      status: 'Submitted',
      created_at: isoDaysBefore(2),
    });
    // Unlinked complaint should be ignored; duplicate ID on projectorElectricalOnlyOnce should NOT form a cluster
    const unlinked = makeComplaint({
      id: 'c-no-asset',
      asset_id: null,
      asset: null,
      created_at: isoDaysBefore(1),
    });

    const clusters30 = detectRecurringFaults({
      complaints: [
        safetyProjector1,
        safetyProjector1, // duplicate row
        safetyProjector2,
        projectorElectricalOnlyOnce,
        projectorElectricalOnlyOnce, // duplicate ID must deduplicate!
        oldProjectorReport,
        modHvac1,
        modHvac2,
        unlinked,
      ],
      assets: [projectorAsset, hvacAsset],
      windowDays: 30,
      minOccurrences: 2,
      nowMs: now,
    });

    expect(clusters30).toHaveLength(2);
    expect(clusters30[0].assetId).toBe(projectorAsset.id);
    expect(clusters30[0].occurrenceCount).toBe(2); // old report excluded, duplicate deduplicated
    expect(clusters30[0].severity).toBe('Critical');
    expect(clusters30[0].flagExplanation).toContain('not a confirmed root cause');
    expect(clusters30[0].preventiveRecommendation.length).toBeGreaterThan(20);

    expect(clusters30[1].assetId).toBe(hvacAsset.id);
    expect(clusters30[1].severity).toBe('Medium');

    // Expanding window to 60 days captures oldProjectorReport too -> 3 occurrences
    const clusters60 = detectRecurringFaults({
      complaints: [safetyProjector1, safetyProjector2, oldProjectorReport],
      assets: [projectorAsset],
      windowDays: 60,
      nowMs: now,
    });
    expect(clusters60[0].occurrenceCount).toBe(3);
  });

  it('uses a default threshold of three and filters reports outside the rolling window', () => {
    const now = new Date('2026-12-08T12:00:00Z').getTime();
    const reports = [
      makeComplaint({ id: 'threshold-1', created_at: new Date(now - 2 * 86_400_000).toISOString() }),
      makeComplaint({ id: 'threshold-2', created_at: new Date(now - 10 * 86_400_000).toISOString() }),
      makeComplaint({ id: 'threshold-3', created_at: new Date(now - 35 * 86_400_000).toISOString() }),
    ];

    expect(
      detectRecurringFaults({ complaints: reports.slice(0, 2), windowDays: 30, nowMs: now })
    ).toHaveLength(0);
    expect(
      detectRecurringFaults({ complaints: reports, windowDays: 30, nowMs: now })
    ).toHaveLength(0);
    expect(
      detectRecurringFaults({ complaints: reports, windowDays: 60, nowMs: now })[0]
        .occurrenceCount
    ).toBe(3);
  });

  it('deduplicates duplicate complaint IDs and never merges unrelated categories', () => {
    const now = Date.now();
    const sameFault = [
      makeComplaint({ id: 'dup-1', category: 'Projectors  & Classroom IT' }),
      makeComplaint({ id: 'dup-2', category: 'projectors & classroom it' }),
      makeComplaint({ id: 'dup-3', category: 'Projectors & Classroom IT' }),
    ];
    const unrelated = [
      makeComplaint({ id: 'other-1', category: 'Lights & Electrical Outlets' }),
      makeComplaint({ id: 'other-2', category: 'Water, Sinks & Leaks' }),
    ];
    const clusters = detectRecurringFaults({
      complaints: [...sameFault, sameFault[0], ...unrelated],
      windowDays: 30,
      nowMs: now,
    });

    expect(clusters).toHaveLength(1);
    expect(clusters[0].occurrenceCount).toBe(3);
  });

  it('classifies low-frequency faults as Low and raises severity for priority, verified recurrence, and safety', () => {
    const now = Date.now();
    const lowReports = [
      makeComplaint({ id: 'low-1', priority: 'Low', status: 'Submitted' }),
      makeComplaint({ id: 'low-2', priority: 'Low', status: 'In Progress' }),
    ];
    const low = detectRecurringFaults({
      complaints: lowReports,
      minOccurrences: 2,
      windowDays: 30,
      nowMs: now,
    });
    expect(low[0].severity).toBe('Low');

    const high = detectRecurringFaults({
      complaints: [
        ...lowReports,
        makeComplaint({ id: 'high-3', priority: 'High', status: 'In Progress' }),
        makeComplaint({ id: 'high-4', priority: 'Low', status: 'Closed' }),
      ],
      minOccurrences: 2,
      windowDays: 30,
      nowMs: now,
    });
    expect(high[0].severity).toBe('High');

    const safety = detectRecurringFaults({
      complaints: [
        ...lowReports,
        makeComplaint({ id: 'safety-3', is_safety_flagged: true, priority: 'Low' }),
      ],
      minOccurrences: 2,
      windowDays: 30,
      nowMs: now,
    });
    expect(safety[0].severity).toBe('Critical');
    expect(safety[0].flagExplanation).toContain('safety-flagged report');
  });

  it('uses repair logs and verifications as explicit recommendation evidence', () => {
    const complaints = [
      makeComplaint({ id: 'repair-1', status: 'Closed', created_at: daysAgoIso(15) }),
      makeComplaint({ id: 'repair-2', status: 'Closed', created_at: daysAgoIso(8) }),
      makeComplaint({ id: 'repair-3', status: 'In Progress', created_at: daysAgoIso(2) }),
    ];
    const workLog = (complaintId: string): WorkLogWithTechnician => ({
      id: `log-${complaintId}`,
      complaint_id: complaintId,
      technician_id: 'tech-1',
      diagnosis: 'Cooling fan stalls under load',
      work_performed: 'Replaced cooling fan',
      parts_used: 'Cooling fan assembly',
      downtime_minutes: 45,
      repair_cost: 120,
      is_cost_estimated: false,
      evidence_url: null,
      created_at: daysAgoIso(1),
      technician: { id: 'tech-1', name: 'Sam Rivera', department_title: 'Facilities' },
    });
    const verification: VerificationWithActor = {
      id: 'verification-1',
      complaint_id: 'repair-1',
      verified_by: 'admin-1',
      result: 'Verified',
      rating: 5,
      reason: null,
      created_at: daysAgoIso(14),
      verifier: { id: 'admin-1', name: 'Jordan Hayes', role: 'Admin' },
    };
    const reopenedHistory: StatusHistoryWithActor = {
      id: 'status-repair-2',
      complaint_id: 'repair-2',
      changed_by: 'admin-1',
      old_status: 'Resolved — Awaiting Verification',
      new_status: 'Reopened',
      note: 'The fault returned after repair.',
      created_at: daysAgoIso(6),
      actor: { id: 'admin-1', name: 'Jordan Hayes', role: 'Admin' },
    };

    const cluster = detectRecurringFaults({
      complaints,
      assets: [projectorAsset],
      workLogs: [workLog('repair-1'), workLog('repair-2')],
      statusHistory: [reopenedHistory],
      verifications: [verification],
      windowDays: 30,
    })[0];

    expect(cluster.needsPreventiveMaintenance).toBe(true);
    expect(cluster.preventiveRecommendations.join(' ')).toContain('Cooling fan assembly');
    expect(cluster.preventiveRecommendations.join(' ')).toContain('Sam Rivera');
    expect(cluster.preventiveRecommendations.join(' ')).toContain('verified closed');
    expect(cluster.preventiveRecommendations.join(' ')).toContain('have been reopened');
  });

  it('queries complaint history within the requested organization', async () => {
    const builder = {
      select: vi.fn(),
      eq: vi.fn(),
      not: vi.fn(),
      order: vi.fn(),
    };
    builder.select.mockReturnValue(builder);
    builder.eq.mockReturnValue(builder);
    builder.not.mockReturnValue(builder);
    builder.order.mockResolvedValue({ data: [], error: null });
    mockSupabaseClient.from.mockReturnValue(builder);

    await fetchOrgAssetComplaints(ORG_ID);

    expect(mockSupabaseClient.from).toHaveBeenCalledWith('complaints');
    expect(builder.eq).toHaveBeenCalledWith('organization_id', ORG_ID);
    expect(builder.not).toHaveBeenCalledWith('asset_id', 'is', null);
  });

  it('creates a stable per-asset/category key for idempotent recurrence alerts', () => {
    const key = getRecurringNotificationDedupeKey(
      ORG_ID,
      projectorAsset.id,
      ' Projectors   & Classroom IT '
    );

    expect(key).toBe(
      getRecurringNotificationDedupeKey(ORG_ID, projectorAsset.id, 'projectors & classroom it')
    );
    expect(key).not.toBe(
      getRecurringNotificationDedupeKey(ORG_ID, hvacAsset.id, 'projectors & classroom it')
    );
  });

  it('renders RecurringFaultsPage with live clusters, linked history, and multi-criteria filters', () => {
    const adminProfile = makeProfile('Admin');
    mockUseAuth.mockReturnValue({
      profile: adminProfile,
      organization: sampleOrg,
      refreshProfile: mockRefreshProfile,
    });

    const complaints: ComplaintWithRelations[] = [
      makeComplaint({
        id: 'cmp-p1',
        ticket_code: 'FF-2026-201',
        title: 'Projector shuts down repeatedly',
        asset_id: projectorAsset.id,
        category: 'Projectors & Classroom IT',
        priority: 'Critical',
        is_safety_flagged: true,
        status: 'In Progress',
        created_at: daysAgoIso(1),
      }),
      makeComplaint({
        id: 'cmp-p2',
        ticket_code: 'FF-2026-202',
        title: 'Projector flickering HDMI signal',
        asset_id: projectorAsset.id,
        category: 'Projectors & Classroom IT',
        priority: 'High',
        status: 'Closed',
        created_at: daysAgoIso(8),
      }),
      makeComplaint({
        id: 'cmp-p3',
        ticket_code: 'FF-2026-203',
        title: 'Projector image fades',
        asset_id: projectorAsset.id,
        category: 'Projectors & Classroom IT',
        priority: 'Medium',
        status: 'Closed',
        created_at: daysAgoIso(15),
      }),
      makeComplaint({
        id: 'cmp-h1',
        ticket_code: 'FF-2026-301',
        title: 'Exhaust fan rattling at low RPM',
        asset_id: hvacAsset.id,
        location_id: locLab.id,
        asset: hvacAsset,
        location: locLab,
        category: 'AC, Heating & Ventilation',
        priority: 'Medium',
        status: 'Submitted',
        created_at: daysAgoIso(2),
      }),
      makeComplaint({
        id: 'cmp-h2',
        ticket_code: 'FF-2026-302',
        title: 'Airflow sensor intermittent fault',
        asset_id: hvacAsset.id,
        location_id: locLab.id,
        asset: hvacAsset,
        location: locLab,
        category: 'AC, Heating & Ventilation',
        priority: 'Low',
        status: 'Closed',
        created_at: daysAgoIso(14),
      }),
      makeComplaint({
        id: 'cmp-h3',
        ticket_code: 'FF-2026-303',
        title: 'Exhaust fan airflow drops',
        asset_id: hvacAsset.id,
        location_id: locLab.id,
        asset: hvacAsset,
        location: locLab,
        category: 'AC, Heating & Ventilation',
        priority: 'Low',
        status: 'In Progress',
        created_at: daysAgoIso(21),
      }),
    ];

    mockUseOrgAssetComplaints.mockReturnValue({
      data: complaints,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    const history: ComplaintHistoryBundle = {
      workLogs: [
        {
          id: 'log-cmp-p1',
          complaint_id: 'cmp-p1',
          technician_id: 'tech-1',
          diagnosis: 'Cooling filter blocked',
          work_performed: 'Cleaned filter and tested airflow',
          parts_used: 'Cooling filter',
          downtime_minutes: 30,
          repair_cost: 0,
          is_cost_estimated: false,
          evidence_url: null,
          created_at: daysAgoIso(1),
          technician: { id: 'tech-1', name: 'Sam Rivera', department_title: 'Facilities' },
        },
      ],
      statusHistory: [],
      verifications: [],
    };
    mockUseComplaintHistory.mockReturnValue({ data: history, isLoading: false, error: null });

    renderWithRouter(<RecurringFaultsPage />);

    expect(screen.getByText('Recurring Fault Detection')).toBeInTheDocument();
    expect(screen.getByText('#PROJ-204')).toBeInTheDocument();
    expect(screen.getByText('#HVAC-101')).toBeInTheDocument();
    expect(screen.getByText('FF-2026-201')).toBeInTheDocument();
    expect(screen.getByText('FF-2026-302')).toBeInTheDocument();
    expect(screen.getByText('Critical Severity')).toBeInTheDocument();
    expect(screen.getByText('Medium Severity')).toBeInTheDocument();
    expect(screen.getByText('Showing 2 of 2 clusters')).toBeInTheDocument();
    fireEvent.click(screen.getAllByText('Work logs, status changes, and repair verification')[0]);
    expect(screen.getByText('Cooling filter blocked')).toBeInTheDocument();
    expect(screen.getByText(/Sam Rivera/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter by asset'), {
      target: { value: hvacAsset.id },
    });
    expect(screen.queryByText('#PROJ-204')).not.toBeInTheDocument();
    expect(screen.getByText('#HVAC-101')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset Filters' }));

    // Filter by location -> Chemistry Lab 104
    fireEvent.change(screen.getByLabelText('Filter by location'), {
      target: { value: locLab.id },
    });
    expect(screen.queryByText('#PROJ-204')).not.toBeInTheDocument();
    expect(screen.getByText('#HVAC-101')).toBeInTheDocument();

    // Filter by category mismatch -> empty filtered state with Clear Filters CTA
    fireEvent.change(screen.getByLabelText('Filter by category'), {
      target: { value: 'Safety & Structural' },
    });
    expect(screen.getByText('No matching recurring fault clusters')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }));
    expect(screen.getByText('#PROJ-204')).toBeInTheDocument();
    expect(screen.getByText('#HVAC-101')).toBeInTheDocument();

    // Filter by future date range excludes all
    fireEvent.change(screen.getByLabelText('Filter from date'), {
      target: { value: '2099-01-01' },
    });
    expect(screen.getByText('No matching recurring fault clusters')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }));

    // Filter by severity Critical
    fireEvent.change(screen.getByLabelText('Filter by severity'), {
      target: { value: 'Critical' },
    });
    expect(screen.getByText('#PROJ-204')).toBeInTheDocument();
    expect(screen.queryByText('#HVAC-101')).not.toBeInTheDocument();
  });

  it('allows Admin to save configurable org recurrence window while keeping Management strictly read-only and blocking Reporter', async () => {
    const complaints = [
      makeComplaint({ id: 'c1', ticket_code: 'FF-2026-001', created_at: daysAgoIso(2) }),
      makeComplaint({ id: 'c2', ticket_code: 'FF-2026-002', created_at: daysAgoIso(40) }),
      makeComplaint({ id: 'c3', ticket_code: 'FF-2026-003', created_at: daysAgoIso(20) }),
      makeComplaint({ id: 'c4', ticket_code: 'FF-2026-004', created_at: daysAgoIso(55) }),
    ];
    mockUseOrgAssetComplaints.mockReturnValue({
      data: complaints,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    mockUpdateOrgRecurringSettings.mockResolvedValue({
      recurringWindowDays: 60,
      minOccurrences: 4,
    });

    // 1. Admin changes window from 30 -> 60 and saves org default
    mockUseAuth.mockReturnValue({
      profile: makeProfile('Admin'),
      organization: sampleOrg,
      refreshProfile: mockRefreshProfile,
    });
    const first = renderWithRouter(<RecurringFaultsPage />);
    expect(screen.getByText('No recurring faults detected')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Recurrence Time Window'), {
      target: { value: '60' },
    });
    fireEvent.change(screen.getByLabelText('Minimum related complaints'), {
      target: { value: '4' },
    });
    expect(screen.getByText('#PROJ-204')).toBeInTheDocument();
    const saveBtn = screen.getByRole('button', { name: /Save as Org Default/i });
    await act(async () => {
      fireEvent.click(saveBtn);
    });
    expect(mockUpdateOrgRecurringSettings).toHaveBeenCalledWith(ORG_ID, 60, 4);
    expect(
      screen.getByText('Organization recurrence settings saved: 60-day window and 4 complaints.')
    ).toBeInTheDocument();
    first.unmount();

    // 2. Management sees Read-Only Oversight badge and NO Save button even after changing window
    mockUseAuth.mockReturnValue({
      profile: makeProfile('Management'),
      organization: sampleOrg,
      refreshProfile: mockRefreshProfile,
    });
    const second = renderWithRouter(<RecurringFaultsPage />);
    expect(screen.getByText('Read-Only Oversight')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Recurrence Time Window'), {
      target: { value: '90' },
    });
    expect(screen.queryByRole('button', { name: /Save as Org Default/i })).not.toBeInTheDocument();
    second.unmount();

    mockUseAuth.mockReturnValue({
      profile: makeProfile('Technician'),
      organization: sampleOrg,
      refreshProfile: mockRefreshProfile,
    });
    const technician = renderWithRouter(
      <Routes>
        <Route
          path="/recurring-faults"
          element={
            <ProtectedRoute allowedRoles={['Admin', 'Technician', 'Management']} pageTitle="Recurring Faults">
              <RecurringFaultsPage />
            </ProtectedRoute>
          }
        />
      </Routes>
    );
    expect(screen.getByText('Recurring Fault Detection')).toBeInTheDocument();
    technician.unmount();

    // Reporters are blocked from organization-wide recurrence analytics.
    mockUseAuth.mockReturnValue({
      profile: makeProfile('Reporter'),
      organization: sampleOrg,
      loading: false,
    });
    renderWithRouter(
      <Routes>
        <Route
          path="/recurring-faults"
          element={
            <ProtectedRoute allowedRoles={['Admin', 'Technician', 'Management']} pageTitle="Recurring Faults">
              <RecurringFaultsPage />
            </ProtectedRoute>
          }
        />
        <Route path="/dashboard" element={<div>Dashboard Redirect</div>} />
      </Routes>
    );
    expect(screen.getByText('Access restricted for Reporter role')).toBeInTheDocument();
    expect(screen.queryByText('Recurring Fault Detection')).not.toBeInTheDocument();
  });

  it('shows the no-recurring-faults empty state when no clusters meet the configured threshold', () => {
    mockUseAuth.mockReturnValue({
      profile: makeProfile('Admin'),
      organization: sampleOrg,
      refreshProfile: mockRefreshProfile,
    });
    mockUseOrgAssetComplaints.mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderWithRouter(<RecurringFaultsPage />);

    expect(screen.getByText('No recurring faults detected')).toBeInTheDocument();
    expect(screen.getByText(/3 or more complaints/i)).toBeInTheDocument();
  });

  it('shows recurring fault alert banner and card on Admin Dashboard and Recurring Issue warning on ComplaintDetailsPage', () => {
    const c1 = makeComplaint({
      id: 'cmp-rec-1',
      ticket_code: 'FF-2026-501',
      priority: 'High',
      status: 'In Progress',
      created_at: daysAgoIso(1),
    });
    const c2 = makeComplaint({
      id: 'cmp-rec-2',
      ticket_code: 'FF-2026-502',
      priority: 'Medium',
      status: 'Closed',
      created_at: daysAgoIso(6),
    });
    const c3 = makeComplaint({
      id: 'cmp-rec-3',
      ticket_code: 'FF-2026-503',
      priority: 'Low',
      status: 'Closed',
      created_at: daysAgoIso(9),
    });

    mockUseOrgAssetComplaints.mockReturnValue({
      data: [c1, c2, c3],
      isLoading: false,
      error: null,
    });
    mockUseOrgComplaints.mockReturnValue({
      data: [c1, c2, c3],
      isLoading: false,
      error: null,
    });
    mockUseAuth.mockReturnValue({
      profile: makeProfile('Admin'),
      organization: sampleOrg,
      refreshProfile: mockRefreshProfile,
    });

    const dash = renderWithRouter(<DashboardPage />, '/dashboard');
    expect(screen.getByText(/Recurring Fault Alert:/i)).toBeInTheDocument();
    expect(screen.getByText('Recurring Fault Alerts')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Inspect Recurring Faults' })).toHaveAttribute(
      'href',
      '/recurring-faults'
    );
    dash.unmount();

    const bundle: ComplaintDetailBundle = {
      complaint: c1,
      workLogs: [],
      statusHistory: [],
      verifications: [],
    };
    mockUseComplaintDetail.mockReturnValue({
      data: bundle,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });

    // Admin sees recurring warning banner with linked prior ticket
    const adminDetail = renderWithRouter(
      <Routes>
        <Route path="/complaints/:id" element={<ComplaintDetailsPage />} />
      </Routes>,
      '/complaints/cmp-rec-1'
    );
    expect(screen.getByText(/Recurring Issue Detected/i)).toBeInTheDocument();
    expect(screen.getByText('FF-2026-502')).toBeInTheDocument();
    adminDetail.unmount();

    // Reporter owner does NOT see internal Recurring Issue banner (PRD FR-07)
    mockUseAuth.mockReturnValue({
      profile: makeProfile('Reporter'),
      organization: sampleOrg,
      refreshProfile: mockRefreshProfile,
    });
    renderWithRouter(
      <Routes>
        <Route path="/complaints/:id" element={<ComplaintDetailsPage />} />
      </Routes>,
      '/complaints/cmp-rec-1'
    );
    expect(screen.queryByText(/Recurring Issue Detected/i)).not.toBeInTheDocument();
  });
});
