import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AssetStatusBadge } from '@/components/shared/Badges';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { AssetFormModal } from '@/features/assets/AssetFormModal';
import { useOrgAssetsWithRelations, type AssetWithLocation } from '@/features/assets/api';
import { useAuth } from '@/features/auth/AuthContext';
import { useOrgLocations } from '@/features/complaints/api';
import { FAULT_CATEGORIES } from '@/lib/constants';
import type { Asset, AssetStatus } from '@/types/database';
import { formatDateShort, getErrorMessage } from '@/utils/formatters';

const ASSET_STATUSES: AssetStatus[] = [
  'Active',
  'Under Maintenance',
  'Out of Service',
  'Retired',
];

export function AssetRegisterPage() {
  const { profile } = useAuth();
  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AssetStatus>('ALL');
  const [locationFilter, setLocationFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);

  const assetsQuery = useOrgAssetsWithRelations(profile?.organization_id);
  const locationsQuery = useOrgLocations(profile?.organization_id);

  const assets = assetsQuery.data ?? [];
  const locations = locationsQuery.data ?? [];
  const isAdmin = profile?.role === 'Admin';

  const summary = useMemo(() => {
    let active = 0;
    let maintenance = 0;
    let unavailable = 0;
    for (const a of assets) {
      if (a.status === 'Active') active += 1;
      else if (a.status === 'Under Maintenance') maintenance += 1;
      else unavailable += 1;
    }
    return { total: assets.length, active, maintenance, unavailable };
  }, [assets]);

  const filteredAssets = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return assets.filter((a: AssetWithLocation) => {
      if (categoryFilter !== 'ALL' && a.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (locationFilter !== 'ALL' && a.location_id !== locationFilter) return false;
      if (!q) return true;
      const haystack = [
        a.asset_code,
        a.name,
        a.make_model ?? '',
        a.category,
        a.location?.name ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [assets, searchText, categoryFilter, statusFilter, locationFilter]);

  if (!profile) return null;

  const resetFilters = () => {
    setSearchText('');
    setCategoryFilter('ALL');
    setStatusFilter('ALL');
    setLocationFilter('ALL');
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-primary">Asset Register</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Manage organization equipment, condition status, and maintenance history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          {profile.role !== 'Management' && (
            <Link
              to="/qr-passport"
              className="inline-flex items-center gap-gutter-xs min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest text-light-primary border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low"
            >
              <span className="material-symbols-outlined text-headline-md text-accent" aria-hidden="true">
                qr_code_scanner
              </span>
              <span>QR Lookup</span>
            </Link>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditingAsset(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-gutter-xs min-h-[42px] px-gutter-lg py-gutter-xs rounded bg-accent text-on-accent font-label text-label-lg shadow-sm hover:bg-light-secondary transition-colors"
            >
              <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                add_circle
              </span>
              <span>Add Asset</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md shadow-sm flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">Total Assets</span>
          <span className="font-display text-headline-lg text-light-primary tabular-nums">
            {assetsQuery.isLoading ? '—' : summary.total}
          </span>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md shadow-sm flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">Active</span>
          <span className="font-display text-headline-lg text-success tabular-nums">
            {assetsQuery.isLoading ? '—' : summary.active}
          </span>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md shadow-sm flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Under Maintenance
          </span>
          <span className="font-display text-headline-lg text-warning tabular-nums">
            {assetsQuery.isLoading ? '—' : summary.maintenance}
          </span>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md shadow-sm flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Out of Service / Retired
          </span>
          <span className="font-display text-headline-lg text-light-error tabular-nums">
            {assetsQuery.isLoading ? '—' : summary.unavailable}
          </span>
        </article>
      </div>

      {/* Filter Bar */}
      <section
        aria-label="Filter assets"
        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-md shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm"
      >
        <label className="relative flex items-center">
          <span className="sr-only">Search assets</span>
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
            placeholder="Search ID, name, or model..."
            className="w-full min-h-[40px] pl-10 pr-gutter-md py-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:bg-light-surface-container-lowest focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
          />
        </label>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
        >
          <option value="ALL">All Categories</option>
          {FAULT_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by condition"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | AssetStatus)}
          className="min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
        >
          <option value="ALL">All Conditions</option>
          {ASSET_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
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
      </section>

      {/* Asset Table */}
      {assetsQuery.isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : assetsQuery.isError ? (
        <ErrorBanner
          title="Unable to load assets"
          message={getErrorMessage(assetsQuery.error)}
          onRetry={() => void assetsQuery.refetch()}
        />
      ) : filteredAssets.length === 0 ? (
        <EmptyState
          icon="inventory_2"
          title={assets.length === 0 ? 'No assets registered yet' : 'No assets match your filters'}
          description={
            assets.length === 0
              ? 'Register equipment assets to track repair histories and QR equipment passports.'
              : 'Try clearing your search or filter selections.'
          }
          action={
            assets.length > 0 ? (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest text-light-primary border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low"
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
                  Asset ID
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Equipment &amp; Model
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Category
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Location
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Condition
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant whitespace-nowrap">
                  Installed
                </th>
                <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface-variant text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/40">
              {filteredAssets.map((asset) => (
                <tr
                  key={asset.id}
                  className="hover:bg-light-surface-container-low/60 transition-colors duration-state-change"
                >
                  <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                    <Link to={`/assets/${asset.id}`} className="hover:text-accent hover:underline">
                      {asset.asset_code}
                    </Link>
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    <div className="flex flex-col gap-gutter-xs">
                      <Link
                        to={`/assets/${asset.id}`}
                        className="font-label text-label-lg text-light-on-surface hover:text-accent hover:underline"
                      >
                        {asset.name}
                      </Link>
                      {asset.make_model && (
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {asset.make_model}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface">
                    {asset.category}
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface">
                    {asset.location?.name ?? 'Unspecified'}
                  </td>
                  <td className="px-gutter-md py-gutter-md">
                    <AssetStatusBadge status={asset.status} />
                  </td>
                  <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                    {asset.installation_date ? formatDateShort(asset.installation_date) : '—'}
                  </td>
                  <td className="px-gutter-md py-gutter-md text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-gutter-sm">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAsset(asset);
                            setModalOpen(true);
                          }}
                          className="min-h-[34px] px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low text-light-primary border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container"
                        >
                          Edit
                        </button>
                      )}
                      <Link
                        to={`/assets/${asset.id}`}
                        className="font-label text-label-md text-accent hover:underline"
                      >
                        View Details
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && isAdmin && (
        <AssetFormModal
          organizationId={profile.organization_id}
          asset={editingAsset}
          onClose={() => {
            setModalOpen(false);
            setEditingAsset(null);
          }}
        />
      )}
    </div>
  );
}
