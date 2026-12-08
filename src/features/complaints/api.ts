import { useQuery } from '@tanstack/react-query';
import {
  removeStorageObjectSafely,
  uploadOrgImage,
  type UploadedStorageObject,
} from '@/lib/storage';
import { getSupabaseClient, isSupabaseConfigured, supabase } from '@/lib/supabase';
import type {
  Asset,
  Complaint,
  ComplaintPriority,
  ComplaintStatus,
  LocationRecord,
  StatusHistory,
  UserProfile,
  Verification,
  VerificationResult,
  WorkLog,
} from '@/types/database';
import { getErrorMessage } from '@/utils/formatters';
import { suggestPriorityAndSafety } from '@/utils/priorityRules';

export interface ComplaintWithRelations extends Complaint {
  location?: Pick<LocationRecord, 'id' | 'name' | 'building' | 'floor' | 'area'> | null;
  asset?: Pick<Asset, 'id' | 'asset_code' | 'name' | 'category' | 'status'> | null;
  reporter?: Pick<UserProfile, 'id' | 'name' | 'email' | 'department_title'> | null;
  assigned_technician?: Pick<UserProfile, 'id' | 'name' | 'email' | 'skills'> | null;
}

export interface WorkLogWithTechnician extends WorkLog {
  technician?: Pick<UserProfile, 'id' | 'name' | 'department_title'> | null;
}

export interface StatusHistoryWithActor extends StatusHistory {
  actor?: Pick<UserProfile, 'id' | 'name' | 'role'> | null;
}

export interface VerificationWithActor extends Verification {
  verifier?: Pick<UserProfile, 'id' | 'name' | 'role'> | null;
}

export interface ComplaintDetailBundle {
  complaint: ComplaintWithRelations;
  workLogs: WorkLogWithTechnician[];
  statusHistory: StatusHistoryWithActor[];
  verifications: VerificationWithActor[];
}

export interface ComplaintHistoryBundle {
  workLogs: WorkLogWithTechnician[];
  statusHistory: StatusHistoryWithActor[];
  verifications: VerificationWithActor[];
}

function unwrapSingle<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

const COMPLAINT_SELECT = `
  id,
  ticket_code,
  organization_id,
  reporter_id,
  asset_id,
  location_id,
  title,
  description,
  category,
  priority,
  status,
  image_url,
  assigned_technician_id,
  due_at,
  is_safety_flagged,
  ai_suggested_category,
  ai_suggested_priority,
  ai_suggestion_reason,
  created_at,
  updated_at,
  resolved_at,
  closed_at,
  location:locations(id, name, building, floor, area),
  asset:assets(id, asset_code, name, category, status),
  reporter:users!complaints_reporter_id_fkey(id, name, email, department_title),
  assigned_technician:users!complaints_assigned_technician_id_fkey(id, name, email, skills)
`;

function mapComplaintRelations(row: Record<string, unknown>): ComplaintWithRelations {
  return {
    ...(row as unknown as Complaint),
    location: unwrapSingle(row.location as ComplaintWithRelations['location']),
    asset: unwrapSingle(row.asset as ComplaintWithRelations['asset']),
    reporter: unwrapSingle(row.reporter as ComplaintWithRelations['reporter']),
    assigned_technician: unwrapSingle(
      row.assigned_technician as ComplaintWithRelations['assigned_technician']
    ),
  };
}

export async function fetchOrgComplaints(
  profile: UserProfile
): Promise<ComplaintWithRelations[]> {
  const client = getSupabaseClient();
  let query = client
    .from('complaints')
    .select(COMPLAINT_SELECT)
    .eq('organization_id', profile.organization_id)
    .order('updated_at', { ascending: false });

  if (profile.role === 'Reporter') {
    query = query.eq('reporter_id', profile.id);
  } else if (profile.role === 'Technician') {
    query = query.eq('assigned_technician_id', profile.id);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(error.message || 'Unable to load complaints.');
  }

  return (data ?? []).map((row) => mapComplaintRelations(row as Record<string, unknown>));
}

export async function fetchOrgAssetComplaints(
  organizationId: string
): Promise<ComplaintWithRelations[]> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('complaints')
    .select(COMPLAINT_SELECT)
    .eq('organization_id', organizationId)
    .not('asset_id', 'is', null)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message || 'Unable to load asset-linked complaints.');
  }

  return (data ?? []).map((row) => mapComplaintRelations(row as Record<string, unknown>));
}

export async function updateOrgRecurringSettings(
  organizationId: string,
  recurringWindowDays: number,
  minOccurrences: number
): Promise<{ recurringWindowDays: number; minOccurrences: number }> {
  const roundedWindow = Math.round(recurringWindowDays);
  const roundedMinimum = Math.round(minOccurrences);
  if (!Number.isFinite(roundedWindow) || roundedWindow < 1 || roundedWindow > 365) {
    throw new Error('Recurring fault window must be between 1 and 365 days.');
  }
  if (!Number.isFinite(roundedMinimum) || roundedMinimum < 2 || roundedMinimum > 10) {
    throw new Error('Recurring fault threshold must be between 2 and 10 complaints.');
  }
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('organizations')
    .update({
      recurring_window_days: roundedWindow,
      recurring_min_occurrences: roundedMinimum,
    })
    .eq('id', organizationId)
    .select('recurring_window_days, recurring_min_occurrences')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Unable to update organization recurring fault settings.');
  }
  const settings = data as {
    recurring_window_days: number;
    recurring_min_occurrences: number;
  };
  return {
    recurringWindowDays: settings.recurring_window_days,
    minOccurrences: settings.recurring_min_occurrences,
  };
}

export async function fetchComplaintDetail(
  complaintId: string
): Promise<ComplaintDetailBundle> {
  const client = getSupabaseClient();

  const [complaintRes, workLogsRes, historyRes, verificationsRes] = await Promise.all([
    client.from('complaints').select(COMPLAINT_SELECT).eq('id', complaintId).single(),
    client
      .from('work_logs')
      .select(
        'id, complaint_id, technician_id, diagnosis, work_performed, parts_used, downtime_minutes, repair_cost, is_cost_estimated, evidence_url, created_at, technician:users!work_logs_technician_id_fkey(id, name, department_title)'
      )
      .eq('complaint_id', complaintId)
      .order('created_at', { ascending: false }),
    client
      .from('status_history')
      .select(
        'id, complaint_id, changed_by, old_status, new_status, note, created_at, actor:users!status_history_changed_by_fkey(id, name, role)'
      )
      .eq('complaint_id', complaintId)
      .order('created_at', { ascending: false }),
    client
      .from('verifications')
      .select(
        'id, complaint_id, verified_by, result, rating, reason, created_at, verifier:users!verifications_verified_by_fkey(id, name, role)'
      )
      .eq('complaint_id', complaintId)
      .order('created_at', { ascending: false }),
  ]);

  if (complaintRes.error || !complaintRes.data) {
    throw new Error(complaintRes.error?.message || 'Complaint not found or access denied.');
  }
  if (workLogsRes.error) throw new Error(workLogsRes.error.message);
  if (historyRes.error) throw new Error(historyRes.error.message);
  if (verificationsRes.error) throw new Error(verificationsRes.error.message);

  return {
    complaint: mapComplaintRelations(complaintRes.data as Record<string, unknown>),
    workLogs: (workLogsRes.data ?? []).map((row) => {
      const r = row as unknown as WorkLog & {
        technician?: WorkLogWithTechnician['technician'] | WorkLogWithTechnician['technician'][];
      };
      return {
        ...r,
        technician: unwrapSingle(r.technician),
      };
    }),
    statusHistory: (historyRes.data ?? []).map((row) => {
      const r = row as unknown as StatusHistory & {
        actor?: StatusHistoryWithActor['actor'] | StatusHistoryWithActor['actor'][];
      };
      return {
        ...r,
        actor: unwrapSingle(r.actor),
      };
    }),
    verifications: (verificationsRes.data ?? []).map((row) => {
      const r = row as unknown as Verification & {
        verifier?: VerificationWithActor['verifier'] | VerificationWithActor['verifier'][];
      };
      return {
        ...r,
        verifier: unwrapSingle(r.verifier),
      };
    }),
  };
}

export async function fetchComplaintHistory(
  complaintIds: string[]
): Promise<ComplaintHistoryBundle> {
  if (complaintIds.length === 0) {
    return { workLogs: [], statusHistory: [], verifications: [] };
  }

  const client = getSupabaseClient();
  const [workLogsRes, historyRes, verificationsRes] = await Promise.all([
    client
      .from('work_logs')
      .select(
        'id, complaint_id, technician_id, diagnosis, work_performed, parts_used, downtime_minutes, repair_cost, is_cost_estimated, evidence_url, created_at, technician:users!work_logs_technician_id_fkey(id, name, department_title)'
      )
      .in('complaint_id', complaintIds)
      .order('created_at', { ascending: false }),
    client
      .from('status_history')
      .select(
        'id, complaint_id, changed_by, old_status, new_status, note, created_at, actor:users!status_history_changed_by_fkey(id, name, role)'
      )
      .in('complaint_id', complaintIds)
      .order('created_at', { ascending: false }),
    client
      .from('verifications')
      .select(
        'id, complaint_id, verified_by, result, rating, reason, created_at, verifier:users!verifications_verified_by_fkey(id, name, role)'
      )
      .in('complaint_id', complaintIds)
      .order('created_at', { ascending: false }),
  ]);

  if (workLogsRes.error) throw new Error(workLogsRes.error.message);
  if (historyRes.error) throw new Error(historyRes.error.message);
  if (verificationsRes.error) throw new Error(verificationsRes.error.message);

  return {
    workLogs: (workLogsRes.data ?? []).map((row) => {
      const record = row as unknown as WorkLog & {
        technician?: WorkLogWithTechnician['technician'] | WorkLogWithTechnician['technician'][];
      };
      return { ...record, technician: unwrapSingle(record.technician) };
    }),
    statusHistory: (historyRes.data ?? []).map((row) => {
      const record = row as unknown as StatusHistory & {
        actor?: StatusHistoryWithActor['actor'] | StatusHistoryWithActor['actor'][];
      };
      return { ...record, actor: unwrapSingle(record.actor) };
    }),
    verifications: (verificationsRes.data ?? []).map((row) => {
      const record = row as unknown as Verification & {
        verifier?: VerificationWithActor['verifier'] | VerificationWithActor['verifier'][];
      };
      return { ...record, verifier: unwrapSingle(record.verifier) };
    }),
  };
}

export async function fetchOrgLocations(organizationId: string): Promise<LocationRecord[]> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('locations')
    .select('id, organization_id, name, building, floor, area, created_at')
    .eq('organization_id', organizationId)
    .order('name', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as LocationRecord[];
}

export async function fetchOrgAssets(organizationId: string): Promise<Asset[]> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('assets')
    .select(
      'id, organization_id, asset_code, name, category, location_id, make_model, installation_date, status, maintenance_interval_days, next_inspection_date, created_at'
    )
    .eq('organization_id', organizationId)
    .order('name', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Asset[];
}

export async function fetchOrgTechnicians(organizationId: string): Promise<UserProfile[]> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('users')
    .select('id, organization_id, name, email, role, department_title, skills, created_at')
    .eq('organization_id', organizationId)
    .eq('role', 'Technician')
    .order('name', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as UserProfile[];
}

export async function createComplaintWithOptionalImage(params: {
  organizationId: string;
  reporterId: string;
  title: string;
  description: string;
  category: string;
  locationId: string;
  assetId?: string | null;
  imageFile?: File | null;
}): Promise<Complaint> {
  const client = getSupabaseClient();
  let uploaded: UploadedStorageObject | null = null;

  if (params.imageFile) {
    uploaded = await uploadOrgImage({
      bucket: 'complaint-images',
      organizationId: params.organizationId,
      file: params.imageFile,
    });
  }

  const ruleSuggestion = suggestPriorityAndSafety({
    title: params.title,
    description: params.description,
    category: params.category,
  });

  try {
    const { data, error } = await client
      .from('complaints')
      .insert({
        ticket_code: '',
        organization_id: params.organizationId,
        reporter_id: params.reporterId,
        location_id: params.locationId,
        asset_id: params.assetId || null,
        title: params.title.trim(),
        description: params.description.trim(),
        category: params.category.trim(),
        priority: ruleSuggestion.suggestedPriority,
        status: 'Submitted',
        image_url: uploaded?.path ?? null,
        is_safety_flagged: ruleSuggestion.isSafetyFlagged,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to save fault report.');
    }

    return data as Complaint;
  } catch (err) {
    if (uploaded) {
      const cleanup = await removeStorageObjectSafely(uploaded);
      const baseMessage = getErrorMessage(err, 'Failed to submit complaint.');
      if (!cleanup.cleaned) {
        throw new Error(
          `${baseMessage} Uploaded photo cleanup note: ${cleanup.reason ?? 'orphaned file retained by storage policy.'}`
        );
      }
    }
    throw err;
  }
}

export async function assignComplaintTechnician(params: {
  complaintId: string;
  technicianId: string;
  priority?: ComplaintPriority;
  category?: string;
  note?: string;
}): Promise<Complaint> {
  const client = getSupabaseClient();
  const { data, error } = await client.rpc('assign_complaint_technician', {
    p_complaint_id: params.complaintId,
    p_technician_id: params.technicianId,
    p_priority: params.priority ?? null,
    p_category: params.category ?? null,
    p_note: params.note ?? null,
  });
  if (error || !data) {
    throw new Error(error?.message || 'Unable to assign technician.');
  }
  return data as Complaint;
}

export async function transitionComplaintStatus(params: {
  complaintId: string;
  newStatus: ComplaintStatus;
  note?: string;
}): Promise<Complaint> {
  const client = getSupabaseClient();
  const { data, error } = await client.rpc('transition_complaint_status', {
    p_complaint_id: params.complaintId,
    p_new_status: params.newStatus,
    p_note: params.note ?? null,
  });
  if (error || !data) {
    throw new Error(error?.message || 'Unable to update complaint status.');
  }
  return data as Complaint;
}

export async function createWorkLogWithOptionalEvidence(params: {
  organizationId: string;
  complaintId: string;
  technicianId: string;
  diagnosis: string;
  workPerformed: string;
  partsUsed?: string;
  downtimeMinutes?: number | null;
  repairCost?: number | null;
  isCostEstimated?: boolean;
  evidenceFile?: File | null;
  markResolved?: boolean;
}): Promise<WorkLog> {
  const client = getSupabaseClient();
  let uploaded: UploadedStorageObject | null = null;

  if (params.evidenceFile) {
    uploaded = await uploadOrgImage({
      bucket: 'repair-evidence',
      organizationId: params.organizationId,
      file: params.evidenceFile,
    });
  }

  let savedWorkLog: WorkLog;

  try {
    const { data, error } = await client
      .from('work_logs')
      .insert({
        complaint_id: params.complaintId,
        technician_id: params.technicianId,
        diagnosis: params.diagnosis.trim(),
        work_performed: params.workPerformed.trim(),
        parts_used: params.partsUsed?.trim() || null,
        downtime_minutes: params.downtimeMinutes ?? null,
        repair_cost: params.repairCost ?? null,
        is_cost_estimated: Boolean(params.isCostEstimated),
        evidence_url: uploaded?.path ?? null,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to save work log.');
    }
    savedWorkLog = data as WorkLog;
  } catch (err) {
    if (uploaded) {
      const cleanup = await removeStorageObjectSafely(uploaded);
      const baseMessage = getErrorMessage(err, 'Failed to save work log.');
      if (!cleanup.cleaned) {
        throw new Error(
          `${baseMessage} Evidence upload cleanup note: ${cleanup.reason ?? 'orphaned file retained by storage policy.'}`
        );
      }
    }
    throw err;
  }

  if (params.markResolved) {
    await transitionComplaintStatus({
      complaintId: params.complaintId,
      newStatus: 'Resolved — Awaiting Verification',
      note: params.workPerformed.trim(),
    });
  }

  return savedWorkLog;
}

export async function verifyComplaintRepair(params: {
  complaintId: string;
  result: VerificationResult;
  rating?: number | null;
  reason?: string;
}): Promise<Complaint> {
  const client = getSupabaseClient();
  const { data, error } = await client.rpc('verify_complaint_repair', {
    p_complaint_id: params.complaintId,
    p_result: params.result,
    p_rating: params.rating ?? null,
    p_reason: params.reason?.trim() || null,
  });
  if (error || !data) {
    throw new Error(error?.message || 'Unable to submit repair verification.');
  }
  return data as Complaint;
}

export function useOrgComplaints(profile: UserProfile | null) {
  return useQuery({
    queryKey: ['complaints', profile?.organization_id, profile?.id, profile?.role],
    enabled: Boolean(profile && isSupabaseConfigured && supabase),
    queryFn: () => fetchOrgComplaints(profile!),
  });
}

export function useComplaintDetail(complaintId: string | undefined) {
  return useQuery({
    queryKey: ['complaint', complaintId],
    enabled: Boolean(complaintId && isSupabaseConfigured && supabase),
    queryFn: () => fetchComplaintDetail(complaintId!),
  });
}

export function useOrgLocations(organizationId: string | undefined) {
  return useQuery({
    queryKey: ['locations', organizationId],
    enabled: Boolean(organizationId && isSupabaseConfigured && supabase),
    queryFn: () => fetchOrgLocations(organizationId!),
  });
}

export function useOrgAssets(organizationId: string | undefined) {
  return useQuery({
    queryKey: ['assets', organizationId],
    enabled: Boolean(organizationId && isSupabaseConfigured && supabase),
    queryFn: () => fetchOrgAssets(organizationId!),
  });
}

export function useOrgTechnicians(organizationId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['technicians', organizationId],
    enabled: Boolean(enabled && organizationId && isSupabaseConfigured && supabase),
    queryFn: () => fetchOrgTechnicians(organizationId!),
  });
}

export function useOrgAssetComplaints(organizationId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['asset-complaints', organizationId],
    enabled: Boolean(enabled && organizationId && isSupabaseConfigured && supabase),
    queryFn: () => fetchOrgAssetComplaints(organizationId!),
  });
}

export function useComplaintHistory(complaintIds: string[]) {
  const uniqueIds = Array.from(new Set(complaintIds)).sort();
  return useQuery({
    queryKey: ['complaint-history', uniqueIds],
    enabled: uniqueIds.length > 0 && isSupabaseConfigured && Boolean(supabase),
    queryFn: () => fetchComplaintHistory(uniqueIds),
  });
}
