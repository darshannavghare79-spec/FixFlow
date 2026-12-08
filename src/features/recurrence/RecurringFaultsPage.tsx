import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  AssetStatusBadge,
  PriorityBadge,
  RecurringSeverityBadge,
  SafetyFlagBadge,
  StatusBadge,
} from '@/components/shared/Badges';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { useOrgAssetsWithRelations } from '@/features/assets/api';
import { useAuth } from '@/features/auth/AuthContext';
import {
  updateOrgRecurringSettings,
  useComplaintHistory,
  useOrgAssetComplaints,
  useOrgLocations,
} from '@/features/complaints/api';
import { FAULT_CATEGORIES } from '@/lib/constants';
import { formatDateShort, formatDateTime, getErrorMessage } from '@/utils/formatters';
import { detectRecurringFaults, type RecurringSeverity } from '@/utils/recurrence';

const WINDOW_OPTIONS = [7, 14, 30, 60, 90, 180, 365] as const;
const OCCURRENCE_OPTIONS = [2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const SEVERITY_OPTIONS: RecurringSeverity[] = ['Critical', 'High', 'Medium', 'Low'];

export function RecurringFaultsPage() {
  const { profile, organization, refreshProfile } = useAuth();
  const queryClient = useQueryClient();

  const orgDefaultWindow = organization?.recurring_window_days ?? 30;
  const orgDefaultMinOccurrences = organization?.recurring_min_occurrences ?? 3;
  const [windowDays, setWindowDays] = useState<number>(orgDefaultWindow);
  const [minOccurrences, setMinOccurrences] = useState(orgDefaultMinOccurrences);
  const [searchText, setSearchText] = useState('');
  const [assetFilter, setAssetFilter] = useState('ALL');
  const [locationFilter, setLocationFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [severityFilter, setSeverityFilter] = useState<'ALL' | RecurringSeverity>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [collapsedKeys, setCollapsedKeys] = useState<Record<string, boolean>>({});
  const [savingWindow, setSavingWindow] = useState(false);
  const [windowMessage, setWindowMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    setWindowDays(orgDefaultWindow);
    setMinOccurrences(orgDefaultMinOccurrences);
  }, [orgDefaultMinOccurrences, orgDefaultWindow]);

  const isAdmin = profile?.role === 'Admin';
  const isManagement = profile?.role === 'Management';

  const complaintsQuery = useOrgAssetComplaints(profile?.organization_id);
  const assetsQuery = useOrgAssetsWithRelations(profile?.organization_id);
  const locationsQuery = useOrgLocations(profile?.organization_id);

  const complaints = complaintsQuery.data ?? [];
  const assets = assetsQuery.data ?? [];
  const locations = locationsQuery.data ?? [];

  const detectedClusters = useMemo(
    () =>
      detectRecurringFaults({
        complaints,
        assets,
        windowDays,
        minOccurrences,
      }),
    [complaints, assets, minOccurrences, windowDays]
  );
  const historyQuery = useComplaintHistory(
    detectedClusters.flatMap((cluster) => cluster.complaints.map((complaint) => complaint.id))
  );
  const clusters = useMemo(
    () =>
      detectRecurringFaults({
        complaints,
        assets,
        workLogs: historyQuery.data?.workLogs,
        statusHistory: historyQuery.data?.statusHistory,
        verifications: historyQuery.data?.verifications,
        windowDays,
        minOccurrences,
      }),
    [
      complaints,
      assets,
      historyQuery.data?.workLogs,
      historyQuery.data?.statusHistory,
      historyQuery.data?.verifications,
      minOccurrences,
      windowDays,
    ]
  );

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(FAULT_CATEGORIES);
    for (const c of clusters) {
      set.add(c.category);
    }
    return Array.from(set);
  }, [clusters]);

  const filteredClusters = useMemo(() => {
    const term = searchText.trim().toLowerCase();
    const fromMs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
    const toMs = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : null;

    return clusters.filter((cluster) => {
      if (assetFilter !== 'ALL' && cluster.assetId !== assetFilter) return false;
      if (locationFilter !== 'ALL' && cluster.locationId !== locationFilter) return false;
      if (categoryFilter !== 'ALL' && cluster.category !== categoryFilter) return false;
      if (severityFilter !== 'ALL' && cluster.severity !== severityFilter) return false;

      const lastMs = new Date(cluster.lastReportedAt).getTime();
      if (fromMs !== null && Number.isFinite(fromMs) && lastMs < fromMs) return false;
      if (toMs !== null && Number.isFinite(toMs) && lastMs > toMs) return false;

      if (!term) return true;
      const inAsset =
        cluster.assetCode.toLowerCase().includes(term) ||
        cluster.assetName.toLowerCase().includes(term) ||
        cluster.locationName.toLowerCase().includes(term) ||
        cluster.category.toLowerCase().includes(term);
      if (inAsset) return true;
      return cluster.complaints.some(
        (c) =>
          c.ticket_code.toLowerCase().includes(term) || c.title.toLowerCase().includes(term)
      );
    });
  }, [clusters, assetFilter, locationFilter, categoryFilter, severityFilter, dateFrom, dateTo, searchText]);

  const summary = useMemo(() => {
    const flaggedAssets = new Set(clusters.map((c) => c.assetId)).size;
    return {
      flaggedAssets,
      clusterCount: clusters.length,
      criticalCount: clusters.filter((cluster) => cluster.severity === 'Critical').length,
      preventiveCount: clusters.filter((cluster) => cluster.needsPreventiveMaintenance).length,
    };
  }, [clusters]);

  const hasActiveFilters =
    searchText.trim().length > 0 ||
    assetFilter !== 'ALL' ||
    locationFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    severityFilter !== 'ALL' ||
    dateFrom.length > 0 ||
    dateTo.length > 0;

  const resetFilters = () => {
    setSearchText('');
    setAssetFilter('ALL');
    setLocationFilter('ALL');
    setCategoryFilter('ALL');
    setSeverityFilter('ALL');
    setDateFrom('');
    setDateTo('');
  };

  const handleSaveOrgWindow = async () => {
    if (!profile?.organization_id || !isAdmin) return;
    setSavingWindow(true);
    setWindowMessage(null);
    try {
      const updated = await updateOrgRecurringSettings(
        profile.organization_id,
        windowDays,
        minOccurrences
      );
      await refreshProfile();
      await queryClient.invalidateQueries({ queryKey: ['asset-complaints', profile.organization_id] });
      setWindowMessage({
        type: 'success',
        text: `Organization recurrence settings saved: ${updated.recurringWindowDays}-day window and ${updated.minOccurrences} complaints.`,
      });
    } catch (err) {
      setWindowMessage({
        type: 'error',
        text: getErrorMessage(err, 'Unable to update organization default window.'),
      });
    } finally {
      setSavingWindow(false);
    }
  };

  const toggleHistory = (key: string) => {
    setCollapsedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const isLoading = complaintsQuery.isLoading || assetsQuery.isLoading || locationsQuery.isLoading;
  const loadError = complaintsQuery.error || assetsQuery.error || locationsQuery.error;

  return (
    <div className="flex flex-col gap-gutter-lg max-w-6xl mx-auto">
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <h1 className="font-headline text-headline-lg text-light-primary">
              Recurring Fault Detection
            </h1>
            {isManagement && (
              <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm">
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  visibility
                </span>
                Read-Only Oversight
              </span>
            )}
          </div>
          <p className="font-body text-body-md text-light-on-surface-variant mt-gutter-xs">
            Explainable repeat-failure clustering using at least {minOccurrences} related reports
            per asset and category within a configurable {windowDays}-day window.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <label className="flex items-center gap-gutter-xs rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 px-gutter-sm py-gutter-xs shadow-sm">
            <span className="font-label text-label-sm text-light-on-surface-variant">Window:</span>
            <select
              aria-label="Recurrence Time Window"
              value={windowDays}
              onChange={(e) => {
                setWindowDays(Number(e.target.value));
                setWindowMessage(null);
              }}
              className="bg-transparent font-label text-label-md text-light-primary focus:outline-none"
            >
              {WINDOW_OPTIONS.map((days) => (
                <option key={days} value={days}>
                  Last {days} days{days === orgDefaultWindow ? ' (Org default)' : ''}
                </option>
              ))}
            </select>
          </label>

          {isAdmin &&
            (windowDays !== orgDefaultWindow || minOccurrences !== orgDefaultMinOccurrences) && (
            <button
              type="button"
              onClick={handleSaveOrgWindow}
              disabled={savingWindow}
              className="inline-flex items-center gap-gutter-xs min-h-[38px] px-gutter-md rounded-md bg-accent text-on-accent font-label text-label-md hover:opacity-90 disabled:opacity-60 transition-opacity"
            >
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                save
              </span>
              {savingWindow ? 'Saving...' : 'Save as Org Default'}
            </button>
            )}
          <label className="flex items-center gap-gutter-xs rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 px-gutter-sm py-gutter-xs shadow-sm">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Minimum reports:
            </span>
            <select
              aria-label="Minimum related complaints"
              value={minOccurrences}
              onChange={(event) => setMinOccurrences(Number(event.target.value))}
              className="bg-transparent font-label text-label-md text-light-primary focus:outline-none"
            >
              {OCCURRENCE_OPTIONS.map((count) => (
                <option key={count} value={count}>
                  {count} complaints
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {windowMessage && (
        <div
          role={windowMessage.type === 'error' ? 'alert' : 'status'}
          className={`rounded-md p-gutter-md flex items-center justify-between gap-gutter-sm border ${
            windowMessage.type === 'error'
              ? 'bg-light-error-container text-light-on-error-container border-light-error/30'
              : 'bg-success-container text-on-success-container border-light-outline-variant/40'
          }`}
        >
          <span className="font-body text-body-sm">{windowMessage.text}</span>
          <button
            type="button"
            onClick={() => setWindowMessage(null)}
            className="font-label text-label-sm underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Live KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Total Recurring Faults
            </span>
            <span className="material-symbols-outlined text-light-on-surface-variant" aria-hidden="true">
              precision_manufacturing
            </span>
          </div>
          <p className="font-headline text-headline-lg text-light-primary mt-gutter-xs">
            {summary.clusterCount}
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
            Asset and fault-category patterns in {windowDays}d
          </p>
        </div>

        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Critical Recurring Faults
            </span>
            <span className="material-symbols-outlined text-accent" aria-hidden="true">
              repeat
            </span>
          </div>
          <p className="font-headline text-headline-lg text-light-primary mt-gutter-xs">
            {summary.criticalCount}
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
            Safety, critical priority, or extreme recurrence
          </p>
        </div>

        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Assets Affected
            </span>
            <span className="material-symbols-outlined text-light-error" aria-hidden="true">
              warning
            </span>
          </div>
          <p className="font-headline text-headline-lg text-light-primary mt-gutter-xs">
            {summary.flaggedAssets}
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
            Unique assets with a recurring fault
          </p>
        </div>

        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Need Preventive Maintenance
            </span>
            <span className="material-symbols-outlined text-light-on-surface-variant" aria-hidden="true">
              assignment_late
            </span>
          </div>
          <p className="font-headline text-headline-lg text-light-primary mt-gutter-xs">
            {summary.preventiveCount}
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
            Safety, verified-repeat, reopened, or overdue inspection signals
          </p>
        </div>
      </div>

      {/* Filters Toolbar */}
      <section
        aria-label="Filter recurring faults"
        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md shadow-sm flex flex-col gap-gutter-md"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">Search</span>
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Asset code, name, or ticket ID..."
              className="min-h-[38px] px-gutter-sm rounded border border-light-outline-variant bg-light-surface font-body text-body-sm text-light-primary focus:outline-none focus:border-accent"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">Asset</span>
            <select
              aria-label="Filter by asset"
              value={assetFilter}
              onChange={(e) => setAssetFilter(e.target.value)}
              className="min-h-[38px] px-gutter-sm rounded border border-light-outline-variant bg-light-surface font-body text-body-sm text-light-primary focus:outline-none focus:border-accent"
            >
              <option value="ALL">All assets</option>
              {assets.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.asset_code} · {asset.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">Location</span>
            <select
              aria-label="Filter by location"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="min-h-[38px] px-gutter-sm rounded border border-light-outline-variant bg-light-surface font-body text-body-sm text-light-primary focus:outline-none focus:border-accent"
            >
              <option value="ALL">All locations</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">Category</span>
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[38px] px-gutter-sm rounded border border-light-outline-variant bg-light-surface font-body text-body-sm text-light-primary focus:outline-none focus:border-accent"
            >
              <option value="ALL">All categories</option>
              {categoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">Severity</span>
            <select
              aria-label="Filter by severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as 'ALL' | RecurringSeverity)}
              className="min-h-[38px] px-gutter-sm rounded border border-light-outline-variant bg-light-surface font-body text-body-sm text-light-primary focus:outline-none focus:border-accent"
            >
              <option value="ALL">All severities</option>
              {SEVERITY_OPTIONS.map((sev) => (
                <option key={sev} value={sev}>
                  {sev}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-gutter-sm">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Last Reported From
              </span>
              <input
                type="date"
                aria-label="Filter from date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="min-h-[36px] px-gutter-sm rounded border border-light-outline-variant bg-light-surface font-body text-body-sm text-light-primary focus:outline-none focus:border-accent"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Last Reported To
              </span>
              <input
                type="date"
                aria-label="Filter to date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="min-h-[36px] px-gutter-sm rounded border border-light-outline-variant bg-light-surface font-body text-body-sm text-light-primary focus:outline-none focus:border-accent"
              />
            </label>
          </div>

          <div className="flex items-center gap-gutter-sm">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Showing {filteredClusters.length} of {clusters.length} clusters
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-gutter-xs min-h-[34px] px-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-primary hover:bg-light-surface-container transition-colors"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>
      </section>

      {loadError && (
        <ErrorBanner
          title="Unable to analyze recurring faults"
          message={getErrorMessage(loadError)}
          onRetry={() => {
            void complaintsQuery.refetch();
            void assetsQuery.refetch();
            void locationsQuery.refetch();
          }}
        />
      )}

      {isLoading && <LoadingSkeleton rows={5} />}

      {!isLoading && !loadError && clusters.length === 0 && (
        <EmptyState
          icon="verified"
          title="No recurring faults detected"
          description={`No asset has ${minOccurrences} or more complaints in the same category within the last ${windowDays} days. Try lowering the threshold or expanding the time window to inspect longer-term trends.`}
          action={
            <Link
              to="/assets"
              className="inline-flex items-center gap-gutter-xs min-h-[38px] px-gutter-md rounded-md bg-accent text-on-accent font-label text-label-md hover:opacity-90 transition-opacity"
            >
              Open Asset Register
            </Link>
          }
        />
      )}

      {!isLoading && !loadError && clusters.length > 0 && filteredClusters.length === 0 && (
        <EmptyState
          icon="filter_alt_off"
          title="No matching recurring fault clusters"
          description="No detected recurring faults match your current location, category, severity, search, or date filters."
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-gutter-xs min-h-[38px] px-gutter-md rounded-md bg-accent text-on-accent font-label text-label-md hover:opacity-90 transition-opacity"
            >
              Clear Filters
            </button>
          }
        />
      )}

      {!isLoading && !loadError && filteredClusters.length > 0 && (
        <div className="flex flex-col gap-gutter-md">
          {filteredClusters.map((cluster) => {
            const historyExpanded = !collapsedKeys[cluster.key];
            return (
              <article
                key={cluster.key}
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
              >
                <div className="flex flex-wrap items-start justify-between gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <RecurringSeverityBadge severity={cluster.severity} />
                      <span className="font-mono-code text-label-sm px-gutter-sm py-gutter-xs rounded bg-light-surface-container text-light-primary">
                        {cluster.assetCode}
                      </span>
                      <AssetStatusBadge status={cluster.assetStatus} />
                      {cluster.hasSafetyFlag && <SafetyFlagBadge />}
                      <PriorityBadge priority={cluster.highestPriority} />
                    </div>

                    <h2 className="font-title text-title-md text-light-primary mt-gutter-xs">
                      <Link
                        to={`/assets/${cluster.assetId}`}
                        className="hover:text-accent hover:underline transition-colors"
                      >
                        {cluster.assetName}
                      </Link>{' '}
                      <span className="text-light-on-surface-variant font-body">
                        — {cluster.category}
                      </span>
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-gutter-md gap-y-gutter-xs font-body text-body-sm text-light-on-surface-variant">
                      <span className="inline-flex items-center gap-gutter-xs">
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          location_on
                        </span>
                        {cluster.locationName}
                      </span>
                      <span className="inline-flex items-center gap-gutter-xs">
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          schedule
                        </span>
                        First reported: {formatDateShort(cluster.firstReportedAt)}
                      </span>
                      <span className="inline-flex items-center gap-gutter-xs">
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          update
                        </span>
                        Last reported: {formatDateShort(cluster.lastReportedAt)}
                      </span>
                      <span className="inline-flex items-center gap-gutter-xs">
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          analytics
                        </span>
                        {cluster.frequencyLabel}
                      </span>
                      <span className="inline-flex items-center gap-gutter-xs">
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          info
                        </span>
                        Status: {cluster.currentStatusSummary}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-gutter-sm shrink-0">
                    <div className="rounded bg-light-surface-container-low px-gutter-md py-gutter-sm text-center border border-light-outline-variant/40">
                      <span className="block font-headline text-headline-md text-light-primary">
                        {cluster.occurrenceCount}
                      </span>
                      <span className="block font-label text-label-sm text-light-on-surface-variant">
                        Occurrences
                      </span>
                    </div>

                    <Link
                      to={`/assets/${cluster.assetId}`}
                      className="inline-flex items-center gap-gutter-xs min-h-[36px] px-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-primary hover:bg-light-surface-container-low transition-colors"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        qr_code_2
                      </span>
                      Asset Passport
                    </Link>
                  </div>
                </div>

                {/* Explainable Reason & Preventive Recommendation */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
                  <div className="rounded bg-light-surface-container-low border border-light-outline-variant/50 p-gutter-md">
                    <div className="flex items-center gap-gutter-xs font-label text-label-sm text-light-primary">
                      <span className="material-symbols-outlined text-body-md text-accent" aria-hidden="true">
                        rule
                      </span>
                      Why This Pattern Was Flagged
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
                      {cluster.flagExplanation}
                    </p>
                  </div>

                  <div className="rounded bg-warning-container/40 border border-light-outline-variant/50 p-gutter-md">
                    <div className="flex items-center gap-gutter-xs font-label text-label-sm text-light-primary">
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        build_circle
                      </span>
                      Preventive Maintenance Recommendation
                    </div>
                    <ul className="mt-gutter-xs list-disc pl-gutter-lg font-body text-body-sm text-light-on-surface-variant">
                      {cluster.preventiveRecommendations.map((recommendation) => (
                        <li key={recommendation}>{recommendation}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Linked Complaint History */}
                <div className="border-t border-light-outline-variant/40 pt-gutter-sm flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-label text-label-md text-light-primary">
                      Linked Complaint History ({cluster.complaints.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleHistory(cluster.key)}
                      className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-accent hover:underline"
                    >
                      {historyExpanded ? 'Hide History' : 'Show History'}
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        {historyExpanded ? 'expand_less' : 'expand_more'}
                      </span>
                    </button>
                  </div>

                  {historyExpanded && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-light-outline-variant/60 font-label text-label-sm text-light-on-surface-variant">
                            <th className="py-gutter-xs pr-gutter-md">Ticket</th>
                            <th className="py-gutter-xs pr-gutter-md">Issue &amp; Description</th>
                            <th className="py-gutter-xs pr-gutter-md">Priority</th>
                            <th className="py-gutter-xs pr-gutter-md">Safety / Technician</th>
                            <th className="py-gutter-xs pr-gutter-md">Status</th>
                            <th className="py-gutter-xs">Reported</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-light-outline-variant/40 font-body text-body-sm">
                          {cluster.complaints.map((complaint) => (
                            <Fragment key={complaint.id}>
                            <tr className="hover:bg-light-surface-container-low/60">
                              <td className="py-gutter-xs pr-gutter-md whitespace-nowrap">
                                <Link
                                  to={`/complaints/${complaint.id}`}
                                  className="font-mono-code text-label-sm text-accent hover:underline"
                                >
                                  {complaint.ticket_code}
                                </Link>
                              </td>
                              <td className="py-gutter-xs pr-gutter-md text-light-primary">
                                <div className="flex flex-col gap-gutter-xs">
                                  <Link
                                    to={`/complaints/${complaint.id}`}
                                    className="hover:underline"
                                  >
                                    {complaint.title}
                                  </Link>
                                  <span className="max-w-prose text-light-on-surface-variant">
                                    {complaint.description || 'No description provided.'}
                                  </span>
                                </div>
                              </td>
                              <td className="py-gutter-xs pr-gutter-md">
                                <PriorityBadge priority={complaint.priority} />
                              </td>
                              <td className="py-gutter-xs pr-gutter-md">
                                <div className="flex flex-col items-start gap-gutter-xs">
                                  {complaint.is_safety_flagged ? (
                                    <SafetyFlagBadge />
                                  ) : (
                                    <span className="text-light-on-surface-variant">No flag</span>
                                  )}
                                  <span>
                                    {complaint.assigned_technician?.name ?? 'Unassigned'}
                                  </span>
                                </div>
                              </td>
                              <td className="py-gutter-xs pr-gutter-md">
                                <StatusBadge status={complaint.status} />
                              </td>
                              <td className="py-gutter-xs whitespace-nowrap text-light-on-surface-variant">
                                {formatDateShort(complaint.created_at)}
                              </td>
                            </tr>
                            <tr className="border-b border-light-outline-variant/40">
                              <td colSpan={6} className="pb-gutter-sm">
                                <details className="rounded bg-light-surface-container-low px-gutter-sm py-gutter-xs">
                                  <summary className="cursor-pointer font-label text-label-sm text-accent">
                                    Work logs, status changes, and repair verification
                                  </summary>
                                  {historyQuery.isLoading ? (
                                    <p className="py-gutter-sm text-light-on-surface-variant">
                                      Loading complaint repair history...
                                    </p>
                                  ) : historyQuery.error ? (
                                    <p role="alert" className="py-gutter-sm text-light-error">
                                      Unable to load repair history: {getErrorMessage(historyQuery.error)}
                                    </p>
                                  ) : (
                                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md py-gutter-sm">
                                      <div>
                                        <h4 className="font-label text-label-sm text-light-primary">
                                          Work logs
                                        </h4>
                                        {(historyQuery.data?.workLogs ?? [])
                                          .filter((log) => log.complaint_id === complaint.id)
                                          .map((log) => (
                                            <article key={log.id} className="mt-gutter-xs text-body-sm">
                                              <p className="font-label">
                                                {log.technician?.name ?? 'Technician'} · {formatDateTime(log.created_at)}
                                              </p>
                                              <p><strong>Diagnosis:</strong> {log.diagnosis}</p>
                                              <p><strong>Work:</strong> {log.work_performed}</p>
                                              {log.parts_used && <p><strong>Parts:</strong> {log.parts_used}</p>}
                                            </article>
                                          ))}
                                        {(historyQuery.data?.workLogs ?? []).every(
                                          (log) => log.complaint_id !== complaint.id
                                        ) && (
                                          <p className="mt-gutter-xs text-body-sm text-light-on-surface-variant">
                                            No work logs recorded.
                                          </p>
                                        )}
                                      </div>
                                      <div>
                                        <h4 className="font-label text-label-sm text-light-primary">
                                          Status history
                                        </h4>
                                        {(historyQuery.data?.statusHistory ?? [])
                                          .filter((entry) => entry.complaint_id === complaint.id)
                                          .map((entry) => (
                                            <p key={entry.id} className="mt-gutter-xs text-body-sm">
                                              {formatDateTime(entry.created_at)} · {entry.new_status}
                                              {entry.note ? ` — ${entry.note}` : ''}
                                            </p>
                                          ))}
                                        {(historyQuery.data?.statusHistory ?? []).every(
                                          (entry) => entry.complaint_id !== complaint.id
                                        ) && (
                                          <p className="mt-gutter-xs text-body-sm text-light-on-surface-variant">
                                            No status history recorded.
                                          </p>
                                        )}
                                      </div>
                                      <div>
                                        <h4 className="font-label text-label-sm text-light-primary">
                                          Repair verification
                                        </h4>
                                        {(historyQuery.data?.verifications ?? [])
                                          .filter((entry) => entry.complaint_id === complaint.id)
                                          .map((entry) => (
                                            <p key={entry.id} className="mt-gutter-xs text-body-sm">
                                              {formatDateTime(entry.created_at)} · {entry.result}
                                              {entry.verifier?.name ? ` by ${entry.verifier.name}` : ''}
                                              {entry.reason ? ` — ${entry.reason}` : ''}
                                            </p>
                                          ))}
                                        {(historyQuery.data?.verifications ?? []).every(
                                          (entry) => entry.complaint_id !== complaint.id
                                        ) && (
                                          <p className="mt-gutter-xs text-body-sm text-light-on-surface-variant">
                                            No repair verification recorded.
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </details>
                              </td>
                            </tr>
                            </Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
