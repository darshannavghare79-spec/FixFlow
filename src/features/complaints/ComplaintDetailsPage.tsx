import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
  PriorityBadge,
  RecurringSeverityBadge,
  SafetyFlagBadge,
  StatusBadge,
} from '@/components/shared/Badges';
import { SignedStorageImage } from '@/components/shared/SignedStorageImage';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { AssignTechnicianModal } from '@/features/admin/AssignTechnicianModal';
import { linkComplaintToAsset } from '@/features/assets/api';
import { useAuth } from '@/features/auth/AuthContext';
import { VerificationPanel } from '@/features/complaints/VerificationPanel';
import {
  transitionComplaintStatus,
  useComplaintDetail,
  useOrgAssetComplaints,
  useOrgAssets,
  useOrgComplaints,
  useOrgTechnicians,
} from '@/features/complaints/api';
import { WorkLogForm } from '@/features/technician/WorkLogForm';
import type { ComplaintStatus } from '@/types/database';
import { isComplaintOverdue } from '@/utils/dashboardMetrics';
import {
  formatCurrency,
  formatDateShort,
  formatDateTime,
  formatDurationMinutes,
  getErrorMessage,
} from '@/utils/formatters';
import { detectRecurringFaults, getMatchingClusterForComplaint } from '@/utils/recurrence';

const ADMIN_TRANSITION_STATUSES: ComplaintStatus[] = [
  'Under Review',
  'In Progress',
  'Pending Parts',
  'Resolved — Awaiting Verification',
  'Reopened',
];

export function ComplaintDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { profile, organization } = useAuth();
  const queryClient = useQueryClient();

  const detailQuery = useComplaintDetail(id);
  const isAdmin = profile?.role === 'Admin';
  const isTechnician = profile?.role === 'Technician';
  const canSeeRecurrence =
    isAdmin || isTechnician || profile?.role === 'Management';
  const recurringWindowDays = organization?.recurring_window_days ?? 30;
  const recurringMinOccurrences = organization?.recurring_min_occurrences ?? 3;
  const isReporterOwner =
    profile?.role === 'Reporter' &&
    detailQuery.data?.complaint.reporter_id === profile.id;
  const orgComplaintsQuery = useOrgComplaints(isAdmin ? profile : null);
  const assetComplaintsQuery = useOrgAssetComplaints(
    profile?.organization_id,
    canSeeRecurrence
  );
  const techniciansQuery = useOrgTechnicians(profile?.organization_id, isAdmin);
  const orgAssetsQuery = useOrgAssets(isAdmin ? profile?.organization_id : undefined);

  const recurringClusters = useMemo(() => {
    if (!canSeeRecurrence) return [];
    return detectRecurringFaults({
      complaints: assetComplaintsQuery.data ?? [],
      windowDays: recurringWindowDays,
      minOccurrences: recurringMinOccurrences,
    });
  }, [canSeeRecurrence, assetComplaintsQuery.data, recurringMinOccurrences, recurringWindowDays]);

  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [nextStatus, setNextStatus] = useState<ComplaintStatus>('Under Review');
  const [statusNote, setStatusNote] = useState('');
  const [transitionError, setTransitionError] = useState<string | null>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isLinkingAsset, setIsLinkingAsset] = useState(false);

  if (!profile) return null;

  if (detailQuery.isLoading) {
    return (
      <div className="max-w-6xl w-full mx-auto flex flex-col gap-gutter-lg">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (detailQuery.isError) {
    return (
      <div className="max-w-6xl w-full mx-auto flex flex-col gap-gutter-lg">
        <ErrorBanner
          title="Unable to load complaint details"
          message={getErrorMessage(detailQuery.error)}
          onRetry={() => void detailQuery.refetch()}
        />
        <Link
          to={profile.role === 'Admin' ? '/admin/complaints' : '/my-complaints'}
          className="inline-flex w-fit items-center gap-gutter-xs font-label text-label-md text-accent hover:underline"
        >
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            arrow_back
          </span>
          <span>Back</span>
        </Link>
      </div>
    );
  }

  const bundle = detailQuery.data;
  if (!bundle) {
    return (
      <div className="max-w-6xl w-full mx-auto">
        <EmptyState
          icon="search_off"
          title="Complaint not found"
          description="This complaint does not exist or belongs to another organization."
        />
      </div>
    );
  }

  const { complaint, statusHistory, workLogs, verifications } = bundle;
  const overdue = isComplaintOverdue(complaint);
  const isAssignedTechnician =
    isTechnician && complaint.assigned_technician_id === profile.id;
  const matchingCluster = canSeeRecurrence
    ? getMatchingClusterForComplaint(complaint, recurringClusters)
    : null;
  const priorRecurringComplaints = matchingCluster
    ? matchingCluster.complaints.filter((item) => item.id !== complaint.id)
    : [];

  const availableAdminTransitions = ADMIN_TRANSITION_STATUSES.filter(
    (s) => s !== complaint.status
  );

  const handleStatusTransition = async (targetStatus: ComplaintStatus, note?: string) => {
    if (complaint.status === 'Closed' || isTransitioning) return;
    setIsTransitioning(true);
    setTransitionError(null);
    try {
      await transitionComplaintStatus({
        complaintId: complaint.id,
        newStatus: targetStatus,
        note: note?.trim() || undefined,
      });
      setStatusNote('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['complaint', complaint.id] }),
        queryClient.invalidateQueries({ queryKey: ['complaints'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['shell-counts'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-summary-counts'] }),
      ]);
    } catch (err) {
      setTransitionError(getErrorMessage(err, 'Unable to update complaint status.'));
    } finally {
      setIsTransitioning(false);
    }
  };

  const handleAdminAssetLink = async (nextAssetId: string) => {
    if (!isAdmin || complaint.status === 'Closed' || isLinkingAsset) return;
    setIsLinkingAsset(true);
    setTransitionError(null);
    try {
      await linkComplaintToAsset({
        complaintId: complaint.id,
        organizationId: profile.organization_id,
        assetId: nextAssetId || null,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['complaint', complaint.id] }),
        queryClient.invalidateQueries({ queryKey: ['complaints'] }),
        queryClient.invalidateQueries({ queryKey: ['asset-passport'] }),
      ]);
    } catch (err) {
      setTransitionError(getErrorMessage(err, 'Unable to update linked asset.'));
    } finally {
      setIsLinkingAsset(false);
    }
  };

  return (
    <div className="max-w-6xl w-full mx-auto flex flex-col gap-gutter-xl">
      {/* Header Summary Card (Stitch design/complaint_details/code.html) */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-wrap items-start justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
              {complaint.ticket_code}
            </span>
            <StatusBadge status={complaint.status} />
            <PriorityBadge priority={complaint.priority} />
            {complaint.is_safety_flagged && <SafetyFlagBadge />}
            {overdue && (
              <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm">
                Overdue
              </span>
            )}
          </div>
          <h1 className="font-headline text-headline-lg text-light-primary">{complaint.title}</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            {complaint.location?.name ?? 'Location unspecified'}
            {complaint.asset
              ? ` • ${complaint.asset.name} (${complaint.asset.asset_code})`
              : ''}
            {` • Reported ${formatDateShort(complaint.created_at)}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          {isAdmin && complaint.status !== 'Closed' && (
            <button
              type="button"
              onClick={() => setAssignModalOpen(true)}
              className="inline-flex items-center gap-gutter-xs min-h-[40px] px-gutter-md py-gutter-xs rounded bg-accent text-on-accent font-label text-label-md hover:bg-light-secondary transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                person_add
              </span>
              <span>{complaint.assigned_technician ? 'Reassign Technician' : 'Assign Technician'}</span>
            </button>
          )}
          {complaint.asset && (
            <Link
              to={`/assets/${complaint.asset.id}`}
              className="inline-flex items-center gap-gutter-sm min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-low text-light-primary border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-headline-md text-accent" aria-hidden="true">
                qr_code_2
              </span>
              <span>View Equipment Passport</span>
            </Link>
          )}
        </div>
      </section>

      {matchingCluster && (
        <section
          role="region"
          aria-label="Recurring issue warning"
          className="rounded-md bg-warning-container/45 border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col gap-gutter-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-headline-md text-light-primary" aria-hidden="true">
                warning
              </span>
              <h2 className="font-title text-title-md text-light-primary">
                Recurring Issue Detected ({matchingCluster.occurrenceCount} similar reports in{' '}
                {matchingCluster.windowDays} days)
              </h2>
              <RecurringSeverityBadge severity={matchingCluster.severity} />
            </div>
            <Link
              to="/recurring-faults"
              className="font-label text-label-md text-accent hover:underline"
            >
              View Recurring Faults
            </Link>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {matchingCluster.flagExplanation} {matchingCluster.preventiveRecommendation}
          </p>
          {priorRecurringComplaints.length > 0 && (
            <div className="flex flex-wrap items-center gap-gutter-xs pt-gutter-xs">
              <span className="font-label text-label-sm text-light-primary">
                Related {matchingCluster.category} reports:
              </span>
              {priorRecurringComplaints.map((prior) => (
                <Link
                  key={prior.id}
                  to={`/complaints/${prior.id}`}
                  className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant/60 font-mono-code text-label-sm text-accent hover:underline"
                >
                  <span>{prior.ticket_code}</span>
                  <span className="text-light-on-surface-variant">
                    ({formatDateShort(prior.created_at)})
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Left 7 Columns: Issue Details + Timeline + Repair Evidence */}
        <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
          {/* Reported Problem Details & Photo */}
          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-title text-title-md text-light-primary">Reported Issue</h2>
              <span className="font-label text-label-sm text-light-on-surface-variant">
                {complaint.category}
              </span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant whitespace-pre-line">
              {complaint.description || 'No additional description was provided.'}
            </p>
            {complaint.image_url && (
              <div className="flex flex-col gap-gutter-xs pt-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">
                  Uploaded Photo
                </span>
                <SignedStorageImage
                  bucket="complaint-images"
                  path={complaint.image_url}
                  alt={`Photo for ${complaint.ticket_code}`}
                />
              </div>
            )}
          </section>

          {/* Complaint Status Timeline */}
          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md text-light-primary">
              Complaint Status Timeline
            </h2>
            {statusHistory.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                No status updates recorded yet.
              </p>
            ) : (
              <ol className="flex flex-col gap-gutter-md">
                {statusHistory.map((entry) => {
                  const isReopened = entry.new_status === 'Reopened';
                  return (
                    <li key={entry.id} className="flex items-start gap-gutter-md">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                          isReopened
                            ? 'bg-light-error-container text-light-on-error-container'
                            : 'bg-success-container text-on-success-container'
                        }`}
                      >
                        <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                          {isReopened ? 'replay' : 'check'}
                        </span>
                      </span>
                      <div className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-lg text-light-on-surface">
                          {entry.new_status}
                          {entry.actor?.name ? ` • ${entry.actor.name}` : ''}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          {formatDateTime(entry.created_at)}
                          {entry.note ? ` • ${entry.note}` : ''}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          {/* Repair Summary & Evidence */}
          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md text-light-primary">
              Repair Summary &amp; Evidence
            </h2>
            {workLogs.length === 0 ? (
              <p className="font-body text-body-md text-light-on-surface-variant">
                No technician work logs have been recorded for this issue yet.
              </p>
            ) : (
              <div className="flex flex-col gap-gutter-lg">
                {workLogs.map((log) => (
                  <article
                    key={log.id}
                    className="rounded bg-light-surface-container-low/60 border border-light-outline-variant/50 p-gutter-md flex flex-col gap-gutter-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                      <span className="font-label text-label-md text-light-primary">
                        {log.technician?.name ?? 'Assigned Technician'}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        {formatDateTime(log.created_at)}
                      </span>
                    </div>
                    <p className="font-body text-body-md text-light-on-surface">
                      <strong>Diagnosis:</strong> {log.diagnosis}
                    </p>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      <strong>Work performed:</strong> {log.work_performed}
                    </p>
                    {(log.parts_used ||
                      log.downtime_minutes !== null ||
                      log.repair_cost !== null) && (
                      <div className="flex flex-wrap gap-gutter-md pt-gutter-xs border-t border-light-outline-variant/40 font-body text-body-sm text-light-on-surface-variant">
                        {log.parts_used && <span>Parts: {log.parts_used}</span>}
                        {log.downtime_minutes !== null && (
                          <span>Downtime: {formatDurationMinutes(log.downtime_minutes)}</span>
                        )}
                        {log.repair_cost !== null && (
                          <span>
                            Cost: {formatCurrency(log.repair_cost)}
                            {log.is_cost_estimated ? ' (Estimated)' : ' (Recorded)'}
                          </span>
                        )}
                      </div>
                    )}
                    {log.evidence_url && (
                      <div className="pt-gutter-xs">
                        <SignedStorageImage
                          bucket="repair-evidence"
                          path={log.evidence_url}
                          alt={`Repair evidence for ${complaint.ticket_code}`}
                        />
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right 5 Columns: Role Controls, Assignment & Verification */}
        <aside className="lg:col-span-5 flex flex-col gap-gutter-lg">
          {(isAdmin || isReporterOwner) &&
            complaint.status === 'Resolved — Awaiting Verification' && (
              <VerificationPanel complaintId={complaint.id} />
            )}

          {isAssignedTechnician && complaint.status !== 'Closed' && (
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-accent">Technician Controls</span>
                <h2 className="font-title text-title-md text-light-primary">
                  Update Task &amp; Log Repair
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Update job progress or record repair notes and submit for verification.
                </p>
              </div>

              {transitionError && (
                <ErrorBanner title="Status update failed" message={transitionError} />
              )}

              <div className="flex flex-wrap gap-gutter-sm">
                {complaint.status !== 'In Progress' && (
                  <button
                    type="button"
                    disabled={isTransitioning}
                    onClick={() => void handleStatusTransition('In Progress')}
                    className="min-h-[38px] px-gutter-md py-gutter-xs rounded bg-warning-container text-on-warning-container font-label text-label-md hover:opacity-90 disabled:opacity-60"
                  >
                    Mark In Progress
                  </button>
                )}
                {complaint.status !== 'Pending Parts' && (
                  <button
                    type="button"
                    disabled={isTransitioning}
                    onClick={() => void handleStatusTransition('Pending Parts')}
                    className="min-h-[38px] px-gutter-md py-gutter-xs rounded bg-light-surface-container text-light-on-surface font-label text-label-md hover:bg-light-surface-container-high disabled:opacity-60"
                  >
                    Mark Pending Parts
                  </button>
                )}
              </div>

              <div className="pt-gutter-sm border-t border-light-outline-variant/40">
                <WorkLogForm
                  organizationId={profile.organization_id}
                  complaintId={complaint.id}
                  technicianId={profile.id}
                />
              </div>
            </section>
          )}

          {isAdmin && complaint.status !== 'Closed' && (
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-accent">Admin Controls</span>
                <h2 className="font-title text-title-md text-light-primary">
                  Update Complaint Status
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Every status change is recorded in the immutable activity timeline.
                </p>
              </div>

              {transitionError && (
                <ErrorBanner title="Status update failed" message={transitionError} />
              )}

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">New Status</span>
                <select
                  aria-label="New complaint status"
                  disabled={isTransitioning}
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as ComplaintStatus)}
                  className="min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
                >
                  {availableAdminTransitions.map((statusOption) => (
                    <option key={statusOption} value={statusOption}>
                      {statusOption}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">
                  Transition Note (Optional)
                </span>
                <input
                  type="text"
                  disabled={isTransitioning}
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Reason or triage note..."
                  className="min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
                />
              </label>

              <button
                type="button"
                disabled={isTransitioning}
                onClick={() => void handleStatusTransition(nextStatus, statusNote)}
                className="inline-flex items-center justify-center gap-gutter-xs min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md hover:opacity-90 transition-opacity disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                  sync_alt
                </span>
                <span>{isTransitioning ? 'Updating Status...' : 'Apply Status Transition'}</span>
              </button>

              <label className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant/40">
                <span className="font-label text-label-md text-light-on-surface">
                  Linked Equipment Asset
                </span>
                <select
                  aria-label="Linked equipment asset"
                  disabled={isLinkingAsset}
                  value={complaint.asset_id ?? ''}
                  onChange={(e) => void handleAdminAssetLink(e.target.value)}
                  className="min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
                >
                  <option value="">Not linked to equipment</option>
                  {(orgAssetsQuery.data ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.asset_code})
                    </option>
                  ))}
                </select>
              </label>
            </section>
          )}

          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md text-light-primary">Assignment &amp; Metadata</h2>
            <dl className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm py-gutter-xs border-b border-light-outline-variant/40">
                <dt className="font-label text-label-md text-light-on-surface-variant">Reporter</dt>
                <dd className="font-body text-body-md text-light-on-surface">
                  {complaint.reporter?.name ?? 'Organization Member'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-gutter-sm py-gutter-xs border-b border-light-outline-variant/40">
                <dt className="font-label text-label-md text-light-on-surface-variant">
                  Technician
                </dt>
                <dd className="font-body text-body-md text-light-on-surface">
                  {complaint.assigned_technician?.name ?? 'Pending assignment'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-gutter-sm py-gutter-xs border-b border-light-outline-variant/40">
                <dt className="font-label text-label-md text-light-on-surface-variant">
                  Last Updated
                </dt>
                <dd className="font-body text-body-md text-light-on-surface tabular-nums">
                  {formatDateTime(complaint.updated_at)}
                </dd>
              </div>
              {complaint.resolved_at && (
                <div className="flex items-center justify-between gap-gutter-sm py-gutter-xs border-b border-light-outline-variant/40">
                  <dt className="font-label text-label-md text-light-on-surface-variant">
                    Resolved At
                  </dt>
                  <dd className="font-body text-body-md text-light-on-surface tabular-nums">
                    {formatDateTime(complaint.resolved_at)}
                  </dd>
                </div>
              )}
              {complaint.closed_at && (
                <div className="flex items-center justify-between gap-gutter-sm py-gutter-xs">
                  <dt className="font-label text-label-md text-light-on-surface-variant">
                    Verified &amp; Closed
                  </dt>
                  <dd className="font-body text-body-md text-light-on-surface tabular-nums">
                    {formatDateTime(complaint.closed_at)}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md text-light-primary">Verification History</h2>
            {verifications.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {complaint.status === 'Resolved — Awaiting Verification'
                  ? 'Repair completed by technician and awaiting confirmation from the reporter or an administrator.'
                  : 'No verification records yet.'}
              </p>
            ) : (
              <ul className="flex flex-col gap-gutter-sm">
                {verifications.map((ver) => (
                  <li
                    key={ver.id}
                    className="rounded bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs"
                  >
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-label text-label-md text-light-primary">
                        {ver.result} {ver.verifier?.name ? `by ${ver.verifier.name}` : ''}
                      </span>
                      {ver.rating !== null && (
                        <span className="font-label text-label-sm text-warning">
                          {ver.rating}/5 ★
                        </span>
                      )}
                    </div>
                    {ver.reason && (
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {ver.reason}
                      </p>
                    )}
                    <span className="font-body text-body-sm text-light-outline tabular-nums">
                      {formatDateTime(ver.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {assignModalOpen && isAdmin && (
        <AssignTechnicianModal
          complaint={complaint}
          technicians={techniciansQuery.data ?? []}
          allComplaints={orgComplaintsQuery.data ?? [complaint]}
          onClose={() => setAssignModalOpen(false)}
        />
      )}
    </div>
  );
}
