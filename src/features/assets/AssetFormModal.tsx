import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { createAsset, updateAsset } from '@/features/assets/api';
import { useOrgLocations } from '@/features/complaints/api';
import { FAULT_CATEGORIES } from '@/lib/constants';
import { assetSchema, type AssetFormValues } from '@/lib/validators';
import type { Asset, AssetStatus } from '@/types/database';
import { getErrorMessage } from '@/utils/formatters';

interface AssetFormModalProps {
  organizationId: string;
  asset?: Asset | null;
  onClose: () => void;
  onSaved?: (asset: Asset) => void;
}

const ASSET_STATUSES: AssetStatus[] = [
  'Active',
  'Under Maintenance',
  'Out of Service',
  'Retired',
];

export function AssetFormModal({
  organizationId,
  asset,
  onClose,
  onSaved,
}: AssetFormModalProps) {
  const queryClient = useQueryClient();
  const locationsQuery = useOrgLocations(organizationId);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const isEditing = Boolean(asset);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(assetSchema),
    defaultValues: {
      asset_code: asset?.asset_code ?? '',
      name: asset?.name ?? '',
      category: asset?.category ?? FAULT_CATEGORIES[0],
      location_id: asset?.location_id ?? '',
      make_model: asset?.make_model ?? '',
      installation_date: asset?.installation_date ?? '',
      status: asset?.status ?? 'Active',
      maintenance_interval_days: asset?.maintenance_interval_days ?? (undefined as unknown as number | null),
      next_inspection_date: asset?.next_inspection_date ?? '',
    },
  });

  const watchedLocationId = watch('location_id');

  useEffect(() => {
    const locs = locationsQuery.data ?? [];
    if (!watchedLocationId && locs.length > 0) {
      setValue('location_id', locs[0].id);
    }
  }, [locationsQuery.data, watchedLocationId, setValue]);

  const onSubmit = async (values: AssetFormValues) => {
    setSubmitError(null);
    try {
      const saved = isEditing && asset
        ? await updateAsset({
            assetId: asset.id,
            organizationId,
            assetCode: values.asset_code,
            name: values.name,
            category: values.category,
            locationId: values.location_id,
            makeModel: values.make_model,
            installationDate: values.installation_date,
            status: values.status,
            maintenanceIntervalDays: values.maintenance_interval_days ?? null,
            nextInspectionDate: values.next_inspection_date,
          })
        : await createAsset({
            organizationId,
            assetCode: values.asset_code,
            name: values.name,
            category: values.category,
            locationId: values.location_id,
            makeModel: values.make_model,
            installationDate: values.installation_date,
            status: values.status,
            maintenanceIntervalDays: values.maintenance_interval_days ?? null,
            nextInspectionDate: values.next_inspection_date,
          });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['assets'] }),
        queryClient.invalidateQueries({ queryKey: ['assets-with-relations'] }),
        queryClient.invalidateQueries({ queryKey: ['asset-passport'] }),
        queryClient.invalidateQueries({ queryKey: ['complaints'] }),
        queryClient.invalidateQueries({ queryKey: ['complaint'] }),
      ]);

      onSaved?.(saved);
      onClose();
    } catch (err) {
      setSubmitError(getErrorMessage(err, 'Unable to save asset record.'));
    }
  };

  const locations = locationsQuery.data ?? [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="asset-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-light-scrim/50"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex items-start justify-between gap-gutter-md border-b border-light-outline-variant/40 pb-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2 id="asset-modal-title" className="font-headline text-headline-md text-light-primary">
              {isEditing ? `Edit Asset (${asset?.asset_code})` : 'Add New Asset'}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Register equipment details, location, condition, and inspection schedule.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close asset modal"
            disabled={isSubmitting}
            onClick={onClose}
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-low text-light-on-surface-variant hover:text-light-primary"
          >
            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {submitError && <ErrorBanner title="Could not save asset" message={submitError} />}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-gutter-md">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Asset ID / Code *
              </span>
              <input
                type="text"
                disabled={isSubmitting}
                placeholder="e.g., #PRJ-105"
                className="min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-mono text-mono-sm focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
                {...register('asset_code')}
              />
              {errors.asset_code && (
                <span className="font-body text-body-sm text-light-error">
                  {errors.asset_code.message}
                </span>
              )}
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Asset Name *
              </span>
              <input
                type="text"
                disabled={isSubmitting}
                placeholder="e.g., Epson Laser Projector"
                className="min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
                {...register('name')}
              />
              {errors.name && (
                <span className="font-body text-body-sm text-light-error">
                  {errors.name.message}
                </span>
              )}
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Category *</span>
              <select
                disabled={isSubmitting}
                className="min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
                {...register('category')}
              >
                {FAULT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              {errors.category && (
                <span className="font-body text-body-sm text-light-error">
                  {errors.category.message}
                </span>
              )}
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">Location *</span>
              <select
                disabled={isSubmitting || locations.length === 0}
                className="min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
                {...register('location_id')}
              >
                <option value="">Select location...</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
              {errors.location_id && (
                <span className="font-body text-body-sm text-light-error">
                  {errors.location_id.message}
                </span>
              )}
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Condition / Status *
              </span>
              <select
                disabled={isSubmitting}
                className="min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
                {...register('status')}
              >
                {ASSET_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Make / Model
              </span>
              <input
                type="text"
                disabled={isSubmitting}
                placeholder="e.g., Epson EB-L530U"
                className="min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
                {...register('make_model')}
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Installation Date
              </span>
              <input
                type="date"
                disabled={isSubmitting}
                className="min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
                {...register('installation_date')}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Maintenance Interval (Days)
              </span>
              <input
                type="number"
                min={1}
                disabled={isSubmitting}
                placeholder="e.g., 90"
                className="min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
                {...register('maintenance_interval_days')}
              />
              {errors.maintenance_interval_days && (
                <span className="font-body text-body-sm text-light-error">
                  {errors.maintenance_interval_days.message}
                </span>
              )}
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Next Scheduled Inspection
              </span>
              <input
                type="date"
                disabled={isSubmitting}
                className="min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
                {...register('next_inspection_date')}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-gutter-sm pt-gutter-md border-t border-light-outline-variant/40">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="min-h-[42px] px-gutter-lg py-gutter-xs rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || locations.length === 0}
              className="inline-flex items-center gap-gutter-xs min-h-[42px] px-gutter-lg py-gutter-xs rounded bg-accent text-on-accent font-label text-label-lg shadow-sm hover:bg-light-secondary transition-colors disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                save
              </span>
              <span>{isSubmitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Asset'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
