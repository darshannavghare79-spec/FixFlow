import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PriorityBadge, SafetyFlagBadge, StatusBadge } from '@/components/shared/Badges';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { useAuth } from '@/features/auth/AuthContext';
import { useOrgComplaints, type ComplaintWithRelations } from '@/features/complaints/api';
import type { ComplaintPriority } from '@/types/database';
import { isComplaintOverdue } from '@/utils/dashboardMetrics';
import { formatDateShort, formatRelativeTime, getErrorMessage } from '@/utils/formatters';

type StatusFilterKey =
  | 'all'
  | 'open'
  | 'assigned'
  | 'progress'
  | 'parts'
  | 'resolved'
  | 'overdue';

const PRIORITY_OPTIONS: Array<'ALL' | ComplaintPriority> = [
  'ALL',
  'Critical',
  'High',
  'Medium',
  'Low',
];

function matchesStatusTab(complaint: ComplaintWithRelations, tab: StatusFilterKey): boolean {
  switch (tab) {
    case 'all':
      return true;
    case 'open':
      return (
        complaint.status === 'Submitted' ||
        complaint.status === 'Under Review' ||
        complaint.status === 'Reopened'
      );
    case 'assigned':
      return complaint.status === 'Assigned';
    case 'progress':
      return complaint.status === 'In Progress';
    case 'parts':
      return complaint.status === 'Pending Parts';
    case 'resolved':
      return (
        complaint.status === 'Resolved — Awaiting Verification' ||
        complaint.status === 'Closed'
      );
    case 'overdue':
      return isComplaintOverdue(complaint);
  }
}

export function MyComplaintsPage() {
  const { profile } = useAuth();
  const [searchParams] = useSearchParams();
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('all');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | ComplaintPriority>('ALL');
  const [searchText, setSearchText] = useState(searchParams.get('q') ?? '');

  const complaintsQuery = useOrgComplaints(profile);

  const complaints = useMemo(() => {
    const rows = complaintsQuery.data ?? [];
    if (!profile) return [];
    return rows.filter((row) => row.reporter_id === profile.id);
  }, [complaintsQuery.data, profile]);

  const tabCounts = useMemo(() => {
    const counts: Record<StatusFilterKey, number> = {
      all: complaints.length,
      open: 0,
      assigned: 0,
      progress: 0,
      parts: 0,
      resolved: 0,
      overdue: 0,
    };
    for (const c of complaints) {
      if (matchesStatusTab(c, 'open')) counts.open += 1;
      if (matchesStatusTab(c, 'assigned')) counts.assigned += 1;
      if (matchesStatusTab(c, 'progress')) counts.progress += 1;
      if (matchesStatusTab(c, 'parts')) counts.parts += 1;
      if (matchesStatusTab(c, 'resolved')) counts.resolved += 1;
      if (matchesStatusTab(c, 'overdue')) counts.overdue += 1;
    }
    return counts;
  }, [complaints]);

  const filteredComplaints = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return complaints.filter((c) => {
      if (!matchesStatusTab(c, statusFilter)) return false;
      if (priorityFilter !== 'ALL' && c.priority !== priorityFilter) return false;
      if (!q) return true;
      const haystack = [
        c.ticket_code,
        c.title,
        c.category,
        c.location?.name ?? '',
        c.asset?.asset_code ?? '',
        c.asset?.name ?? '',
        c.assigned_technician?.name ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [complaints, statusFilter, priorityFilter, searchText]);

  if (!profile) return null;

  const tabs: Array<{ key: StatusFilterKey; label: string }> = [
    { key: 'all', label: `All (${tabCounts.all})` },
    { key: 'open', label: `Open (${tabCounts.open})` },
    { key: 'assigned', label: `Assigned (${tabCounts.assigned})` },
    { key: 'progress', label: `In Progress (${tabCounts.progress})` },
    { key: 'parts', label: `Pending Parts (${tabCounts.parts})` },
    { key: 'resolved', label: `Resolved (${tabCounts.resolved})` },
    { key: 'overdue', label: `Overdue (${tabCounts.overdue})` },
  ];

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-primary">
            My Reported Complaints
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Track open issues, check technician progress, or review past repairs.
          </p>
        </div>
        <Link
          to="/report"
          className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-accent text-on-accent font-label text-label-lg shadow-sm hover:bg-light-secondary transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            add_circle
          </span>
          <span>Report a Problem</span>
        </Link>
      </div>

      {/* Search + Priority Filter Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
        <div
          className="flex flex-wrap items-center gap-gutter-sm"
          role="tablist"
          aria-label="Filter complaints by status"
        >
          {tabs.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.key)}
                className={`px-gutter-md py-gutter-sm rounded-full font-label text-label-md transition-colors duration-state-change ${
                  active
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant hover:bg-light-surface-container-low'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
          <label className="relative flex items-center">
            <span className="sr-only">Filter complaints by keyword</span>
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
              placeholder="Filter by ID, room, or issue..."
              className="w-64 min-h-[40px] pl-10 pr-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
            />
          </label>

          <label className="flex items-center gap-gutter-xs">
            <span className="sr-only">Filter by priority</span>
            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | ComplaintPriority)}
              className="min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
            >
              {PRIORITY_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p === 'ALL' ? 'All Priorities' : `${p} Priority`}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Data Table / States */}
      {complaintsQuery.isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : complaintsQuery.isError ? (
        <ErrorBanner
          title="Could not load your complaints"
          message={getErrorMessage(complaintsQuery.error)}
          onRetry={() => void complaintsQuery.refetch()}
        />
      ) : filteredComplaints.length === 0 ? (
        <EmptyState
          icon="assignment"
          title={
            complaints.length === 0
              ? 'No maintenance complaints submitted yet'
              : 'No complaints match your filters'
          }
          description={
            complaints.length === 0
              ? 'When you spot a broken light, AC issue, or equipment fault, report it here and track every repair step.'
              : 'Try clearing your search keyword, priority filter, or status tab.'
          }
          action={
            complaints.length === 0 ? (
              <Link
                to="/report"
                className="inline-flex items-center gap-gutter-xs min-h-[40px] px-gutter-md py-gutter-xs rounded bg-accent text-on-accent font-label text-label-md hover:bg-light-secondary transition-colors"
              >
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                  add_circle
                </span>
                <span>Report a Problem</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setPriorityFilter('ALL');
                  setSearchText('');
                }}
                className="inline-flex items-center min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest text-light-primary border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low"
              >
                Reset Filters
              </button>
            )
          }
        />
      ) : (
        <div className="w-full overflow-x-auto rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm">
          <table className="w-full min-w-[780px] text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant/60">
              <tr>
                <th
                  scope="col"
                  className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap"
                >
                  Issue ID
                </th>
                <th
                  scope="col"
                  className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap"
                >
                  Problem &amp; Location
                </th>
                <th
                  scope="col"
                  className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap"
                >
                  Priority
                </th>
                <th
                  scope="col"
                  className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap"
                >
                  Assigned Technician
                </th>
                <th
                  scope="col"
                  className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap"
                >
                  Status
                </th>
                <th
                  scope="col"
                  className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap"
                >
                  Submitted
                </th>
                <th
                  scope="col"
                  className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap"
                >
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/40">
              {filteredComplaints.map((complaint) => {
                const overdue = isComplaintOverdue(complaint);
                const awaitingConfirmation =
                  complaint.status === 'Resolved — Awaiting Verification';

                return (
                  <tr
                    key={complaint.id}
                    className="hover:bg-light-surface-container-low/60 transition-colors duration-state-change"
                  >
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                      {complaint.ticket_code}
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <div className="flex flex-col gap-gutter-xs">
                        <div className="flex flex-wrap items-center gap-gutter-xs">
                          <Link
                            to={`/complaints/${complaint.id}`}
                            className="font-label text-label-lg text-light-on-surface hover:text-accent hover:underline"
                          >
                            {complaint.title}
                          </Link>
                          {complaint.is_safety_flagged && <SafetyFlagBadge />}
                        </div>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {complaint.location?.name ?? 'Location unspecified'}
                          {complaint.asset ? ` • ${complaint.asset.asset_code}` : ''}
                        </span>
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <PriorityBadge priority={complaint.priority} />
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                      {complaint.assigned_technician ? (
                        complaint.assigned_technician.name
                      ) : (
                        <span className="text-light-on-surface-variant">Pending review</span>
                      )}
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <div className="flex flex-wrap items-center gap-gutter-xs">
                        <StatusBadge status={complaint.status} />
                        {overdue && (
                          <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm">
                            Overdue
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                      <div className="flex flex-col">
                        <span>{formatDateShort(complaint.created_at)}</span>
                        <span className="text-light-outline">
                          Updated {formatRelativeTime(complaint.updated_at)}
                        </span>
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-md text-right whitespace-nowrap">
                      <Link
                        to={`/complaints/${complaint.id}`}
                        className="font-label text-label-md text-accent hover:underline"
                      >
                        {awaitingConfirmation ? 'Confirm' : 'View'}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
