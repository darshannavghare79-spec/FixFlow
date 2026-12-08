import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { PriorityBadge, SafetyFlagBadge, StatusBadge } from '@/components/shared/Badges';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { useAuth } from '@/features/auth/AuthContext';
import {
  transitionComplaintStatus,
  useOrgComplaints,
  type ComplaintWithRelations,
} from '@/features/complaints/api';
import { WorkLogForm } from '@/features/technician/WorkLogForm';
import type { ComplaintPriority, ComplaintStatus } from '@/types/database';
import { computeComplaintKpis, isComplaintOverdue } from '@/utils/dashboardMetrics';
import { formatDateShort, formatRelativeTime, getErrorMessage } from '@/utils/formatters';

type TechTabKey = 'all' | 'assigned' | 'progress' | 'parts' | 'verification' | 'closed';

const PRIORITY_OPTIONS: Array<'ALL' | ComplaintPriority> = [
  'ALL',
  'Critical',
  'High',
  'Medium',
  'Low',
];

function matchesTechTab(complaint: ComplaintWithRelations, tab: TechTabKey): boolean {
  switch (tab) {
    case 'all':
      return true;
    case 'assigned':
      return complaint.status === 'Assigned' || complaint.status === 'Reopened';
    case 'progress':
      return complaint.status === 'In Progress';
    case 'parts':
      return complaint.status === 'Pending Parts';
    case 'verification':
      return complaint.status === 'Resolved — Awaiting Verification';
    case 'closed':
      return complaint.status === 'Closed';
  }
}

export function TechnicianTasksPage() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const [tabFilter, setTabFilter] = useState<TechTabKey>('all');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | ComplaintPriority>('ALL');
  const [searchText, setSearchText] = useState(searchParams.get('q') ?? '');
  const [activeWorkLogTask, setActiveWorkLogTask] = useState<ComplaintWithRelations | null>(null);
  const [transitioningId, setTransitioningId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const complaintsQuery = useOrgComplaints(profile);

  const tasks = useMemo(() => {
    const rows = complaintsQuery.data ?? [];
    if (!profile) return [];
    // Defense-in-depth alongside RLS: show only tasks assigned to logged-in technician
    return rows.filter((row) => row.assigned_technician_id === profile.id);
  }, [complaintsQuery.data, profile]);

  const kpis = useMemo(() => computeComplaintKpis(tasks), [tasks]);

  const tabCounts = useMemo(() => {
    const counts: Record<TechTabKey, number> = {
      all: tasks.length,
      assigned: 0,
      progress: 0,
      parts: 0,
      verification: 0,
      closed: 0,
    };
    for (const t of tasks) {
      if (matchesTechTab(t, 'assigned')) counts.assigned += 1;
      if (matchesTechTab(t, 'progress')) counts.progress += 1;
      if (matchesTechTab(t, 'parts')) counts.parts += 1;
      if (matchesTechTab(t, 'verification')) counts.verification += 1;
      if (matchesTechTab(t, 'closed')) counts.closed += 1;
    }
    return counts;
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return tasks.filter((task) => {
      if (!matchesTechTab(task, tabFilter)) return false;
      if (priorityFilter !== 'ALL' && task.priority !== priorityFilter) return false;
      if (!q) return true;
      const haystack = [
        task.ticket_code,
        task.title,
        task.category,
        task.location?.name ?? '',
        task.asset?.asset_code ?? '',
        task.asset?.name ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [tasks, tabFilter, priorityFilter, searchText]);

  if (!profile) return null;

  const handleQuickStatus = async (task: ComplaintWithRelations, newStatus: ComplaintStatus) => {
    if (transitioningId) return;
    setActionError(null);
    setTransitioningId(task.id);
    try {
      await transitionComplaintStatus({
        complaintId: task.id,
        newStatus,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['complaints'] }),
        queryClient.invalidateQueries({ queryKey: ['complaint', task.id] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['shell-counts'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-summary-counts'] }),
      ]);
    } catch (err) {
      setActionError(getErrorMessage(err, 'Unable to update task status.'));
    } finally {
      setTransitioningId(null);
    }
  };

  const tabs: Array<{ key: TechTabKey; label: string }> = [
    { key: 'all', label: `All (${tabCounts.all})` },
    { key: 'assigned', label: `Assigned (${tabCounts.assigned})` },
    { key: 'progress', label: `In Progress (${tabCounts.progress})` },
    { key: 'parts', label: `Pending Parts (${tabCounts.parts})` },
    { key: 'verification', label: `Awaiting Verification (${tabCounts.verification})` },
    { key: 'closed', label: `Closed (${tabCounts.closed})` },
  ];

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-primary">
            Technician Task Board
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Manage repairs assigned to you, record work logs, and submit completed jobs for verification.
          </p>
        </div>
        <Link
          to="/qr-passport"
          className="inline-flex items-center justify-center gap-gutter-sm min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest text-light-primary border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low transition-colors"
        >
          <span className="material-symbols-outlined text-headline-md text-accent" aria-hidden="true">
            qr_code_scanner
          </span>
          <span>Equipment Passport</span>
        </Link>
      </div>

      {/* Live Task KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-gutter-md">
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md shadow-sm flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">To Start</span>
          <span className="font-display text-headline-lg text-accent tabular-nums">
            {complaintsQuery.isLoading ? '—' : tabCounts.assigned}
          </span>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md shadow-sm flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">In Progress</span>
          <span className="font-display text-headline-lg text-warning tabular-nums">
            {complaintsQuery.isLoading ? '—' : kpis.inProgress}
          </span>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md shadow-sm flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">Pending Parts</span>
          <span className="font-display text-headline-lg text-warning tabular-nums">
            {complaintsQuery.isLoading ? '—' : kpis.pendingParts}
          </span>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md shadow-sm flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Awaiting Verification
          </span>
          <span className="font-display text-headline-lg text-success tabular-nums">
            {complaintsQuery.isLoading ? '—' : kpis.awaitingVerification}
          </span>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md shadow-sm flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">Overdue</span>
          <span className="font-display text-headline-lg text-light-error tabular-nums">
            {complaintsQuery.isLoading ? '—' : kpis.overdue}
          </span>
        </article>
      </div>

      {actionError && <ErrorBanner title="Status update error" message={actionError} />}

      {/* Filter Tabs + Search + Priority */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
        <div
          className="flex flex-wrap items-center gap-gutter-sm"
          role="tablist"
          aria-label="Filter assigned tasks by status"
        >
          {tabs.map((tab) => {
            const active = tabFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTabFilter(tab.key)}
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
            <span className="sr-only">Search assigned tasks</span>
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
              placeholder="Search ticket, room, or asset..."
              className="w-60 min-h-[40px] pl-10 pr-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
            />
          </label>

          <select
            aria-label="Filter tasks by priority"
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
        </div>
      </div>

      {/* Task Table / States */}
      {complaintsQuery.isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : complaintsQuery.isError ? (
        <ErrorBanner
          title="Could not load assigned tasks"
          message={getErrorMessage(complaintsQuery.error)}
          onRetry={() => void complaintsQuery.refetch()}
        />
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon="engineering"
          title={
            tasks.length === 0
              ? 'No tasks assigned to you yet'
              : 'No assigned tasks match your filters'
          }
          description={
            tasks.length === 0
              ? 'When an administrator assigns a maintenance task to you, it will appear here.'
              : 'Try clearing your search, status tab, or priority filter.'
          }
          action={
            tasks.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setTabFilter('all');
                  setPriorityFilter('ALL');
                  setSearchText('');
                }}
                className="inline-flex items-center min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest text-light-primary border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low"
              >
                Reset Filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="w-full overflow-x-auto rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm">
          <table className="w-full min-w-[860px] text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant/60">
              <tr>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Ticket
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Task &amp; Location
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Priority
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Status
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Updated
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/40">
              {filteredTasks.map((task) => {
                const overdue = isComplaintOverdue(task);
                const isClosed = task.status === 'Closed';
                const isAwaitingVerification =
                  task.status === 'Resolved — Awaiting Verification';
                const isBusy = transitioningId === task.id;

                return (
                  <tr
                    key={task.id}
                    className={`transition-colors duration-state-change hover:bg-light-surface-container-low/70 ${
                      task.is_safety_flagged || overdue ? 'bg-light-error-container/15' : ''
                    }`}
                  >
                    <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                      {task.ticket_code}
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <div className="flex flex-col gap-gutter-xs">
                        <div className="flex flex-wrap items-center gap-gutter-xs">
                          <Link
                            to={`/complaints/${task.id}`}
                            className="font-label text-label-lg text-light-on-surface hover:text-accent hover:underline"
                          >
                            {task.title}
                          </Link>
                          {task.is_safety_flagged && <SafetyFlagBadge />}
                          {overdue && (
                            <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm">
                              Overdue
                            </span>
                          )}
                        </div>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {task.location?.name ?? 'Location unspecified'}
                          {task.asset ? ` • ${task.asset.asset_code}` : ''}
                        </span>
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <PriorityBadge priority={task.priority} />
                    </td>
                    <td className="px-gutter-md py-gutter-md">
                      <StatusBadge status={task.status} />
                    </td>
                    <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                      <div className="flex flex-col">
                        <span>{formatDateShort(task.created_at)}</span>
                        <span className="text-light-outline">
                          {formatRelativeTime(task.updated_at)}
                        </span>
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-md text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-gutter-xs">
                        {(task.status === 'Assigned' || task.status === 'Reopened') && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickStatus(task, 'In Progress')}
                            className="min-h-[34px] px-gutter-sm py-gutter-xs rounded bg-warning-container text-on-warning-container font-label text-label-sm hover:opacity-90 disabled:opacity-60"
                          >
                            Start Work
                          </button>
                        )}
                        {task.status === 'In Progress' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickStatus(task, 'Pending Parts')}
                            className="min-h-[34px] px-gutter-sm py-gutter-xs rounded bg-light-surface-container text-light-on-surface font-label text-label-sm hover:bg-light-surface-container-high disabled:opacity-60"
                          >
                            Pending Parts
                          </button>
                        )}
                        {!isClosed && !isAwaitingVerification && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setActiveWorkLogTask(task)}
                            className="min-h-[34px] px-gutter-sm py-gutter-xs rounded bg-accent text-on-accent font-label text-label-sm hover:bg-light-secondary disabled:opacity-60"
                          >
                            Log Work
                          </button>
                        )}
                        <Link
                          to={`/complaints/${task.id}`}
                          className="px-gutter-xs font-label text-label-md text-accent hover:underline"
                        >
                          Details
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

      {/* Work Log Modal */}
      {activeWorkLogTask && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="worklog-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-light-scrim/50"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md">
            <div className="flex items-start justify-between gap-gutter-md border-b border-light-outline-variant/40 pb-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-mono text-mono-sm text-light-on-surface-variant">
                  {activeWorkLogTask.ticket_code}
                </span>
                <h2
                  id="worklog-modal-title"
                  className="font-headline text-headline-md text-light-primary"
                >
                  Record Work Log
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {activeWorkLogTask.title} • {activeWorkLogTask.location?.name ?? ''}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close work log modal"
                onClick={() => setActiveWorkLogTask(null)}
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-low text-light-on-surface-variant hover:text-light-primary"
              >
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <WorkLogForm
              organizationId={profile.organization_id}
              complaintId={activeWorkLogTask.id}
              technicianId={profile.id}
              onCancel={() => setActiveWorkLogTask(null)}
              onSuccess={() => setActiveWorkLogTask(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
