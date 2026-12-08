import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AssetDetailsPage } from '@/features/assets/AssetDetailsPage';
import { AssetRegisterPage } from '@/features/assets/AssetRegisterPage';
import {
  normalizeAssetCode,
  type AssetPassportBundle,
  type AssetWithLocation,
} from '@/features/assets/api';
import { ComplaintDetailsPage } from '@/features/complaints/ComplaintDetailsPage';
import type {
  ComplaintDetailBundle,
  ComplaintWithRelations,
} from '@/features/complaints/api';
import { assetSchema } from '@/lib/validators';
import type { Asset, LocationRecord, UserProfile } from '@/types/database';

const mockUseAuth = vi.fn();
const mockUseOrgAssetsWithRelations = vi.fn();
const mockUseAssetPassport = vi.fn();
const mockUseOrgLocations = vi.fn();
const mockUseOrgComplaints = vi.fn();
const mockUseOrgTechnicians = vi.fn();
const mockUseOrgAssets = vi.fn();
const mockUseComplaintDetail = vi.fn();
const mockCreateAsset = vi.fn();
const mockUpdateAsset = vi.fn();
const mockLinkComplaintToAsset = vi.fn();

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/features/assets/api', async () => {
  const actual = await vi.importActual<typeof import('@/features/assets/api')>(
    '@/features/assets/api'
  );
  return {
    ...actual,
    useOrgAssetsWithRelations: (...args: unknown[]) => mockUseOrgAssetsWithRelations(...args),
    useAssetPassport: (...args: unknown[]) => mockUseAssetPassport(...args),
    createAsset: (...args: unknown[]) => mockCreateAsset(...args),
    updateAsset: (...args: unknown[]) => mockUpdateAsset(...args),
    linkComplaintToAsset: (...args: unknown[]) => mockLinkComplaintToAsset(...args),
  };
});

vi.mock('@/features/complaints/api', async () => {
  const actual = await vi.importActual<typeof import('@/features/complaints/api')>(
    '@/features/complaints/api'
  );
  return {
    ...actual,
    useOrgLocations: (...args: unknown[]) => mockUseOrgLocations(...args),
    useOrgComplaints: (...args: unknown[]) => mockUseOrgComplaints(...args),
    useOrgTechnicians: (...args: unknown[]) => mockUseOrgTechnicians(...args),
    useOrgAssets: (...args: unknown[]) => mockUseOrgAssets(...args),
    useComplaintDetail: (...args: unknown[]) => mockUseComplaintDetail(...args),
  };
});

function makeProfile(role: UserProfile['role']): UserProfile {
  return {
    id: `u-${role.toLowerCase()}`,
    organization_id: 'org-1',
    name: role === 'Admin' ? 'Jordan Hayes' : 'David Miller',
    email: `${role.toLowerCase()}@fixflow.demo`,
    role,
    department_title: 'Facilities',
    skills: [],
    created_at: '2026-12-01T00:00:00Z',
  };
}

const locations: LocationRecord[] = [
  {
    id: '33333333-3333-4333-8333-333333333301',
    organization_id: 'org-1',
    name: 'Lecture Hall 2B',
    building: 'Wing B',
    floor: '2',
    area: null,
    created_at: '2026-12-01T00:00:00Z',
  },
  {
    id: '33333333-3333-4333-8333-333333333302',
    organization_id: 'org-1',
    name: 'Science Block • Room 204',
    building: 'Science',
    floor: '2',
    area: null,
    created_at: '2026-12-01T00:00:00Z',
  },
];

const assets: AssetWithLocation[] = [
  {
    id: '44444444-4444-4444-8444-444444444401',
    organization_id: 'org-1',
    asset_code: '#PRJ-104',
    name: 'Epson Laser Projector EB-L530U',
    category: 'Projectors & Classroom IT',
    location_id: locations[0].id,
    make_model: 'Epson EB-L530U',
    installation_date: '2024-08-15',
    status: 'Active',
    maintenance_interval_days: 90,
    next_inspection_date: '2027-02-15',
    created_at: '2026-12-01T00:00:00Z',
    location: locations[0],
  },
  {
    id: '44444444-4444-4444-8444-444444444402',
    organization_id: 'org-1',
    asset_code: '#HVAC-204B',
    name: 'Daikin Split AC Unit',
    category: 'AC, Heating & Ventilation',
    location_id: locations[1].id,
    make_model: 'Daikin Inverter 2.5T',
    installation_date: '2023-05-10',
    status: 'Under Maintenance',
    maintenance_interval_days: 180,
    next_inspection_date: '2027-01-20',
    created_at: '2026-12-01T00:00:00Z',
    location: locations[1],
  },
];

const unlinkedComplaint: ComplaintWithRelations = {
  id: 'c-unlinked',
  ticket_code: '#FF-2055',
  organization_id: 'org-1',
  reporter_id: 'rep-1',
  asset_id: null,
  location_id: locations[0].id,
  title: 'Ceiling mount loose',
  description: 'Vibration noise',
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
  created_at: '2026-12-08T08:00:00Z',
  updated_at: '2026-12-08T08:00:00Z',
  resolved_at: null,
  closed_at: null,
  location: locations[0],
  asset: null,
  reporter: { id: 'rep-1', name: 'Maya Lin', email: 'rep@fixflow.demo', department_title: 'Faculty' },
  assigned_technician: null,
};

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

describe('Milestone 3A Asset Register', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({ profile: makeProfile('Admin') });
    mockUseOrgAssetsWithRelations.mockReturnValue({
      data: assets,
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
    mockUseOrgComplaints.mockReturnValue({
      data: [unlinkedComplaint],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockUseOrgTechnicians.mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
      error: null,
    });
    mockUseOrgAssets.mockReturnValue({
      data: assets,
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

  it('validates assetSchema and normalizes asset codes', () => {
    expect(normalizeAssetCode('prj-105')).toBe('#PRJ-105');
    expect(normalizeAssetCode('#hvac-12')).toBe('#HVAC-12');

    expect(
      assetSchema.safeParse({
        asset_code: '#PRJ-105',
        name: 'Sony Projector',
        category: 'Projectors & Classroom IT',
        location_id: locations[0].id,
        status: 'Active',
      }).success
    ).toBe(true);

    expect(
      assetSchema.safeParse({
        asset_code: 'x',
        name: '',
        category: '',
        location_id: 'bad',
        status: 'Active',
      }).success
    ).toBe(false);
  });

  it('renders AssetRegisterPage with search, filters, and Admin-only Add/Edit controls', async () => {
    mockCreateAsset.mockResolvedValue({
      ...(assets[0] as Asset),
      id: 'new-asset',
      asset_code: '#PRJ-109',
      name: 'BenQ Auditorium Projector',
    });

    const { unmount } = renderWithQuery(<AssetRegisterPage />, ['/assets']);

    expect(screen.getByText('#PRJ-104')).toBeInTheDocument();
    expect(screen.getByText('#HVAC-204B')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add asset/i })).toBeInTheDocument();

    // Filter by condition
    fireEvent.change(screen.getByLabelText(/filter by condition/i), {
      target: { value: 'Under Maintenance' },
    });
    expect(screen.getByText('#HVAC-204B')).toBeInTheDocument();
    expect(screen.queryByText('#PRJ-104')).not.toBeInTheDocument();

    // Reset filter and search by code
    fireEvent.change(screen.getByLabelText(/filter by condition/i), {
      target: { value: 'ALL' },
    });
    fireEvent.change(screen.getByPlaceholderText(/search id, name, or model/i), {
      target: { value: 'PRJ-104' },
    });
    expect(screen.getByText('#PRJ-104')).toBeInTheDocument();
    expect(screen.queryByText('#HVAC-204B')).not.toBeInTheDocument();

    // Open Add Asset modal and create asset
    fireEvent.click(screen.getByRole('button', { name: /add asset/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/e\.g\., #prj-105/i), {
      target: { value: '#PRJ-109' },
    });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\., epson laser projector/i), {
      target: { value: 'BenQ Auditorium Projector' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /create asset/i }));
    });

    await waitFor(() => {
      expect(mockCreateAsset).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationId: 'org-1',
          assetCode: '#PRJ-109',
          name: 'BenQ Auditorium Projector',
          locationId: locations[0].id,
          status: 'Active',
        })
      );
    });
    unmount();

    // Non-admin (Technician / Management) must NOT see Add Asset or Edit buttons
    mockUseAuth.mockReturnValue({ profile: makeProfile('Management') });
    renderWithQuery(<AssetRegisterPage />, ['/assets']);
    expect(screen.queryByRole('button', { name: /add asset/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^edit$/i })).not.toBeInTheDocument();
  });

  it('renders AssetDetailsPage maintenance history and lets Admin link existing complaints', async () => {
    const passport: AssetPassportBundle = {
      asset: assets[0],
      location: locations[0],
      history: [
        {
          complaint_id: 'c-2034',
          ticket_code: '#FF-2034',
          title: 'Projector no HDMI signal',
          category: 'Projectors & Classroom IT',
          status: 'Resolved — Awaiting Verification',
          created_at: '2026-12-04T10:00:00Z',
          resolved_at: '2026-12-06T16:15:00Z',
          technician_name: 'David Miller',
        },
      ],
      recent_complaint_count: 1,
      recurring_window_days: 30,
    };

    mockUseAssetPassport.mockReturnValue({
      data: passport,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockLinkComplaintToAsset.mockResolvedValue(undefined);

    renderWithQuery(
      <Routes>
        <Route path="/assets/:assetLookup" element={<AssetDetailsPage />} />
      </Routes>,
      [`/assets/${assets[0].id}`]
    );

    expect(screen.getByRole('heading', { name: 'Epson Laser Projector EB-L530U' })).toBeInTheDocument();
    expect(screen.getByText(/Projector no HDMI signal \(#FF-2034\)/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/select complaint to link/i), {
      target: { value: unlinkedComplaint.id },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /link complaint/i }));
    });

    await waitFor(() => {
      expect(mockLinkComplaintToAsset).toHaveBeenCalledWith({
        complaintId: unlinkedComplaint.id,
        organizationId: 'org-1',
        assetId: assets[0].id,
      });
    });
  });

  it('lets Admin link an asset directly from ComplaintDetailsPage', async () => {
    const bundle: ComplaintDetailBundle = {
      complaint: unlinkedComplaint,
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
    mockLinkComplaintToAsset.mockResolvedValue(undefined);

    renderWithQuery(
      <Routes>
        <Route path="/complaints/:id" element={<ComplaintDetailsPage />} />
      </Routes>,
      [`/complaints/${unlinkedComplaint.id}`]
    );

    await act(async () => {
      fireEvent.change(screen.getByLabelText(/linked equipment asset/i), {
        target: { value: assets[0].id },
      });
    });

    await waitFor(() => {
      expect(mockLinkComplaintToAsset).toHaveBeenCalledWith({
        complaintId: unlinkedComplaint.id,
        organizationId: 'org-1',
        assetId: assets[0].id,
      });
    });
  });
});
