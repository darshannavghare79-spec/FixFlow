import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { PriorityBadge, SafetyFlagBadge } from '@/components/shared/Badges';
import { ImageDropzone } from '@/components/shared/ImageDropzone';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { useAuth } from '@/features/auth/AuthContext';
import {
  createComplaintWithOptionalImage,
  useOrgAssets,
  useOrgLocations,
} from '@/features/complaints/api';
import { FAULT_CATEGORIES } from '@/lib/constants';
import { faultReportSchema, type FaultReportFormValues } from '@/lib/validators';
import type { Complaint } from '@/types/database';
import { getErrorMessage } from '@/utils/formatters';
import { suggestPriorityAndSafety } from '@/utils/priorityRules';

export function ReportProblemPage() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedComplaint, setSubmittedComplaint] = useState<Complaint | null>(null);
  const isSubmittingLockRef = useRef(false);

  const initialCategoryParam = searchParams.get('category');
  const initialAssetParam = searchParams.get('assetId');

  const defaultCategory = useMemo(() => {
    if (
      initialCategoryParam &&
      FAULT_CATEGORIES.includes(initialCategoryParam as (typeof FAULT_CATEGORIES)[number])
    ) {
      return initialCategoryParam;
    }
    return FAULT_CATEGORIES[0];
  }, [initialCategoryParam]);

  const locationsQuery = useOrgLocations(profile?.organization_id);
  const assetsQuery = useOrgAssets(profile?.organization_id);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FaultReportFormValues>({
    resolver: zodResolver(faultReportSchema),
    defaultValues: {
      title: '',
      category: defaultCategory,
      description: '',
      location_id: '',
      asset_id: initialAssetParam || '',
    },
  });

  const watchedTitle = watch('title');
  const watchedDescription = watch('description');
  const watchedCategory = watch('category');
  const watchedLocationId = watch('location_id');
  const watchedAssetId = watch('asset_id');

  // Auto-select first location or matching asset's location once loaded
  useEffect(() => {
    const locations = locationsQuery.data ?? [];
    const assets = assetsQuery.data ?? [];
    if (locations.length === 0) return;

    if (initialAssetParam) {
      const matchedAsset = assets.find((a) => a.id === initialAssetParam);
      if (matchedAsset) {
        setValue('asset_id', matchedAsset.id);
        setValue('location_id', matchedAsset.location_id);
        if (FAULT_CATEGORIES.includes(matchedAsset.category as (typeof FAULT_CATEGORIES)[number])) {
          setValue('category', matchedAsset.category);
        }
        return;
      }
    }

    if (!watchedLocationId) {
      setValue('location_id', locations[0].id);
    }
  }, [locationsQuery.data, assetsQuery.data, initialAssetParam, watchedLocationId, setValue]);

  // If user selects an asset, sync location to that asset's location for accuracy
  const handleAssetChange = (nextAssetId: string) => {
    setValue('asset_id', nextAssetId);
    if (!nextAssetId) return;
    const matched = (assetsQuery.data ?? []).find((a) => a.id === nextAssetId);
    if (matched) {
      setValue('location_id', matched.location_id);
    }
  };

  const priorityPreview = useMemo(
    () =>
      suggestPriorityAndSafety({
        title: watchedTitle || '',
        description: watchedDescription || '',
        category: watchedCategory || defaultCategory,
      }),
    [watchedTitle, watchedDescription, watchedCategory, defaultCategory]
  );

  if (!profile) return null;

  const onSubmit = async (values: FaultReportFormValues) => {
    if (isSubmittingLockRef.current) return;
    isSubmittingLockRef.current = true;
    setSubmitError(null);

    try {
      const created = await createComplaintWithOptionalImage({
        organizationId: profile.organization_id,
        reporterId: profile.id,
        title: values.title,
        description: values.description ?? '',
        category: values.category,
        locationId: values.location_id,
        assetId: values.asset_id || null,
        imageFile,
      });

      setSubmittedComplaint(created);
      void queryClient.invalidateQueries({ queryKey: ['complaints'] });
      void queryClient.invalidateQueries({ queryKey: ['shell-counts'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary-counts'] });
    } catch (err) {
      setSubmitError(
        getErrorMessage(err, 'Unable to submit your fault report. Please try again.')
      );
    } finally {
      isSubmittingLockRef.current = false;
    }
  };

  const handleReportAnother = () => {
    setSubmittedComplaint(null);
    setImageFile(null);
    setSubmitError(null);
    reset({
      title: '',
      category: defaultCategory,
      description: '',
      location_id: locationsQuery.data?.[0]?.id ?? '',
      asset_id: '',
    });
  };

  if (locationsQuery.isLoading || assetsQuery.isLoading) {
    return (
      <div className="max-w-5xl w-full mx-auto flex flex-col gap-gutter-lg">
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (locationsQuery.isError || assetsQuery.isError) {
    const errMessage = getErrorMessage(
      locationsQuery.error || assetsQuery.error,
      'Unable to load campus locations and equipment.'
    );
    return (
      <div className="max-w-5xl w-full mx-auto flex flex-col gap-gutter-lg">
        <ErrorBanner
          title="Could not load form options"
          message={errMessage}
          onRetry={() => {
            void locationsQuery.refetch();
            void assetsQuery.refetch();
          }}
        />
      </div>
    );
  }

  const locations = locationsQuery.data ?? [];
  const assets = assetsQuery.data ?? [];

  if (submittedComplaint) {
    return (
      <div className="max-w-5xl w-full mx-auto flex flex-col gap-gutter-xl">
        <section
          aria-live="polite"
          className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-xl shadow-sm flex flex-col items-center text-center gap-gutter-md"
        >
          <span className="w-14 h-14 rounded-full bg-success-container text-on-success-container flex items-center justify-center">
            <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
              check_circle
            </span>
          </span>
          <div className="flex flex-col gap-gutter-xs max-w-prose">
            <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
              Ticket {submittedComplaint.ticket_code}
            </span>
            <h1 className="font-headline text-headline-md text-light-primary">
              Your problem report has been submitted
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant text-balance">
              We&apos;ve notified the {profile.organization?.name ?? 'Organization'} Maintenance Team.
              You will receive updates as soon as a technician is assigned.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
            <PriorityBadge priority={submittedComplaint.priority} />
            {submittedComplaint.is_safety_flagged && <SafetyFlagBadge />}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-gutter-md pt-gutter-sm">
            <Link
              to={`/complaints/${submittedComplaint.id}`}
              className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-accent text-on-accent font-label text-label-lg hover:bg-light-secondary transition-colors duration-state-change"
            >
              <span>Track Complaint</span>
            </Link>
            <button
              type="button"
              onClick={handleReportAnother}
              className="inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-light-surface-container-lowest text-light-primary border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low transition-colors duration-state-change"
            >
              Report Another Issue
            </button>
            <Link
              to="/my-complaints"
              className="inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low transition-colors duration-state-change"
            >
              View My Complaints
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-5xl w-full mx-auto flex flex-col gap-gutter-xl">
      {/* Page Heading */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-primary">
            Report a Maintenance Problem
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Tell us what is wrong and where it is located. No technical terms needed.
          </p>
        </div>
        <Link
          to="/qr-passport"
          className="inline-flex items-center gap-gutter-sm min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest text-light-primary border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-headline-md text-accent" aria-hidden="true">
            qr_code_scanner
          </span>
          <span>Scan QR Instead</span>
        </Link>
      </div>

      {submitError && <ErrorBanner title="Submission failed" message={submitError} />}

      {locations.length === 0 && (
        <ErrorBanner
          title="No locations configured"
          message="Your organization has no locations yet. Ask an administrator to add a location in Org & Settings."
        />
      )}

      {/* Stitch 3-Section Form Card */}
      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg lg:p-gutter-xl shadow-sm flex flex-col gap-gutter-xl"
      >
        {/* Section 1: What happened? */}
        <section className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs border-b border-light-outline-variant/40 pb-gutter-sm">
            <h2 className="font-title text-title-md text-light-primary">1. What is the problem?</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Give a short summary and pick the closest category.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Problem title *
              </span>
              <input
                type="text"
                disabled={isSubmitting}
                placeholder="e.g., Projector screen flickering"
                className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:opacity-60"
                {...register('title')}
              />
              {errors.title ? (
                <span className="font-body text-body-sm text-light-error">
                  {errors.title.message}
                </span>
              ) : (
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  A short, clear title helps us route it faster
                </span>
              )}
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Problem category *
              </span>
              <select
                disabled={isSubmitting}
                className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:opacity-60"
                {...register('category')}
              >
                {FAULT_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
              {errors.category ? (
                <span className="font-body text-body-sm text-light-error">
                  {errors.category.message}
                </span>
              ) : (
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  FixFlow automatically alerts the right team
                </span>
              )}
            </label>
          </div>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">Description</span>
            <textarea
              rows={3}
              disabled={isSubmitting}
              placeholder="Share any helpful details (e.g., started this morning, makes a buzzing sound, affects half the room)..."
              className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:opacity-60"
              {...register('description')}
            />
            {errors.description && (
              <span className="font-body text-body-sm text-light-error">
                {errors.description.message}
              </span>
            )}
          </label>

          {/* Explainable Priority & Safety Preview (PRD Section 7) */}
          <div className="rounded bg-light-surface-container-low border border-light-outline-variant/60 p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-primary">
                Suggested Priority Preview
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                {priorityPreview.reason} (An administrator reviews final priority.)
              </span>
            </div>
            <div className="flex items-center gap-gutter-sm shrink-0">
              <PriorityBadge priority={priorityPreview.suggestedPriority} />
              {priorityPreview.isSafetyFlagged && <SafetyFlagBadge />}
            </div>
          </div>
        </section>

        {/* Section 2: Where is it? */}
        <section className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs border-b border-light-outline-variant/40 pb-gutter-sm">
            <h2 className="font-title text-title-md text-light-primary">2. Where is the issue?</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Select the building/room and optional equipment tag.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Location / Room *
              </span>
              <select
                disabled={isSubmitting || locations.length === 0}
                className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:opacity-60"
                {...register('location_id')}
              >
                <option value="">Select a location...</option>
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

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Equipment (Optional)
              </span>
              <select
                disabled={isSubmitting}
                value={watchedAssetId ?? ''}
                onChange={(e) => handleAssetChange(e.target.value)}
                className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:opacity-60"
              >
                <option value="">Not linked to specific equipment</option>
                {assets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.name} ({asset.asset_code})
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        {/* Section 3: Photo Upload */}
        <section className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs border-b border-light-outline-variant/40 pb-gutter-sm">
            <h2 className="font-title text-title-md text-light-primary">
              3. Add a photo (Optional)
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              A quick photo helps technicians bring the right tools on the first visit.
            </p>
          </div>

          <ImageDropzone
            file={imageFile}
            onFileChange={setImageFile}
            disabled={isSubmitting}
          />
        </section>

        {/* Form Actions */}
        <div className="flex flex-wrap items-center justify-end gap-gutter-md pt-gutter-md border-t border-light-outline-variant/40">
          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low transition-colors duration-state-change"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={isSubmitting || locations.length === 0}
            className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-xl py-gutter-sm rounded bg-accent text-on-accent font-label text-label-lg shadow-sm hover:bg-light-secondary transition-colors duration-state-change disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
              {isSubmitting ? 'hourglass_top' : 'send'}
            </span>
            <span>{isSubmitting ? 'Submitting Report...' : 'Submit Problem Report'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
