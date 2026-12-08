import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AvailabilityBadge, SafetyFlagBadge } from '@/components/shared/Badges';
import { ImageDropzone } from '@/components/shared/ImageDropzone';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import {
  MAX_IMAGE_SIZE_BYTES,
  faultReportSchema,
  validateImageFile,
  verificationSchema,
  workLogSchema,
} from '@/lib/validators';
import type { Complaint, UserProfile } from '@/types/database';
import { computeComplaintKpis, isComplaintOverdue } from '@/utils/dashboardMetrics';
import { suggestPriorityAndSafety } from '@/utils/priorityRules';
import { recommendTechnicians } from '@/utils/technicianRecommendations';

const mockSupabaseClient = {
  storage: {
    from: vi.fn(),
  },
  from: vi.fn(),
  rpc: vi.fn(),
  channel: vi.fn(),
  removeChannel: vi.fn(),
};

vi.mock('@/lib/supabase', async () => {
  const actual = await vi.importActual<typeof import('@/lib/supabase')>('@/lib/supabase');
  return {
    ...actual,
    isSupabaseConfigured: true,
    supabase: mockSupabaseClient,
    getSupabaseClient: () => mockSupabaseClient,
  };
});

describe('Milestone 2A validators', () => {
  it('validates fault report inputs accurately', () => {
    const valid = faultReportSchema.safeParse({
      title: 'Projector flickering',
      category: 'Projectors & Classroom IT',
      description: 'Flickers every few minutes',
      location_id: '33333333-3333-4333-8333-333333333301',
      asset_id: '44444444-4444-4444-8444-444444444401',
    });
    expect(valid.success).toBe(true);

    const invalid = faultReportSchema.safeParse({
      title: 'AC',
      category: '',
      description: '',
      location_id: 'not-a-uuid',
    });
    expect(invalid.success).toBe(false);
  });

  it('validates work logs and verification reopen reasons', () => {
    expect(
      workLogSchema.safeParse({
        diagnosis: 'Loose HDMI',
        work_performed: 'Replaced cable',
        downtime_minutes: '45',
        repair_cost: '25.50',
        is_cost_estimated: false,
      }).success
    ).toBe(true);

    expect(
      verificationSchema.safeParse({ result: 'Verified', rating: 5, reason: '' }).success
    ).toBe(true);

    expect(
      verificationSchema.safeParse({ result: 'Reopened', rating: 2, reason: '' }).success
    ).toBe(false);

    expect(
      verificationSchema.safeParse({ result: 'Reopened', rating: 2, reason: 'Still no signal' })
        .success
    ).toBe(true);
  });

  it('enforces image MIME type and 10 MB size rules', () => {
    const good = new File(['abc'], 'photo.png', { type: 'image/png' });
    expect(validateImageFile(good)).toBeNull();

    const badType = new File(['%PDF'], 'doc.pdf', { type: 'application/pdf' });
    expect(validateImageFile(badType)).toMatch(/unsupported file type/i);

    const oversized = new File(['x'], 'huge.jpg', { type: 'image/jpeg' });
    Object.defineProperty(oversized, 'size', { value: MAX_IMAGE_SIZE_BYTES + 1 });
    expect(validateImageFile(oversized)).toMatch(/10 mb/i);
  });
});

describe('Milestone 2A priority rules & safety flagging', () => {
  it('flags safety hazards as Critical with human-review guidance', () => {
    const res = suggestPriorityAndSafety({
      title: 'Sparks coming from wall outlet',
      description: 'Slight burning smell near desk 4',
      category: 'Lights & Electrical Outlets',
    });
    expect(res.suggestedPriority).toBe('Critical');
    expect(res.isSafetyFlagged).toBe(true);
    expect(res.reason).toMatch(/human safety review/i);
  });

  it('suggests High, Low, and Medium based on disruption signals', () => {
    expect(
      suggestPriorityAndSafety({
        title: 'AC not cooling',
        category: 'AC, Heating & Ventilation',
      }).suggestedPriority
    ).toBe('High');

    expect(
      suggestPriorityAndSafety({
        title: 'Minor paint scuff on doorframe',
        category: 'Doors, Desks & Furniture',
      }).suggestedPriority
    ).toBe('Low');

    expect(
      suggestPriorityAndSafety({
        title: 'Whiteboard marker tray loose',
        category: 'Doors, Desks & Furniture',
      }).suggestedPriority
    ).toBe('Medium');
  });
});

describe('Milestone 2A smart technician recommendations', () => {
  const makeTech = (id: string, name: string, skills: string[]): UserProfile => ({
    id,
    organization_id: 'org-1',
    name,
    email: `${id}@fixflow.demo`,
    role: 'Technician',
    department_title: 'Facilities',
    skills,
    created_at: '2026-12-08T00:00:00Z',
  });

  it('ranks skill-matched and available technicians higher with transparent reasons', () => {
    const david = makeTech('t1', 'David Miller', ['Projectors & Classroom IT']);
    const elena = makeTech('t2', 'Elena Rostova', ['Lights & Power']);
    const adminUser: UserProfile = {
      ...makeTech('a1', 'Jordan Hayes', []),
      role: 'Admin',
    };

    const activeComplaints: Array<Pick<Complaint, 'assigned_technician_id' | 'status'>> = [
      { assigned_technician_id: 't1', status: 'In Progress' },
      { assigned_technician_id: 't2', status: 'Assigned' },
      { assigned_technician_id: 't2', status: 'In Progress' },
      { assigned_technician_id: 't2', status: 'Pending Parts' },
    ];

    const ranked = recommendTechnicians({
      technicians: [elena, david, adminUser],
      activeComplaints,
      complaintCategory: 'Projectors & Classroom IT',
    });

    expect(ranked).toHaveLength(2);
    expect(ranked[0].technician.id).toBe('t1');
    expect(ranked[0].skillMatch).toBe(true);
    expect(ranked[0].availability).toBe('Available');
    expect(ranked[0].reasons.join(' ')).toMatch(/Matches skill/);

    expect(ranked[1].technician.id).toBe('t2');
    expect(ranked[1].availability).toBe('Moderate Load');
    expect(ranked[1].activeTaskCount).toBe(3);
  });
});

describe('Milestone 2A dashboard KPI calculations', () => {
  it('returns zeroed metrics for empty records', () => {
    expect(computeComplaintKpis([])).toEqual({
      total: 0,
      open: 0,
      unassigned: 0,
      inProgress: 0,
      pendingParts: 0,
      awaitingVerification: 0,
      closed: 0,
      reopened: 0,
      overdue: 0,
      safetyFlagged: 0,
    });
  });

  it('computes accurate counts and excludes resolved/closed from overdue', () => {
    const now = new Date('2026-12-08T12:00:00Z').getTime();
    const past = '2026-12-07T12:00:00Z';
    const future = '2026-12-09T12:00:00Z';

    expect(isComplaintOverdue({ status: 'Closed', due_at: past }, now)).toBe(false);
    expect(
      isComplaintOverdue({ status: 'Resolved — Awaiting Verification', due_at: past }, now)
    ).toBe(false);
    expect(isComplaintOverdue({ status: 'In Progress', due_at: past }, now)).toBe(true);

    const kpis = computeComplaintKpis(
      [
        { status: 'Submitted', due_at: future, assigned_technician_id: null, is_safety_flagged: true },
        { status: 'In Progress', due_at: past, assigned_technician_id: 't1', is_safety_flagged: false },
        { status: 'Pending Parts', due_at: future, assigned_technician_id: 't1', is_safety_flagged: false },
        { status: 'Resolved — Awaiting Verification', due_at: past, assigned_technician_id: 't1', is_safety_flagged: false },
        { status: 'Closed', due_at: past, assigned_technician_id: 't2', is_safety_flagged: true },
        { status: 'Reopened', due_at: past, assigned_technician_id: null, is_safety_flagged: false },
      ],
      now
    );

    expect(kpis).toEqual({
      total: 6,
      open: 2, // Submitted + Reopened
      unassigned: 2,
      inProgress: 1,
      pendingParts: 1,
      awaitingVerification: 1,
      closed: 1,
      reopened: 1,
      overdue: 2, // In Progress + Reopened
      safetyFlagged: 1, // Excludes Closed
    });
  });
});

describe('Milestone 2A storage upload & orphan cleanup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('cleans up uploaded image when complaint insert fails and storage delete is allowed', async () => {
    const { createComplaintWithOptionalImage } = await import('@/features/complaints/api');
    const removeMock = vi.fn().mockResolvedValue({ data: [{ name: 'pic.png' }], error: null });
    const uploadMock = vi.fn().mockResolvedValue({ error: null });

    mockSupabaseClient.storage.from.mockReturnValue({
      upload: uploadMock,
      remove: removeMock,
    });
    mockSupabaseClient.from.mockReturnValue({
      insert: () => ({
        select: () => ({
          single: () => Promise.resolve({ data: null, error: { message: 'DB insert failed' } }),
        }),
      }),
    });

    const file = new File(['pngdata'], 'pic.png', { type: 'image/png' });

    await expect(
      createComplaintWithOptionalImage({
        organizationId: '11111111-1111-4111-8111-111111111111',
        reporterId: '22222222-2222-4222-8222-222222222201',
        title: 'Water dispenser leaking',
        description: 'Leaking near floor',
        category: 'Water, Sinks & Leaks',
        locationId: '33333333-3333-4333-8333-333333333304',
        imageFile: file,
      })
    ).rejects.toThrow('DB insert failed');

    expect(uploadMock).toHaveBeenCalledTimes(1);
    expect(removeMock).toHaveBeenCalledTimes(1);
  });

  it('surfaces original error cleanly when storage delete is blocked by RLS', async () => {
    const { createComplaintWithOptionalImage } = await import('@/features/complaints/api');
    const removeMock = vi
      .fn()
      .mockResolvedValue({ data: null, error: { message: 'new row violates row-level security policy' } });
    const uploadMock = vi.fn().mockResolvedValue({ error: null });

    mockSupabaseClient.storage.from.mockReturnValue({
      upload: uploadMock,
      remove: removeMock,
    });
    mockSupabaseClient.from.mockReturnValue({
      insert: () => ({
        select: () => ({
          single: () => Promise.resolve({ data: null, error: { message: 'Complaint insert rejected' } }),
        }),
      }),
    });

    const file = new File(['pngdata'], 'pic.png', { type: 'image/png' });

    await expect(
      createComplaintWithOptionalImage({
        organizationId: '11111111-1111-4111-8111-111111111111',
        reporterId: '22222222-2222-4222-8222-222222222201',
        title: 'Water dispenser leaking',
        description: 'Leaking near floor',
        category: 'Water, Sinks & Leaks',
        locationId: '33333333-3333-4333-8333-333333333304',
        imageFile: file,
      })
    ).rejects.toThrow(/Complaint insert rejected/);

    expect(removeMock).toHaveBeenCalledTimes(1);
  });
});

describe('Milestone 2A Realtime hook & shared UI components', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('subscribes and cleans up Realtime channels cleanly', async () => {
    const { useRealtimeSync } = await import('@/features/realtime/useRealtimeSync');
    const channelObj = {
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn().mockReturnThis(),
    };
    mockSupabaseClient.channel.mockReturnValue(channelObj);

    const profile: UserProfile = {
      id: 'u1',
      organization_id: 'org-1',
      name: 'Maya Lin',
      email: 'reporter@fixflow.demo',
      role: 'Reporter',
      department_title: 'Faculty',
      skills: [],
      created_at: '2026-12-08T00:00:00Z',
    };

    function Harness() {
      useRealtimeSync(profile);
      return <div>Synced</div>;
    }

    const qc = new QueryClient();
    const { unmount } = render(
      <QueryClientProvider client={qc}>
        <Harness />
      </QueryClientProvider>
    );

    expect(mockSupabaseClient.channel).toHaveBeenCalledWith('fixflow-org-org-1-user-u1');
    expect(channelObj.on).toHaveBeenCalledTimes(3);
    expect(channelObj.subscribe).toHaveBeenCalledTimes(1);

    unmount();
    expect(mockSupabaseClient.removeChannel).toHaveBeenCalledWith(channelObj);
  });

  it('renders EmptyState, LoadingSkeleton, ErrorBanner, Badges, and validates ImageDropzone', () => {
    const onRetry = vi.fn();
    const onFileChange = vi.fn();

    const { container } = render(
      <div>
        <EmptyState icon="inbox" title="No issues" description="Nothing reported yet." />
        <LoadingSkeleton rows={2} />
        <ErrorBanner message="Failed to fetch" onRetry={onRetry} />
        <SafetyFlagBadge />
        <AvailabilityBadge tier="Available" />
        <ImageDropzone file={null} onFileChange={onFileChange} />
      </div>
    );

    expect(screen.getByText('No issues')).toBeInTheDocument();
    expect(screen.getByText('Safety Review')).toBeInTheDocument();
    expect(screen.getByText('Available')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const badFile = new File(['bad'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(screen.getByText(/unsupported file type/i)).toBeInTheDocument();
    expect(onFileChange).toHaveBeenCalledWith(null);
  });
});
