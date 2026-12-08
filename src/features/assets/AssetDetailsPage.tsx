import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { AssetStatusBadge, RecurringSeverityBadge, StatusBadge } from '@/components/shared/Badges';
import { AssetQRCard } from '@/components/shared/AssetQRCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { AssetFormModal } from '@/features/assets/AssetFormModal';
import { linkComplaintToAsset, useAssetPassport } from '@/features/assets/api';
import { useAuth } from '@/features/auth/AuthContext';
import { useOrgAssetComplaints, useOrgComplaints } from '@/features/complaints/api';
import { formatDateShort, getErrorMessage } from '@/utils/formatters';
import { detectRecurringFaults } from '@/utils/recurrence';

export function AssetDetailsPage() {
  const { assetLookup } = useParams<{ assetLookup: string }>();
  const { profile, organization } = useAuth();
  const queryClient = useQueryClient();

  const passportQuery = useAssetPassport(assetLookup);
  const isAdmin = profile?.role === 'Admin';
  const canInspectRecurrence =
    isAdmin || profile?.role === 'Technician' || profile?.role === 'Management';
  const orgComplaintsQuery = useOrgComplaints(isAdmin ? profile : null);
  const assetComplaintsQuery = useOrgAssetComplaints(
    profile?.organization_id,
    canInspectRecurrence
  );

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [selectedComplaintId, setSelectedComplaintId] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkSuccess, setLinkSuccess] = useState<string | null>(null);
  const [isLinking, setIsLinking] = useState(false);

  const bundle = passportQuery.data;

  const assetRecurringClusters = useMemo(() => {
    if (!bundle || !canInspectRecurrence) return [];
    const allClusters = detectRecurringFaults({
      complaints: assetComplaintsQuery.data ?? [],
      assets: [bundle.asset],
      windowDays: bundle.recurring_window_days || 30,
      minOccurrences: organization?.recurring_min_occurrences ?? 3,
    });
    return allClusters.filter((cluster) => cluster.assetId === bundle.asset.id);
  }, [bundle, canInspectRecurrence, assetComplaintsQuery.data, organization?.recurring_min_occurrences]);

  const linkableComplaints = useMemo(() => {
    if (!bundle || !isAdmin) return [];
    return (orgComplaintsQuery.data ?? []).filter((c) => c.asset_id !== bundle.asset.id);
  }, [bundle, isAdmin, orgComplaintsQuery.data]);

  if (!profile) return null;

  if (passportQuery.isLoading) {
    return (
      <div className="max-w-6xl w-full mx-auto">
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (passportQuery.isError) {
    return (
      <div className="max-w-6xl w-full mx-auto flex flex-col gap-gutter-md">
        <ErrorBanner
          title="Unable to load asset details"
          message={getErrorMessage(passportQuery.error)}
          onRetry={() => void passportQuery.refetch()}
        />
      </div>
    );
  }

  if (!bundle) {
    return (
      <div className="max-w-6xl w-full mx-auto">
        <EmptyState
          icon="inventory_2"
          title="Asset not found"
          description="No equipment with that ID or code was found in your organization."
          action={
            <Link
              to={profile.role === 'Reporter' ? '/dashboard' : '/assets'}
              className="inline-flex items-center min-h-[40px] px-gutter-md py-gutter-xs rounded bg-accent text-on-accent font-label text-label-md"
            >
              Back
            </Link>
          }
        />
      </div>
    );
  }

  const { asset, location, history, recent_complaint_count, recurring_window_days } = bundle;
  const lastResolved = history.find((h) => h.resolved_at);

  const handleLinkComplaint = async () => {
    if (!selectedComplaintId || isLinking) return;
    setLinkError(null);
    setLinkSuccess(null);
    setIsLinking(true);
    try {
      await linkComplaintToAsset({
        complaintId: selectedComplaintId,
        organizationId: profile.organization_id,
        assetId: asset.id,
      });
      setSelectedComplaintId('');
      setLinkSuccess('Complaint linked to this asset.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['asset-passport'] }),
        queryClient.invalidateQueries({ queryKey: ['complaints'] }),
        queryClient.invalidateQueries({ queryKey: ['complaint'] }),
      ]);
    } catch (err) {
      setLinkError(getErrorMessage(err, 'Unable to link complaint to this asset.'));
    } finally {
      setIsLinking(false);
    }
  };

  return (
    <div className="max-w-6xl w-full mx-auto flex flex-col gap-gutter-xl">
      {/* Equipment Identity Card matching Stitch design/equipment_qr_passport/code.html */}
      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg lg:p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-lg pb-gutter-lg border-b border-light-outline-variant/40">
          <div className="flex items-start gap-gutter-md">
            <div className="w-16 h-16 rounded-md bg-light-primary-container text-light-on-primary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-display-lg" aria-hidden="true">
                precision_manufacturing
              </span>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  ID: {asset.asset_code}
                </span>
                <AssetStatusBadge status={asset.status} />
                <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm">
                  {asset.category}
                </span>
              </div>
              <h1 className="font-headline text-headline-md text-light-primary">{asset.name}</h1>
              <p className="font-body text-body-md text-light-on-surface-variant">
                {location?.name ?? 'Location unspecified'}
                {asset.make_model ? ` • ${asset.make_model}` : ''}
                {asset.installation_date
                  ? ` • Installed ${formatDateShort(asset.installation_date)}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setEditModalOpen(true)}
                className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest text-light-primary border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                  edit
                </span>
                <span>Edit Asset</span>
              </button>
            )}
            {(profile.role === 'Reporter' || isAdmin) && (
              <Link
                to={`/report?assetId=${asset.id}`}
                className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-accent text-on-accent font-label text-label-lg shadow-sm hover:bg-light-secondary transition-colors"
              >
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                  add_circle
                </span>
                <span>Report a Problem</span>
              </Link>
            )}
          </div>
        </div>

        {/* Key Asset Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
          <div className="rounded bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Last Repaired
            </span>
            <span className="font-title text-title-md text-light-primary tabular-nums">
              {lastResolved?.resolved_at ? formatDateShort(lastResolved.resolved_at) : 'No repairs yet'}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {lastResolved ? lastResolved.title : 'No completed repair history recorded'}
            </span>
          </div>

          <div className="rounded bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Next Scheduled Maintenance
            </span>
            <span className="font-title text-title-md text-light-primary tabular-nums">
              {asset.next_inspection_date
                ? formatDateShort(asset.next_inspection_date)
                : 'Not scheduled'}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {asset.maintenance_interval_days
                ? `Every ${asset.maintenance_interval_days} days`
                : 'Interval not configured'}
            </span>
          </div>

          <div className="rounded bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Recorded Complaints
            </span>
            <span className="font-title text-title-md text-light-primary tabular-nums">
              {history.length} total ({recent_complaint_count} in last {recurring_window_days}d)
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Linked organization fault records
            </span>
          </div>
        </div>

        {/* QR Equipment Passport Section */}
        {assetRecurringClusters.length > 0 && (
          <div className="rounded-md bg-warning-container/40 border border-light-outline-variant/60 p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-headline-md text-light-primary" aria-hidden="true">
                  warning
                </span>
                <span className="font-title text-title-md text-light-primary">
                  Recurring Issue Alert ({assetRecurringClusters.length}{' '}
                  {assetRecurringClusters.length === 1 ? 'category' : 'categories'} in{' '}
                  {recurring_window_days}d)
                </span>
                <RecurringSeverityBadge severity={assetRecurringClusters[0].severity} />
              </div>
              <Link
                to="/recurring-faults"
                className="font-label text-label-md text-accent hover:underline"
              >
                Open Recurring Faults
              </Link>
            </div>
            <ul className="flex flex-col gap-gutter-xs font-body text-body-sm text-light-on-surface-variant">
              {assetRecurringClusters.map((cluster) => (
                <li key={cluster.key}>
                  <strong className="text-light-primary">{cluster.category}:</strong>{' '}
                  {cluster.occurrenceCount} reports ({cluster.frequencyLabel}).{' '}
                  {cluster.preventiveRecommendation}
                </li>
              ))}
            </ul>
          </div>
        )}

        <AssetQRCard
          assetId={asset.id}
          assetCode={asset.asset_code}
          assetName={asset.name}
          locationName={location?.name}
          canExport={isAdmin}
        />

        {/* Admin: Link Existing Complaint to This Asset */}
        {isAdmin && (
          <div className="rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/60 p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-primary">
                Link Existing Complaint to {asset.asset_code}
              </span>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Associate an unlinked or misassigned organization complaint with this equipment record.
              </p>
            </div>
            {linkError && <ErrorBanner title="Link failed" message={linkError} />}
            {linkSuccess && (
              <p role="status" className="font-body text-body-sm text-success">
                {linkSuccess}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <select
                aria-label="Select complaint to link"
                disabled={isLinking || linkableComplaints.length === 0}
                value={selectedComplaintId}
                onChange={(e) => setSelectedComplaintId(e.target.value)}
                className="flex-1 min-w-[240px] min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:outline-none"
              >
                <option value="">
                  {linkableComplaints.length === 0
                    ? 'All organization complaints already linked'
                    : 'Select a complaint...'}
                </option>
                {linkableComplaints.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.ticket_code} — {c.title} ({c.status})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!selectedComplaintId || isLinking}
                onClick={() => void handleLinkComplaint()}
                className="min-h-[40px] px-gutter-md py-gutter-xs rounded bg-accent text-on-accent font-label text-label-md hover:bg-light-secondary disabled:opacity-60"
              >
                {isLinking ? 'Linking...' : 'Link Complaint'}
              </button>
            </div>
          </div>
        )}

        {/* Maintenance & Repair History */}
        <div className="flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-md text-light-primary">
            Maintenance &amp; Repair History
          </h2>
          {history.length === 0 ? (
            <EmptyState
              icon="history"
              title="No maintenance history recorded yet"
              description="Complaints linked to this asset will appear here automatically."
            />
          ) : (
            <div className="w-full overflow-x-auto rounded border border-light-outline-variant/60">
              <table className="w-full min-w-[560px] text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant/60">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      Date
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      Record
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      Technician
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant">
                      Outcome
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/40">
                  {history.map((record) => (
                    <tr key={record.complaint_id} className="hover:bg-light-surface-container-low/50">
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        {formatDateShort(record.created_at)}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                        <Link
                          to={`/complaints/${record.complaint_id}`}
                          className="font-label text-label-md text-accent hover:underline"
                        >
                          {record.title} ({record.ticket_code})
                        </Link>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                        {record.technician_name ?? 'Unassigned'}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <StatusBadge status={record.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {editModalOpen && isAdmin && (
        <AssetFormModal
          organizationId={profile.organization_id}
          asset={asset}
          onClose={() => setEditModalOpen(false)}
        />
      )}
    </div>
  );
}
