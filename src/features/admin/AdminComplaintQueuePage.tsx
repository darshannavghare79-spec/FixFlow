import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PriorityBadge, SafetyFlagBadge, StatusBadge } from '@/components/shared/Badges';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { AssignTechnicianModal } from '@/features/admin/AssignTechnicianModal';
import { useAuth } from '@/features/auth/AuthContext';
import {
  useOrgComplaints,
  useOrgLocations,
  useOrgTechnicians,
  type ComplaintWithRelations,
} from '@/features/complaints/api';
import type { ComplaintPriority, ComplaintStatus } from '@/types/database';
import { computeComplaintKpis, isComplaintOverdue } from '@/utils/dashboardMetrics';
import { formatDateShort, formatRelativeTime, getErrorMessage } from '@/utils/formatters';

const ALL_STATUSES: ComplaintStatus[] = [
  'Submitted',
  'Under Review',
  'Assigned',
  'In Progress',
  'Pending Parts',
  'Resolved — Awaiting Verification',
  'Closed',
  'Reopened',
];

const ALL_PRIORITIES: ComplaintPriority[] = ['Critical', 'High', 'Medium', 'Low'];

type AssignmentFilter = 'ALL' | 'UNASSIGNED' | 'ASSIGNED';

export function AdminComplaintQueuePage() {
  const { profile } = useAuth();
  const [searchParams] = useSearchParams();

  const [searchText, setSearchText] = useState(searchParams.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ComplaintStatus>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | ComplaintPriority>('ALL');
  const [locationFilter, setLocationFilter] = useState<string>('ALL');
  const [assignmentFilter, setAssignmentFilter] = useState<AssignmentFilter>('ALL');
  const [onlySafety, setOnlySafety] = useState(false);
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [assigningComplaint, setAssigningComplaint] = useState<ComplaintWithRelations | null>(null);

  const complaintsQuery = useOrgComplaints(profile);
  const locationsQuery = useOrgLocations(profile?.organization_id);
  const techniciansQuery = useOrgTechnicians(
    profile?.organization_id,
    profile?.role === 'Admin'
  );

  const complaints = complaintsQuery.data ?? [];
  const locations = locationsQuery.data ?? [];
  const technicians = techniciansQuery.data ?? [];

  const kpis = useMemo(() => computeComplaintKpis(complaints), [complaints]);

  const filteredComplaints = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return complaints.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && c.priority !== priorityFilter) return false;
      if (locationFilter !== 'ALL' && c.location_id !== locationFilter) return false;
      if (assignmentFilter === 'UNASSIGNED' && c.assigned_technician_id !== null) return false;
      if (assignmentFilter === 'ASSIGNED' && c.assigned_technician_id === null) return false;
      if (onlySafety && !c.is_safety_flagged) return false;
      if (onlyOverdue && !isComplaintOverdue(c)) return false;

      if (!q) return true;
      const haystack = [
        c.ticket_code,
        c.title,
        c.category,
        c.reporter?.name ?? '',
        c.location?.name ?? '',
        c.asset?.asset_code ?? '',
        c.asset?.name ?? '',
        c.assigned_technician?.name ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [
    complaints,
    searchText,
    statusFilter,
    priorityFilter,
    locationFilter,
    assignmentFilter,
    onlySafety,
    onlyOverdue,
  ]);

  if (!profile) return null;

  const resetFilters = () => {
    setSearchText('');
    setStatusFilter('ALL');
    setPriorityFilter('ALL');
    setLocationFilter('ALL');
    setAssignmentFilter('ALL');
    setOnlySafety(false);
    setOnlyOverdue(false);
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-primary">
            Admin Complaint Queue
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Triage organization faults, review safety flags, and assign skilled technicians.
          </p>
        </div>
        <Link
          to="/report"
          className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-accent text-on-accent font-label text-label-lg shadow-sm hover:bg-light-secondary transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            add_circle
          </span>
          <span>New Report</span>
        </Link>
      </div>

      {/* Live KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-gutter-md">
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md shadow-sm flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">Open Queue</span>
          <span className="font-display text-headline-lg text-light-primary tabular-nums">
            {complaintsQuery.isLoading ? '—' : kpis.open}
          </span>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md shadow-sm flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">Unassigned</span>
          <span className="font-display text-headline-lg text-accent tabular-nums">
            {complaintsQuery.isLoading ? '—' : kpis.unassigned}
          </span>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md shadow-sm flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">In Progress</span>
          <span className="font-display text-headline-lg text-warning tabular-nums">
            {complaintsQuery.isLoading ? '—' : kpis.inProgress + kpis.pendingParts}
          </span>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md shadow-sm flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">Safety Flagged</span>
          <span className="font-display text-headline-lg text-light-error tabular-nums">
            {complaintsQuery.isLoading ? '—' : kpis.safetyFlagged}
          </span>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md shadow-sm flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">Overdue</span>
          <span className="font-display text-headline-lg text-light-error tabular-nums">
            {complaintsQuery.isLoading ? '—' : kpis.overdue}
          </span>
        </article>
      </div>

      {/* Filter Bar */}
      <section
        aria-label="Complaint filters"
        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md shadow-sm flex flex-col gap-gutter-md"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-sm">
          <label className="relative flex items-center sm:col-span-2 lg:col-span-1">
            <span className="sr-only">Search by ticket ID or title</span>
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-headline-md text-light-on-surface-variant absolute left-3 pointer-events-none"
            >
              search
            </span>
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search #FF ID or title..."
              className="w-full min-h-[40px] pl-10 pr-gutter-md py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:bg-light-surface-container-lowest focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
            />
          </label>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ComplaintStatus)}
            className="min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            {ALL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | ComplaintPriority)}
            className="min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
          >
            <option value="ALL">All Priorities</option>
            {ALL_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by location"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
          >
            <option value="ALL">All Locations</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by assignment"
            value={assignmentFilter}
            onChange={(e) => setAssignmentFilter(e.target.value as AssignmentFilter)}
            className="min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
          >
            <option value="ALL">All Assignments</option>
            <option value="UNASSIGNED">Unassigned Only</option>
            <option value="ASSIGNED">Assigned Only</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              aria-pressed={onlySafety}
              onClick={() => setOnlySafety((prev) => !prev)}
              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full font-label text-label-md border transition-colors ${
                onlySafety
                  ? 'bg-light-error-container text-light-on-error-container border-light-error/40'
                  : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant'
              }`}
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                health_and_safety
              </span>
              <span>Safety Flagged ({kpis.safetyFlagged})</span>
            </button>

            <button
              type="button"
              aria-pressed={onlyOverdue}
              onClick={() => setOnlyOverdue((prev) => !prev)}
              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full font-label text-label-md border transition-colors ${
                onlyOverdue
                  ? 'bg-light-error-container text-light-on-error-container border-light-error/40'
                  : 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant'
              }`}
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                schedule
              </span>
              <span>Overdue ({kpis.overdue})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="font-label text-label-md text-accent hover:underline"
          >
            Reset Filters
          </button>
        </div>
      </section>

      {/* Queue Table / States */}
      {complaintsQuery.isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : complaintsQuery.isError ? (
        <ErrorBanner
          title="Unable to load organization complaint queue"
          message={getErrorMessage(complaintsQuery.error)}
          onRetry={() => void complaintsQuery.refetch()}
        />
      ) : filteredComplaints.length === 0 ? (
        <EmptyState
          icon="inbox"
          title={
            complaints.length === 0
              ? 'No complaints submitted in your organization yet'
              : 'No complaints match your selected filters'
          }
          description={
            complaints.length === 0
              ? 'Submitted maintenance issues will appear here for triage and technician assignment.'
              : 'Try clearing one or more filters to view other complaints.'
          }
          action={
            complaints.length > 0 ? (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest text-light-primary border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low"
              >
                Clear Filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="w-full overflow-x-auto rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm">
          <table className="w-full min-w-[960px] text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant/60">
              <tr>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Ticket
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Issue, Location &amp; Asset
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Reporter
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Priority
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Status
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Technician
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/40">
              {filteredComplaints.map((c) => {
                const overdue = isComplaintOverdue(c);
                const highlightAlert = c.is_safety_flagged || overdue;

                return (
                  <tr
                    key={c.id}
                    className={`transition-colors duration-state-change hover:bg-light-surface-container-low/70 ${
                      highlightAlert ? 'bg-light-error-container/15' : ''
                    }`}
                  >
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                      <div className="flex flex-col gap-gutter-xs">
                        <span>{c.ticket_code}</span>
                        <span className="font-body text-body-sm text-light-outline">
                          {formatDateShort(c.created_at)}
                        </span>
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <div className="flex flex-col gap-gutter-xs">
                        <div className="flex flex-wrap items-center gap-gutter-xs">
                          <Link
                            to={`/complaints/${c.id}`}
                            className="font-label text-label-lg text-light-on-surface hover:text-accent hover:underline"
                          >
                            {c.title}
                          </Link>
                          {c.is_safety_flagged && <SafetyFlagBadge />}
                          {overdue && (
                            <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm">
                              Overdue
                            </span>
                          )}
                        </div>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {c.location?.name ?? 'Location unspecified'}
                          {c.asset ? ` • ${c.asset.name} (${c.asset.asset_code})` : ''}
                        </span>
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                      <div className="flex flex-col">
                        <span>{c.reporter?.name ?? 'Member'}</span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          Updated {formatRelativeTime(c.updated_at)}
                        </span>
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <PriorityBadge priority={c.priority} />
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                      {c.assigned_technician ? (
                        c.assigned_technician.name
                      ) : (
                        <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm">
                          Unassigned
                        </span>
                      )}
                    </td>
                    <td className="px-gutter-md py-gutter-md text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-gutter-sm">
                        {c.status !== 'Closed' && (
                          <button
                            type="button"
                            onClick={() => setAssigningComplaint(c)}
                            className="inline-flex items-center gap-gutter-xs min-h-[34px] px-gutter-sm py-gutter-xs rounded bg-accent-container text-on-accent-container font-label text-label-sm hover:bg-accent hover:text-on-accent transition-colors duration-state-change"
                          >
                            {c.assigned_technician ? 'Reassign' : 'Assign'}
                          </button>
                        )}
                        <Link
                          to={`/complaints/${c.id}`}
                          className="font-label text-label-md text-accent hover:underline"
                        >
                          Manage
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {assigningComplaint && (
        <AssignTechnicianModal
          complaint={assigningComplaint}
          technicians={technicians}
          allComplaints={complaints}
          onClose={() => setAssigningComplaint(null)}
        />
      )}
    </div>
  );
}
