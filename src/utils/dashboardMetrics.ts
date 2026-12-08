import type { Complaint, ComplaintStatus, UserProfile } from '@/types/database';

export interface DashboardComplaintKpis {
  total: number;
  open: number;
  unassigned: number;
  inProgress: number;
  pendingParts: number;
  awaitingVerification: number;
  closed: number;
  reopened: number;
  overdue: number;
  safetyFlagged: number;
}

const ACTIVE_STATUSES = new Set<ComplaintStatus>([
  'Submitted',
  'Under Review',
  'Assigned',
  'In Progress',
  'Pending Parts',
  'Reopened',
]);

export function isComplaintOverdue(
  complaint: Pick<Complaint, 'due_at' | 'status'>,
  nowMs = Date.now()
): boolean {
  if (!complaint.due_at) return false;
  if (
    complaint.status === 'Closed' ||
    complaint.status === 'Resolved — Awaiting Verification'
  ) {
    return false;
  }
  const dueMs = new Date(complaint.due_at).getTime();
  return Number.isFinite(dueMs) && dueMs < nowMs;
}

export function isComplaintActive(status: ComplaintStatus): boolean {
  return ACTIVE_STATUSES.has(status);
}

/**
 * Calculates live KPI metrics strictly from stored database complaint rows.
 */
export function computeComplaintKpis(
  complaints: Array<
    Pick<Complaint, 'status' | 'due_at' | 'assigned_technician_id' | 'is_safety_flagged'>
  >,
  nowMs = Date.now()
): DashboardComplaintKpis {
  const result: DashboardComplaintKpis = {
    total: complaints.length,
    open: 0,
    unassigned: 0,
    inProgress: 0,
    pendingParts: 0,
    awaitingVerification: 0,
    closed: 0,
    reopened: 0,
    overdue: 0,
    safetyFlagged: 0,
  };

  for (const c of complaints) {
    if (
      c.status === 'Submitted' ||
      c.status === 'Under Review' ||
      c.status === 'Assigned' ||
      c.status === 'Reopened'
    ) {
      result.open += 1;
    }
    if (!c.assigned_technician_id && c.status !== 'Closed') {
      result.unassigned += 1;
    }
    if (c.status === 'In Progress') {
      result.inProgress += 1;
    }
    if (c.status === 'Pending Parts') {
      result.pendingParts += 1;
    }
    if (c.status === 'Resolved — Awaiting Verification') {
      result.awaitingVerification += 1;
    }
    if (c.status === 'Closed') {
      result.closed += 1;
    }
    if (c.status === 'Reopened') {
      result.reopened += 1;
    }
    if (isComplaintOverdue(c, nowMs)) {
      result.overdue += 1;
    }
    if (c.is_safety_flagged && c.status !== 'Closed') {
      result.safetyFlagged += 1;
    }
  }

  return result;
}

export interface TechnicianWorkloadSummary {
  technicianId: string;
  activeCount: number;
  inProgressCount: number;
  pendingPartsCount: number;
}

export function computeTechnicianWorkloadMap(
  technicians: Pick<UserProfile, 'id'>[],
  complaints: Pick<Complaint, 'assigned_technician_id' | 'status'>[]
): Map<string, TechnicianWorkloadSummary> {
  const map = new Map<string, TechnicianWorkloadSummary>();
  for (const tech of technicians) {
    map.set(tech.id, {
      technicianId: tech.id,
      activeCount: 0,
      inProgressCount: 0,
      pendingPartsCount: 0,
    });
  }

  for (const c of complaints) {
    if (!c.assigned_technician_id || !isComplaintActive(c.status)) continue;
    const entry = map.get(c.assigned_technician_id);
    if (!entry) continue;
    entry.activeCount += 1;
    if (c.status === 'In Progress') entry.inProgressCount += 1;
    if (c.status === 'Pending Parts') entry.pendingPartsCount += 1;
  }

  return map;
}
