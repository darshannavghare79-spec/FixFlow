import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AssetQRCard } from '@/components/shared/AssetQRCard';
import { AssetDetailsPage } from '@/features/assets/AssetDetailsPage';
import { QRPassportPage } from '@/features/assets/QRPassportPage';
import type { AssetPassportBundle, AssetWithLocation } from '@/features/assets/api';
import type { LocationRecord, UserProfile } from '@/types/database';
import { buildAssetPassportUrl, parseAssetQrPayload } from '@/utils/qrCode';

const mockUseAuth = vi.fn();
const mockUseOrgAssetsWithRelations = vi.fn();
const mockUseAssetPassport = vi.fn();
const mockFetchAssetPassport = vi.fn();
const mockUseOrgComplaints = vi.fn();
const mockUseOrgLocations = vi.fn();
const mockQrStart = vi.fn();
const mockQrStop = vi.fn();
const mockQrClear = vi.fn();

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('html5-qrcode', () => ({
  Html5Qrcode: vi.fn().mockImplementation(() => ({
    start: (...args: unknown[]) => mockQrStart(...args),
    stop: (...args: unknown[]) => mockQrStop(...args),
    clear: (...args: unknown[]) => mockQrClear(...args),
  })),
}));

vi.mock('@/features/assets/api', async () => {
  const actual = await vi.importActual<typeof import('@/features/assets/api')>(
    '@/features/assets/api'
  );
  return {
    ...actual,
    useOrgAssetsWithRelations: (...args: unknown[]) => mockUseOrgAssetsWithRelations(...args),
    useAssetPassport: (...args: unknown[]) => mockUseAssetPassport(...args),
    fetchAssetPassport: (...args: unknown[]) => mockFetchAssetPassport(...args),
  };
});

vi.mock('@/features/complaints/api', async () => {
  const actual = await vi.importActual<typeof import('@/features/complaints/api')>(
    '@/features/complaints/api'
  );
  return {
    ...actual,
    useOrgComplaints: (...args: unknown[]) => mockUseOrgComplaints(...args),
    useOrgLocations: (...args: unknown[]) => mockUseOrgLocations(...args),
  };
});

function makeProfile(role: UserProfile['role']): UserProfile {
  return {
    id: `u-${role.toLowerCase()}`,
    organization_id: 'org-1',
    name: role === 'Admin' ? 'Jordan Hayes' : 'Maya Lin',
    email: `${role.toLowerCase()}@fixflow.demo`,
    role,
    department_title: 'Campus',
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
}

const sampleLoc: LocationRecord = {
  id: '33333333-3333-4333-8333-333333333301',
  organization_id: 'org-1',
  name: 'Lecture Hall 2B',
  building: 'Wing B',
  floor: '2',
  area: null,
  created_at: '2026-12-01T00:00:00Z',
};

const sampleAsset: AssetWithLocation = {
  id: '44444444-4444-4444-8444-444444444401',
  organization_id: 'org-1',
  asset_code: '#PRJ-104',
  name: 'Epson Laser Projector EB-L530U',
  category: 'Projectors & Classroom IT',
  location_id: sampleLoc.id,
  make_model: 'Epson EB-L530U',
  installation_date: '2024-08-15',
  status: 'Active',
  maintenance_interval_days: 90,
  next_inspection_date: '2027-02-15',
  created_at: '2026-12-01T00:00:00Z',
  location: sampleLoc,
};

const samplePassport: AssetPassportBundle = {
  asset: sampleAsset,
  location: sampleLoc,
  history: [],
  recent_complaint_count: 0,
  recurring_window_days: 30,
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

describe('Milestone 3B QR Equipment Passport', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockQrStop.mockResolvedValue(undefined);
    mockUseAuth.mockReturnValue({ profile: makeProfile('Reporter') });
    mockUseOrgAssetsWithRelations.mockReturnValue({
      data: [sampleAsset],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockUseAssetPassport.mockReturnValue({
      data: samplePassport,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    mockUseOrgComplaints.mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
      error: null,
    });
    mockUseOrgLocations.mockReturnValue({
      data: [sampleLoc],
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

  it('builds safe QR URLs without sensitive metadata and parses valid vs invalid payloads', () => {
    const url = buildAssetPassportUrl(sampleAsset.id, 'https://fixflow.app');
    expect(url).toBe(`https://fixflow.app/assets/${sampleAsset.id}`);
    expect(url).not.toContain('Northbridge');
    expect(url).not.toContain('org-1');

    expect(parseAssetQrPayload(url, 'https://fixflow.app')).toBe(sampleAsset.id);
    expect(parseAssetQrPayload('/assets/%23PRJ-104')).toBe('#PRJ-104');
    expect(parseAssetQrPayload('prj-104')).toBe('#PRJ-104');
    expect(parseAssetQrPayload('https://evil.example/assets/123', 'https://fixflow.app')).toBeNull();
    expect(parseAssetQrPayload('   ')).toBeNull();
  });

  it('renders AssetQRCard with Admin-only download/print controls', () => {
    const { unmount } = render(
      <AssetQRCard
        assetId={sampleAsset.id}
        assetCode={sampleAsset.asset_code}
        assetName={sampleAsset.name}
        locationName={sampleLoc.name}
        canExport={true}
      />
    );
    expect(screen.getByText(/Scannable Asset Sticker \(#PRJ-104\)/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /download qr png/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /print qr label/i })).toBeInTheDocument();
    unmount();

    render(
      <AssetQRCard
        assetId={sampleAsset.id}
        assetCode={sampleAsset.asset_code}
        assetName={sampleAsset.name}
        locationName={sampleLoc.name}
        canExport={false}
      />
    );
    expect(screen.queryByRole('button', { name: /download qr png/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /print qr label/i })).not.toBeInTheDocument();
  });

  it('supports manual asset lookup, missing/foreign asset errors, and invalid QR rejection on QRPassportPage', async () => {
    mockFetchAssetPassport.mockImplementation(async (lookup: string) => {
      if (lookup === '#PRJ-104') return samplePassport;
      return null;
    });

    renderWithQuery(
      <Routes>
        <Route path="/qr-passport" element={<QRPassportPage />} />
        <Route path="/assets/:assetLookup" element={<div>Opened Passport {sampleAsset.asset_code}</div>} />
      </Routes>,
      ['/qr-passport']
    );

    // Invalid external QR payload
    const input = screen.getByPlaceholderText(/e\.g\., #prj-104/i);
    fireEvent.change(input, { target: { value: 'https://evil.example/phish' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /open equipment passport/i }));
    });
    expect(await screen.findByText(/invalid or unrecognized fixflow qr code/i)).toBeInTheDocument();
    expect(mockFetchAssetPassport).not.toHaveBeenCalled();

    // Missing / foreign org asset code
    fireEvent.change(input, { target: { value: 'UNKNOWN-999' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /open equipment passport/i }));
    });
    expect(await screen.findByText(/no equipment found matching "#UNKNOWN-999"/i)).toBeInTheDocument();

    // Valid asset code navigates to /assets/:id
    fireEvent.change(input, { target: { value: 'PRJ-104' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /open equipment passport/i }));
    });
    expect(await screen.findByText('Opened Passport #PRJ-104')).toBeInTheDocument();
  });

  it('handles camera permission denial and successful camera QR decode on QRPassportPage', async () => {
    const originalMediaDevices = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn() },
    });

    try {
      // 1. Permission denied
      mockQrStart.mockRejectedValueOnce(new Error('NotAllowedError: Permission denied'));

      const { unmount } = renderWithQuery(
        <Routes>
          <Route path="/qr-passport" element={<QRPassportPage />} />
        </Routes>,
        ['/qr-passport']
      );

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /open camera scanner/i }));
      });
      expect(await screen.findByText(/camera permission was denied/i)).toBeInTheDocument();
      unmount();

      // 2. Successful scan navigates to passport
      mockFetchAssetPassport.mockResolvedValueOnce(samplePassport);
      mockQrStart.mockImplementationOnce(
        async (
          _constraints: unknown,
          _cfg: unknown,
          onSuccess: (decodedText: string) => void
        ) => {
          onSuccess(buildAssetPassportUrl(sampleAsset.id));
        }
      );

      renderWithQuery(
        <Routes>
          <Route path="/qr-passport" element={<QRPassportPage />} />
          <Route path="/assets/:assetLookup" element={<div>Scanned Passport Target</div>} />
        </Routes>,
        ['/qr-passport']
      );

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /open camera scanner/i }));
      });
      expect(await screen.findByText('Scanned Passport Target')).toBeInTheDocument();
    } finally {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: originalMediaDevices,
      });
    }
  });

  it('renders QR section and asset-linked Report a Problem shortcut on AssetDetailsPage', () => {
    mockUseAuth.mockReturnValue({ profile: makeProfile('Reporter') });
    const { unmount } = renderWithQuery(
      <Routes>
        <Route path="/assets/:assetLookup" element={<AssetDetailsPage />} />
      </Routes>,
      [`/assets/${sampleAsset.id}`]
    );

    expect(screen.getByText(/Scannable Asset Sticker \(#PRJ-104\)/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /report a problem/i })).toHaveAttribute(
      'href',
      `/report?assetId=${sampleAsset.id}`
    );
    expect(screen.queryByRole('button', { name: /download qr png/i })).not.toBeInTheDocument();
    unmount();

    mockUseAuth.mockReturnValue({ profile: makeProfile('Admin') });
    renderWithQuery(
      <Routes>
        <Route path="/assets/:assetLookup" element={<AssetDetailsPage />} />
      </Routes>,
      [`/assets/${sampleAsset.id}`]
    );
    expect(screen.getByRole('button', { name: /download qr png/i })).toBeInTheDocument();
  });
});
