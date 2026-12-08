import type {
  Asset,
  Complaint,
  ComplaintPriority,
  LocationRecord,
} from '@/types/database';
import type {
  ComplaintWithRelations,
  StatusHistoryWithActor,
  VerificationWithActor,
  WorkLogWithTechnician,
} from '@/features/complaints/api';

export type RecurringSeverity = 'Critical' | 'High' | 'Medium' | 'Low';

export interface RecurringFaultCluster {
  key: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  assetStatus: Asset['status'];
  locationId: string;
  locationName: string;
  category: string;
  occurrenceCount: number;
  windowDays: number;
  frequencyLabel: string;
  averageIntervalDays: number;
  lastReportedAt: string;
  firstReportedAt: string;
  currentStatusSummary: string;
  hasOpenComplaints: boolean;
  reopenedCount: number;
  verifiedRepairCount: number;
  hasSafetyFlag: boolean;
  highestPriority: ComplaintPriority;
  severity: RecurringSeverity;
  needsPreventiveMaintenance: boolean;
  flagExplanation: string;
  preventiveRecommendation: string;
  preventiveRecommendations: string[];
  complaints: ComplaintWithRelations[];
}

const PRIORITY_RANK: Record<ComplaintPriority, number> = {
  Critical: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

const CATEGORY_GUIDANCE: Record<string, string> = {
  'projectors & classroom it':
    'Inspect AV ports, lamp hours, thermal filters, and podium cable connections rather than repeating single-part swaps.',
  'ac, heating & ventilation':
    'Inspect condenser coils, refrigerant pressure, drain lines, and thermostat calibration.',
  'lights & electrical outlets':
    'Have a qualified electrician check circuit load, ballast or driver wear, and receptacle wiring.',
  'water, sinks & leaks':
    'Check supply valve seals, pressure regulators, and drain traps for slow leaks or worn gaskets.',
  'doors, desks & furniture':
    'Inspect hinges, anchor fasteners, and alignment for structural wear.',
  'safety & structural':
    'Arrange a documented safety inspection and qualified sign-off before returning equipment to service.',
};

function normalizeCategory(category: string): string {
  return category.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function computeFrequencyLabel(count: number, windowDays: number, averageIntervalDays: number): string {
  if (count === 1) return `${count} report in ${windowDays}d`;
  return `${count} reports in ${windowDays}d (~every ${averageIntervalDays}d)`;
}

function buildRecommendations(params: {
  category: string;
  complaints: ComplaintWithRelations[];
  reopenedCount: number;
  verifiedRepairCount: number;
  hasSafetyFlag: boolean;
  maintenanceIntervalDays: number | null | undefined;
  nextInspectionDate: string | null | undefined;
  workLogs: WorkLogWithTechnician[];
  nowMs: number;
}): string[] {
  const recommendations = [
    `Inspect the affected equipment: ${params.complaints.length} related complaints were reported for this asset and category.`,
  ];

  if (params.hasSafetyFlag) {
    recommendations.push(
      'Arrange a prompt human safety inspection because at least one related complaint is safety-flagged.'
    );
  }
  if (params.reopenedCount > 0) {
    recommendations.push(
      `Review the repair approach before closing again because ${params.reopenedCount} related complaint(s) have been reopened.`
    );
  }
  if (params.verifiedRepairCount > 0) {
    recommendations.push(
      `Check whether the same cause or component returned: ${params.verifiedRepairCount} related repair(s) were verified closed before another report.`
    );
  }

  const partCounts = new Map<string, number>();
  const partLabels = new Map<string, string>();
  for (const log of params.workLogs) {
    const part = log.parts_used?.trim();
    if (!part) continue;
    const key = part.toLocaleLowerCase();
    partCounts.set(key, (partCounts.get(key) ?? 0) + 1);
    partLabels.set(key, part);
  }
  for (const [key, count] of partCounts) {
    if (count > 1) {
      recommendations.push(
        `Inspect the previously replaced component (${partLabels.get(key)}): it appears in ${count} repair logs.`
      );
    }
  }

  if (params.workLogs.length > 0) {
    recommendations.push(
      `Compare the diagnosis and repair notes because ${params.workLogs.length} work log(s) are recorded for these related complaints.`
    );
  }

  const technicianCounts = new Map<string, { name: string; count: number }>();
  for (const log of params.workLogs) {
    const current = technicianCounts.get(log.technician_id);
    technicianCounts.set(log.technician_id, {
      name: log.technician?.name ?? 'the same technician',
      count: (current?.count ?? 0) + 1,
    });
  }
  for (const technician of technicianCounts.values()) {
    if (technician.count > 1) {
      recommendations.push(
        `Review repeated repair history from ${technician.name}: ${technician.count} work logs are linked to these complaints.`
      );
    }
  }

  recommendations.push(
    `Because the repeated complaints use the ${params.category} category, ${
      CATEGORY_GUIDANCE[normalizeCategory(params.category)] ??
      'review prior repair logs and inspect wear components during the next scheduled check.'
    }`
  );

  if (params.maintenanceIntervalDays === null) {
    recommendations.push(
      'No preventive interval is configured for this asset; consider setting an inspection schedule.'
    );
  } else if (
    params.nextInspectionDate &&
    Number.isFinite(new Date(params.nextInspectionDate).getTime()) &&
    new Date(params.nextInspectionDate).getTime() < params.nowMs
  ) {
    recommendations.push(
      `The scheduled inspection date (${params.nextInspectionDate}) has passed; arrange the overdue maintenance check.`
    );
  }

  return recommendations;
}

function classifySeverity(params: {
  count: number;
  averageIntervalDays: number;
  highestPriority: ComplaintPriority;
  hasSafetyFlag: boolean;
  reopenedCount: number;
  verifiedRepairCount: number;
}): RecurringSeverity {
  if (
    params.hasSafetyFlag ||
    params.highestPriority === 'Critical' ||
    params.reopenedCount >= 2 ||
    (params.count >= 5 && params.averageIntervalDays <= 7)
  ) {
    return 'Critical';
  }
  if (
    params.highestPriority === 'High' ||
    params.count >= 4 ||
    params.reopenedCount > 0 ||
    params.verifiedRepairCount >= 2
  ) {
    return 'High';
  }
  if (
    params.highestPriority === 'Medium' ||
    params.count >= 3 ||
    params.verifiedRepairCount > 0
  ) {
    return 'Medium';
  }
  return 'Low';
}

/**
 * Detects repeat faults using same-asset, same-category complaints in a rolling
 * window. Category matching is case-insensitive but intentionally not fuzzy.
 */
export function detectRecurringFaults(params: {
  complaints: ComplaintWithRelations[];
  assets?: Array<
    Pick<
      Asset,
      | 'id'
      | 'asset_code'
      | 'name'
      | 'status'
      | 'location_id'
      | 'maintenance_interval_days'
      | 'next_inspection_date'
    > & { location?: Pick<LocationRecord, 'id' | 'name'> | null }
  >;
  workLogs?: WorkLogWithTechnician[];
  statusHistory?: StatusHistoryWithActor[];
  verifications?: VerificationWithActor[];
  windowDays: number;
  minOccurrences?: number;
  nowMs?: number;
}): RecurringFaultCluster[] {
  const minOccurrences = Math.max(2, Math.floor(params.minOccurrences ?? 3));
  const nowMs = params.nowMs ?? Date.now();
  const windowDays = Math.max(1, Math.floor(params.windowDays));
  const cutoffMs = nowMs - windowDays * 86_400_000;
  const assetLookup = new Map((params.assets ?? []).map((asset) => [asset.id, asset]));

  const uniqueComplaints = new Map<string, ComplaintWithRelations>();
  for (const complaint of params.complaints) {
    if (!complaint.asset_id) continue;
    const createdMs = new Date(complaint.created_at).getTime();
    if (!Number.isFinite(createdMs) || createdMs < cutoffMs || createdMs > nowMs) continue;

    const existing = uniqueComplaints.get(complaint.id);
    if (
      !existing ||
      new Date(complaint.updated_at).getTime() > new Date(existing.updated_at).getTime()
    ) {
      uniqueComplaints.set(complaint.id, complaint);
    }
  }

  const groups = new Map<string, ComplaintWithRelations[]>();
  for (const complaint of uniqueComplaints.values()) {
    const categoryKey = normalizeCategory(complaint.category);
    const key = `${complaint.asset_id}::${categoryKey}`;
    const group = groups.get(key) ?? [];
    group.push(complaint);
    groups.set(key, group);
  }

  const reopenedComplaintIds = new Set(
    (params.statusHistory ?? [])
      .filter((entry) => entry.new_status === 'Reopened')
      .map((entry) => entry.complaint_id)
  );

  const clusters: RecurringFaultCluster[] = [];
  for (const [key, group] of groups) {
    if (group.length < minOccurrences) continue;

    const sorted = [...group].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    const latest = sorted[0];
    const earliest = sorted[sorted.length - 1];
    const firstMs = new Date(earliest.created_at).getTime();
    const lastMs = new Date(latest.created_at).getTime();
    const averageIntervalDays =
      sorted.length < 2
        ? 0
        : Math.max(1, Math.round((lastMs - firstMs) / 86_400_000 / (sorted.length - 1)));
    const complaintIds = new Set(sorted.map((complaint) => complaint.id));
    const historyLogs = (params.workLogs ?? []).filter((log) =>
      complaintIds.has(log.complaint_id)
    );
    const historyVerifications = (params.verifications ?? []).filter((verification) =>
      complaintIds.has(verification.complaint_id)
    );
    const assetId = latest.asset_id!;
    const assetMeta = assetLookup.get(assetId);
    const assetCode = assetMeta?.asset_code ?? latest.asset?.asset_code ?? 'Unknown';
    const assetName = assetMeta?.name ?? latest.asset?.name ?? 'Linked Equipment';
    const assetStatus = assetMeta?.status ?? latest.asset?.status ?? 'Active';
    const locationId = assetMeta?.location_id ?? latest.location_id;
    const locationName =
      assetMeta?.location?.name ?? latest.location?.name ?? 'Location unspecified';
    const hasSafetyFlag = sorted.some((complaint) => complaint.is_safety_flagged);
    const reopenedCount = new Set([
      ...sorted.filter((complaint) => complaint.status === 'Reopened').map((complaint) => complaint.id),
      ...sorted
        .filter((complaint) => reopenedComplaintIds.has(complaint.id))
        .map((complaint) => complaint.id),
    ]).size;
    const openComplaints = sorted.filter((complaint) => complaint.status !== 'Closed');
    const verifiedAtByComplaint = new Map<string, number>();
    for (const verification of historyVerifications) {
      if (verification.result !== 'Verified') continue;
      const verifiedAt = new Date(verification.created_at).getTime();
      const existing = verifiedAtByComplaint.get(verification.complaint_id) ?? 0;
      if (Number.isFinite(verifiedAt) && verifiedAt > existing) {
        verifiedAtByComplaint.set(verification.complaint_id, verifiedAt);
      }
    }
    const verifiedRepairCount = sorted.filter((complaint) => {
      const nextComplaint = sorted.find(
        (candidate) =>
          new Date(candidate.created_at).getTime() >
          new Date(complaint.created_at).getTime()
      );
      if (!nextComplaint) return false;
      const closedAt = complaint.closed_at
        ? new Date(complaint.closed_at).getTime()
        : verifiedAtByComplaint.get(complaint.id);
      return (
        closedAt !== undefined &&
        Number.isFinite(closedAt) &&
        closedAt < new Date(nextComplaint.created_at).getTime()
      );
    }).length;

    let highestPriority: ComplaintPriority = 'Low';
    for (const complaint of sorted) {
      if (PRIORITY_RANK[complaint.priority] > PRIORITY_RANK[highestPriority]) {
        highestPriority = complaint.priority;
      }
    }
    const severity = classifySeverity({
      count: sorted.length,
      averageIntervalDays,
      highestPriority,
      hasSafetyFlag,
      reopenedCount,
      verifiedRepairCount,
    });
    const needsPreventiveMaintenance =
      hasSafetyFlag ||
      reopenedCount > 0 ||
      verifiedRepairCount > 0 ||
      (Boolean(assetMeta?.next_inspection_date) &&
        new Date(assetMeta!.next_inspection_date!).getTime() < nowMs);
    const currentStatusSummary =
      openComplaints.length > 0
        ? `${openComplaints.length} open (latest: ${latest.status})`
        : `All ${sorted.length} closed (latest: ${latest.status})`;
    const signals = [
      `${sorted.length} ${latest.category} reports for ${assetCode} in the last ${windowDays} days`,
    ];
    if (averageIntervalDays > 0) signals.push(`about ${averageIntervalDays} days between reports`);
    if (hasSafetyFlag) signals.push('includes a safety-flagged report');
    if (highestPriority !== 'Low') signals.push(`highest priority ${highestPriority}`);
    if (reopenedCount > 0) signals.push(`${reopenedCount} currently reopened`);
    if (verifiedRepairCount > 0) signals.push(`${verifiedRepairCount} previously verified repairs`);
    const flagExplanation = `Classified ${severity} because ${signals.join('; ')}. This is a repeat-failure signal for human review, not a confirmed root cause.`;
    const preventiveRecommendations = buildRecommendations({
      category: latest.category,
      complaints: sorted,
      reopenedCount,
      verifiedRepairCount,
      hasSafetyFlag,
      maintenanceIntervalDays: assetMeta?.maintenance_interval_days,
      nextInspectionDate: assetMeta?.next_inspection_date,
      workLogs: historyLogs,
      nowMs,
    });

    clusters.push({
      key,
      assetId,
      assetCode,
      assetName,
      assetStatus,
      locationId,
      locationName,
      category: latest.category,
      occurrenceCount: sorted.length,
      windowDays,
      frequencyLabel: computeFrequencyLabel(sorted.length, windowDays, averageIntervalDays),
      averageIntervalDays,
      lastReportedAt: latest.created_at,
      firstReportedAt: earliest.created_at,
      currentStatusSummary,
      hasOpenComplaints: openComplaints.length > 0,
      reopenedCount,
      verifiedRepairCount,
      hasSafetyFlag,
      highestPriority,
      severity,
      needsPreventiveMaintenance,
      flagExplanation,
      preventiveRecommendation: preventiveRecommendations.join(' '),
      preventiveRecommendations,
      complaints: sorted,
    });
  }

  const severityOrder: Record<RecurringSeverity, number> = {
    Critical: 4,
    High: 3,
    Medium: 2,
    Low: 1,
  };
  return clusters.sort((a, b) => {
    if (severityOrder[b.severity] !== severityOrder[a.severity]) {
      return severityOrder[b.severity] - severityOrder[a.severity];
    }
    if (b.occurrenceCount !== a.occurrenceCount) {
      return b.occurrenceCount - a.occurrenceCount;
    }
    return new Date(b.lastReportedAt).getTime() - new Date(a.lastReportedAt).getTime();
  });
}

export function getMatchingClusterForComplaint(
  complaint: Pick<Complaint, 'asset_id' | 'category'>,
  clusters: RecurringFaultCluster[]
): RecurringFaultCluster | null {
  if (!complaint.asset_id) return null;
  const categoryKey = normalizeCategory(complaint.category);
  return (
    clusters.find(
      (cluster) =>
        cluster.assetId === complaint.asset_id &&
        normalizeCategory(cluster.category) === categoryKey
    ) ?? null
  );
}

export function getRecurringNotificationDedupeKey(
  organizationId: string,
  assetId: string,
  category: string
): string {
  return `recurring:${organizationId}:${assetId}:${normalizeCategory(category)}`;
}
