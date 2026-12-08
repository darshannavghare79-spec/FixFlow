import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AvailabilityBadge,
  PriorityBadge,
  RecurringSeverityBadge,
  SafetyFlagBadge,
  StatusBadge,
} from '@/components/shared/Badges';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { useAuth } from '@/features/auth/AuthContext';
import {
  useOrgAssetComplaints,
  useOrgComplaints,
  useOrgTechnicians,
  type ComplaintWithRelations,
} from '@/features/complaints/api';
import { useUserNotifications } from '@/features/notifications/api';
import {
  computeComplaintKpis,
  computeTechnicianWorkloadMap,
  isComplaintOverdue,
} from '@/utils/dashboardMetrics';
import { formatDateShort, formatRelativeTime, getErrorMessage } from '@/utils/formatters';
import { detectRecurringFaults } from '@/utils/recurrence';
import { getAvailabilityTier } from '@/utils/technicianRecommendations';

const REPORTER_QUICK_CATEGORIES = [
  { label: 'Lights & Power', category: 'Lights & Electrical Outlets', icon: 'lightbulb' },
  { label: 'AC & Heating', category: 'AC, Heating & Ventilation', icon: 'ac_unit' },
  { label: 'Water & Leaks', category: 'Water, Sinks & Leaks', icon: 'water_drop' },
  { label: 'Projectors & IT', category: 'Projectors & Classroom IT', icon: 'cast' },
] as const;

function sortAdminAttention(rows: ComplaintWithRelations[]): ComplaintWithRelations[] {
  return [...rows]
    .filter((c) => c.status !== 'Closed')
    .sort((a, b) => {
      const aUrgent = Number(a.is_safety_flagged) * 4 + Number(isComplaintOverdue(a)) * 2 + Number(!a.assigned_technician_id);
      const bUrgent = Number(b.is_safety_flagged) * 4 + Number(isComplaintOverdue(b)) * 2 + Number(!b.assigned_technician_id);
      if (bUrgent !== aUrgent) return bUrgent - aUrgent;
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });
}

export function DashboardPage() {
  const { profile, organization } = useAuth();

  const canInspectRecurrence =
    profile?.role === 'Admin' || profile?.role === 'Management';
  const recurringWindowDays = organization?.recurring_window_days ?? 30;
  const recurringMinOccurrences = organization?.recurring_min_occurrences ?? 3;

  const complaintsQuery = useOrgComplaints(profile);
  const assetComplaintsQuery = useOrgAssetComplaints(
    profile?.organization_id,
    canInspectRecurrence
  );
  const notificationsQuery = useUserNotifications(
    profile && profile.role !== 'Management' ? profile.id : undefined
  );
  const techniciansQuery = useOrgTechnicians(
    profile?.organization_id,
    profile?.role === 'Admin'
  );

  const complaints = complaintsQuery.data ?? [];
  const notifications = notificationsQuery.data ?? [];
  const technicians = techniciansQuery.data ?? [];

  const kpis = useMemo(() => computeComplaintKpis(complaints), [complaints]);

  const workloadMap = useMemo(
    () => computeTechnicianWorkloadMap(technicians, complaints),
    [technicians, complaints]
  );

  const recurringClusters = useMemo(() => {
    if (!canInspectRecurrence) return [];
    const assetRows = assetComplaintsQuery.data ?? [];
    const sourceRows = assetRows.length > 0 ? assetRows : complaints;
    return detectRecurringFaults({
      complaints: sourceRows,
      windowDays: recurringWindowDays,
      minOccurrences: recurringMinOccurrences,
    });
  }, [
    canInspectRecurrence,
    assetComplaintsQuery.data,
    complaints,
    recurringMinOccurrences,
    recurringWindowDays,
  ]);

  if (!profile) return null;

  const firstName = profile.name.split(' ')[0] || profile.name;
  const isLoading = complaintsQuery.isLoading;

  const awaitingConfirmation = complaints.find(
    (c) => c.status === 'Resolved — Awaiting Verification' && c.reporter_id === profile.id
  );
  const recentComplaints = complaints.slice(0, 5);
  const recentNotifications = notifications.slice(0, 3);
  const adminAttentionRows = useMemo(() => sortAdminAttention(complaints).slice(0, 5), [complaints]);
  const techActiveRows = useMemo(
    () => complaints.filter((c) => c.status !== 'Closed').slice(0, 5),
    [complaints]
  );

  // Hero configuration per role
  const heroConfig =
    profile.role === 'Reporter'
      ? {
          greeting: `Hi ${firstName}, what needs fixing today?`,
          subtitle:
            'Report any broken equipment or room issue in under a minute. You can track every repair step right from this page.',
          primary: { label: 'Report a Problem', to: '/report', icon: 'add_circle' },
          secondary: { label: 'Scan Equipment QR', to: '/qr-passport', icon: 'qr_code_scanner' },
          listRoute: '/my-complaints',
        }
      : profile.role === 'Admin'
        ? {
            greeting: `Operations overview for ${firstName}`,
            subtitle:
              'Review incoming fault reports, confirm priorities, assign skilled technicians, and monitor overdue work.',
            primary: { label: 'Open Complaint Queue', to: '/admin/complaints', icon: 'inbox' },
            secondary: { label: 'Manage Assets', to: '/assets', icon: 'inventory_2' },
            listRoute: '/admin/complaints',
          }
        : profile.role === 'Technician'
          ? {
              greeting: `Active repair queue for ${firstName}`,
              subtitle:
                'Inspect assigned jobs, check equipment repair histories, update job status, and record work logs.',
              primary: { label: 'View Assigned Tasks', to: '/technician/tasks', icon: 'engineering' },
              secondary: { label: 'Scan Equipment QR', to: '/qr-passport', icon: 'qr_code_scanner' },
              listRoute: '/technician/tasks',
            }
          : {
              greeting: 'Executive operations brief',
              subtitle:
                'Read-only visibility into live organization maintenance volume, open backlogs, and overdue cases.',
              primary: { label: 'View Analytics & Reports', to: '/analytics', icon: 'bar_chart' },
              secondary: { label: 'Inspect Recurring Faults', to: '/recurring-faults', icon: 'warning' },
              listRoute: '/analytics',
            };

  const kpiCards =
    profile.role === 'Admin'
      ? [
          {
            label: 'Open Queue',
            hint: 'Submitted, assigned, or reopened',
            value: kpis.open,
            to: '/admin/complaints',
            icon: 'inbox',
            iconBox: 'bg-accent-container text-on-accent-container',
            valueColor: 'text-light-primary',
          },
          {
            label: 'Unassigned',
            hint: 'Awaiting technician assignment',
            value: kpis.unassigned,
            to: '/admin/complaints',
            icon: 'person_search',
            iconBox: 'bg-warning-container text-on-warning-container',
            valueColor: 'text-light-primary',
          },
          {
            label: 'Safety Flagged',
            hint: 'Active safety review items',
            value: kpis.safetyFlagged,
            to: '/admin/complaints',
            icon: 'health_and_safety',
            iconBox: 'bg-light-error-container text-light-on-error-container',
            valueColor: 'text-light-error',
          },
          {
            label: 'Overdue',
            hint: 'Past target resolution date',
            value: kpis.overdue,
            to: '/admin/complaints',
            icon: 'schedule',
            iconBox: 'bg-light-error-container text-light-on-error-container',
            valueColor: 'text-light-error',
          },
        ]
      : profile.role === 'Technician'
        ? [
            {
              label: 'Assigned',
              hint: 'Ready to inspect or reopened',
              value: kpis.open,
              to: '/technician/tasks',
              icon: 'assignment',
              iconBox: 'bg-accent-container text-on-accent-container',
              valueColor: 'text-light-primary',
            },
            {
              label: 'Pending Work',
              hint: 'In progress or pending parts',
              value: kpis.inProgress + kpis.pendingParts,
              to: '/technician/tasks',
              icon: 'engineering',
              iconBox: 'bg-warning-container text-on-warning-container',
              valueColor: 'text-light-primary',
            },
            {
              label: 'Completed',
              hint: 'Awaiting verification or closed',
              value: kpis.awaitingVerification + kpis.closed,
              to: '/technician/tasks',
              icon: 'check_circle',
              iconBox: 'bg-success-container text-on-success-container',
              valueColor: 'text-light-primary',
            },
            {
              label: 'Overdue',
              hint: 'Past target completion date',
              value: kpis.overdue,
              to: '/technician/tasks',
              icon: 'schedule',
              iconBox: 'bg-light-error-container text-light-on-error-container',
              valueColor: 'text-light-error',
            },
          ]
        : [
            {
              label: 'Open',
              hint: 'Submitted, assigned, or reopened',
              value: kpis.open,
              to: heroConfig.listRoute,
              icon: 'inbox',
              iconBox: 'bg-accent-container text-on-accent-container',
              valueColor: 'text-light-primary',
            },
            {
              label: 'In Progress',
              hint: 'Work underway or pending parts',
              value: kpis.inProgress + kpis.pendingParts,
              to: heroConfig.listRoute,
              icon: 'engineering',
              iconBox: 'bg-warning-container text-on-warning-container',
              valueColor: 'text-light-primary',
            },
            {
              label: 'Resolved',
              hint: 'Awaiting confirmation or closed',
              value: kpis.awaitingVerification + kpis.closed,
              to: heroConfig.listRoute,
              icon: 'check_circle',
              iconBox: 'bg-success-container text-on-success-container',
              valueColor: 'text-light-primary',
            },
            {
              label: 'Overdue',
              hint: 'Past expected fix date',
              value: kpis.overdue,
              to: heroConfig.listRoute,
              icon: 'schedule',
              iconBox: 'bg-light-error-container text-light-on-error-container',
              valueColor: 'text-light-error',
            },
          ];

  return (
    <>
      {/* Welcome / Role Hero */}
      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg lg:p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-gutter-lg">
          <div className="flex flex-col gap-gutter-xs max-w-prose">
            <h1 className="font-headline text-headline-lg text-light-primary text-balance">
              {heroConfig.greeting}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              {heroConfig.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-md shrink-0">
            <Link
              to={heroConfig.primary.to}
              className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-accent text-on-accent font-label text-label-lg shadow-sm transition-colors duration-state-change hover:bg-light-secondary"
            >
              <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                {heroConfig.primary.icon}
              </span>
              <span>{heroConfig.primary.label}</span>
            </Link>
            <Link
              to={heroConfig.secondary.to}
              className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-light-surface-container-lowest text-light-primary border border-light-outline-variant font-label text-label-lg transition-colors duration-state-change hover:bg-light-surface-container-low"
            >
              <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                {heroConfig.secondary.icon}
              </span>
              <span>{heroConfig.secondary.label}</span>
            </Link>
          </div>
        </div>

        {/* Reporter Quick Category Shortcuts (Stitch design/reporter_dashboard/code.html) */}
        {profile.role === 'Reporter' && (
          <div className="pt-gutter-md border-t border-light-outline-variant/40 flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Or pick a common category to start faster:
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
              {REPORTER_QUICK_CATEGORIES.map((shortcut) => (
                <Link
                  key={shortcut.label}
                  to={`/report?category=${encodeURIComponent(shortcut.category)}`}
                  className="flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-surface-container-low text-light-on-surface hover:bg-accent-container hover:text-on-accent-container transition-colors duration-state-change text-left"
                >
                  <span
                    className="material-symbols-outlined text-headline-md text-accent"
                    aria-hidden="true"
                  >
                    {shortcut.icon}
                  </span>
                  <span className="font-label text-label-md">{shortcut.label}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>

      {complaintsQuery.isError && (
        <ErrorBanner
          title="Unable to load dashboard metrics"
          message={getErrorMessage(complaintsQuery.error)}
          onRetry={() => void complaintsQuery.refetch()}
        />
      )}

      {/* 4 Live KPI Cards */}
      <section aria-labelledby="overview-heading" className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-md">
          <h2 id="overview-heading" className="font-headline text-headline-sm text-light-primary">
            {profile.role === 'Reporter'
              ? 'Your Issues at a Glance'
              : profile.role === 'Technician'
                ? 'Your Workload at a Glance'
                : 'Organization Status at a Glance'}
          </h2>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            {isLoading ? 'Loading live counts...' : `${kpis.total} total stored records`}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
          {kpiCards.map((kpi) => (
            <Link
              key={kpi.label}
              to={kpi.to}
              className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md hover:border-accent transition-colors duration-state-change"
            >
              <header className="flex items-center justify-between gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-title text-title-md text-light-on-surface">{kpi.label}</h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">{kpi.hint}</p>
                </div>
                <span
                  className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${kpi.iconBox}`}
                >
                  <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                    {kpi.icon}
                  </span>
                </span>
              </header>
              <p className={`font-display text-display-lg tabular-nums ${kpi.valueColor}`}>
                {isLoading ? '—' : kpi.value}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Main Two-Column Workspace */}
      {canInspectRecurrence && recurringClusters.length > 0 && (
        <section
          aria-label="Recurring fault alert"
          className="rounded-md bg-warning-container/40 border border-light-outline-variant/60 p-gutter-md shadow-sm flex flex-wrap items-center justify-between gap-gutter-md"
        >
          <div className="flex items-start gap-gutter-sm">
            <span className="material-symbols-outlined text-headline-md text-light-primary shrink-0" aria-hidden="true">
              warning
            </span>
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <h2 className="font-title text-title-md text-light-primary">
                  Recurring Fault Alert: {recurringClusters.length}{' '}
                  {recurringClusters.length === 1 ? 'pattern' : 'patterns'} detected
                </h2>
                <RecurringSeverityBadge severity={recurringClusters[0].severity} />
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Top repeat asset: {recurringClusters[0].assetName} ({recurringClusters[0].assetCode}) —{' '}
                {recurringClusters[0].occurrenceCount} {recurringClusters[0].category} reports in{' '}
                {recurringWindowDays} days.
              </p>
            </div>
          </div>
          <Link
            to="/recurring-faults"
            className="inline-flex items-center gap-gutter-xs min-h-[38px] px-gutter-md rounded bg-accent text-on-accent font-label text-label-md hover:opacity-90 transition-opacity"
          >
            Inspect Recurring Faults
          </Link>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Left 8 Columns: Role-Specific Complaint / Task Table */}
        <section aria-labelledby="recent-heading" className="lg:col-span-8 flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <h2 id="recent-heading" className="font-headline text-headline-sm text-light-primary">
                {profile.role === 'Reporter'
                  ? 'My Reported Issues'
                  : profile.role === 'Admin'
                    ? 'Priority Attention Queue'
                    : profile.role === 'Technician'
                      ? 'My Active Tasks'
                      : 'Recent Organization Activity'}
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {profile.role === 'Reporter'
                  ? 'Your 5 most recent maintenance requests and their live status.'
                  : profile.role === 'Admin'
                    ? 'Safety-flagged, overdue, and unassigned items prioritized first.'
                    : profile.role === 'Technician'
                      ? 'Open tasks assigned to you.'
                      : 'Latest maintenance requests across the organization.'}
              </p>
            </div>
            {profile.role !== 'Management' && (
              <Link
                to={heroConfig.listRoute}
                className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-accent hover:underline"
              >
                <span>View all</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
            )}
          </div>

          {isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : (
            (() => {
              const displayRows =
                profile.role === 'Admin'
                  ? adminAttentionRows
                  : profile.role === 'Technician'
                    ? techActiveRows
                    : recentComplaints;

              if (displayRows.length === 0) {
                return (
                  <EmptyState
                    icon="inbox"
                    title="No records to display"
                    description={
                      profile.role === 'Reporter'
                        ? 'You have not submitted any maintenance issues yet.'
                        : 'No matching maintenance records are currently open.'
                    }
                  />
                );
              }

              return (
                <div className="w-full overflow-x-auto rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm">
                  <table className="w-full min-w-[600px] text-left border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant/60">
                      <tr>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                          Issue ID
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                          Problem &amp; Location
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                          {profile.role === 'Reporter' ? 'Status' : 'Priority & Status'}
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                          Updated
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant/40">
                      {displayRows.map((row) => (
                        <tr
                          key={row.id}
                          className="hover:bg-light-surface-container-low/60 transition-colors duration-state-change"
                        >
                          <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                            <Link
                              to={`/complaints/${row.id}`}
                              className="hover:text-accent hover:underline"
                            >
                              {row.ticket_code}
                            </Link>
                          </td>
                          <td className="px-gutter-md py-gutter-md">
                            <div className="flex flex-col gap-gutter-xs">
                              <div className="flex flex-wrap items-center gap-gutter-xs">
                                <Link
                                  to={`/complaints/${row.id}`}
                                  className="font-label text-label-lg text-light-on-surface hover:text-accent hover:underline"
                                >
                                  {row.title}
                                </Link>
                                {row.is_safety_flagged && <SafetyFlagBadge />}
                              </div>
                              <span className="font-body text-body-sm text-light-on-surface-variant">
                                {row.location?.name ?? 'Location unspecified'}
                                {row.asset ? ` • ${row.asset.asset_code}` : ''}
                              </span>
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-md">
                            <div className="flex flex-wrap items-center gap-gutter-xs">
                              {profile.role !== 'Reporter' && (
                                <PriorityBadge priority={row.priority} />
                              )}
                              <StatusBadge status={row.status} />
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                            {formatRelativeTime(row.updated_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })()
          )}
        </section>

        {/* Right 4 Columns: Context-Specific Action / Workload / Notifications */}
        <aside className="lg:col-span-4 flex flex-col gap-gutter-lg">
          {/* Reporter Confirm Repair Card (if a complaint awaits confirmation) */}
          {profile.role === 'Reporter' && awaitingConfirmation && (
            <article className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md">
              <header className="flex items-start justify-between gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-success">
                    Ready for your confirmation
                  </span>
                  <h3 className="font-title text-title-md text-light-on-surface">
                    Confirm Repair
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {awaitingConfirmation.ticket_code} • {awaitingConfirmation.title}
                  </p>
                </div>
                <span className="w-9 h-9 rounded-md bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                    task_alt
                  </span>
                </span>
              </header>
              <p className="font-body text-body-md text-light-on-surface-variant">
                {awaitingConfirmation.assigned_technician?.name ?? 'A technician'} marked this repair
                complete. Please confirm whether it works properly now.
              </p>
              <footer className="flex flex-wrap items-center gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant/40">
                <Link
                  to={`/complaints/${awaitingConfirmation.id}`}
                  className="inline-flex items-center justify-center min-h-[40px] px-gutter-md py-gutter-xs rounded bg-success text-on-success font-label text-label-lg hover:opacity-90 transition-opacity"
                >
                  Confirm or Reopen
                </Link>
              </footer>
            </article>
          )}

          {/* Admin & Management Recurring Fault Alerts Card */}
          {canInspectRecurrence && (
            <article className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between gap-gutter-sm">
                <h3 className="font-title text-title-md text-light-on-surface">
                  Recurring Fault Alerts
                </h3>
                <Link to="/recurring-faults" className="font-label text-label-md text-accent hover:underline">
                  Inspect all
                </Link>
              </header>
              {assetComplaintsQuery.isLoading ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Checking repeat patterns...
                </p>
              ) : recurringClusters.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  No repeated asset-category faults detected in the last {recurringWindowDays} days.
                </p>
              ) : (
                <ul className="flex flex-col gap-gutter-sm divide-y divide-light-outline-variant/40">
                  {recurringClusters.slice(0, 3).map((cluster) => (
                    <li
                      key={cluster.key}
                      className="pt-gutter-sm first:pt-0 flex flex-col gap-gutter-xs"
                    >
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <Link
                          to={`/assets/${cluster.assetId}`}
                          className="font-label text-label-md text-light-primary hover:text-accent hover:underline truncate"
                        >
                          {cluster.assetCode} • {cluster.assetName}
                        </Link>
                        <RecurringSeverityBadge severity={cluster.severity} />
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {cluster.category} • {cluster.occurrenceCount} reports • Last{' '}
                        {formatDateShort(cluster.lastReportedAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          )}

          {/* Admin Live Technician Workload Card */}
          {profile.role === 'Admin' && (
            <article className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between gap-gutter-sm">
                <h3 className="font-title text-title-md text-light-on-surface">
                  Technician Workload
                </h3>
                <Link to="/admin/complaints" className="font-label text-label-md text-accent hover:underline">
                  Assign
                </Link>
              </header>
              {techniciansQuery.isLoading ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Loading technicians...
                </p>
              ) : technicians.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  No technicians found in your organization.
                </p>
              ) : (
                <ul className="flex flex-col gap-gutter-sm divide-y divide-light-outline-variant/40">
                  {technicians.map((tech) => {
                    const summary = workloadMap.get(tech.id) ?? {
                      technicianId: tech.id,
                      activeCount: 0,
                      inProgressCount: 0,
                      pendingPartsCount: 0,
                    };
                    const tier = getAvailabilityTier(summary.activeCount);
                    return (
                      <li
                        key={tech.id}
                        className="pt-gutter-sm first:pt-0 flex items-center justify-between gap-gutter-sm"
                      >
                        <div className="flex flex-col min-w-0">
                          <span className="font-label text-label-md text-light-on-surface truncate">
                            {tech.name}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                            {summary.activeCount} active ({summary.inProgressCount} in progress)
                          </span>
                        </div>
                        <AvailabilityBadge tier={tier} />
                      </li>
                    );
                  })}
                </ul>
              )}
            </article>
          )}

          {/* QR Passport Card (Reporter / Technician) */}
          {(profile.role === 'Reporter' || profile.role === 'Technician') && (
            <Link
              to="/qr-passport"
              className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col gap-gutter-sm transition-colors duration-state-change hover:border-accent hover:bg-accent-container/30"
            >
              <header className="flex items-center justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-title text-title-md text-light-on-surface">QR Passport</h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Scan any asset sticker
                  </p>
                </div>
                <span className="w-10 h-10 rounded-md bg-accent-container text-on-accent-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                    qr_code_2
                  </span>
                </span>
              </header>
              <p className="font-body text-body-md text-light-on-surface-variant">
                View service history, next scheduled check, or start a pre-filled report in one scan.
              </p>
            </Link>
          )}

          {/* Recent Updates Feed from Live Notifications */}
          {profile.role !== 'Management' && (
            <article className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between gap-gutter-sm">
                <h3 className="font-title text-title-md text-light-on-surface">Recent Updates</h3>
                <Link to="/notifications" className="font-label text-label-md text-accent hover:underline">
                  All updates
                </Link>
              </header>
              {notificationsQuery.isLoading ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Loading updates...
                </p>
              ) : recentNotifications.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  No recent notifications yet.
                </p>
              ) : (
                <ul className="flex flex-col gap-gutter-md divide-y divide-light-outline-variant/40">
                  {recentNotifications.map((notif) => (
                    <li
                      key={notif.id}
                      className="flex items-start gap-gutter-sm pt-gutter-sm first:pt-0"
                    >
                      <span
                        className={`w-2 h-2 mt-2 rounded-full shrink-0 ${
                          notif.is_read ? 'bg-light-outline' : 'bg-accent'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="flex flex-col gap-gutter-xs min-w-0">
                        {notif.complaint_id ? (
                          <Link
                            to={`/complaints/${notif.complaint_id}`}
                            className="font-body text-body-md text-light-on-surface hover:text-accent hover:underline"
                          >
                            {notif.title}
                          </Link>
                        ) : (
                          <span className="font-body text-body-md text-light-on-surface">
                            {notif.title}
                          </span>
                        )}
                        <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          {formatRelativeTime(notif.created_at)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          )}
        </aside>
      </div>
    </>
  );
}
