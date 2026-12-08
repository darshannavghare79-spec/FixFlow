import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { ImageDropzone } from '@/components/shared/ImageDropzone';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { createWorkLogWithOptionalEvidence } from '@/features/complaints/api';
import { workLogSchema, type WorkLogFormValues } from '@/lib/validators';
import { getErrorMessage } from '@/utils/formatters';

interface WorkLogFormProps {
  organizationId: string;
  complaintId: string;
  technicianId: string;
  onSuccess?: () => void;
  onCancel?: () => void;
}

export function WorkLogForm({
  organizationId,
  complaintId,
  technicianId,
  onSuccess,
  onCancel,
}: WorkLogFormProps) {
  const queryClient = useQueryClient();
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [markResolved, setMarkResolved] = useState(true);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(workLogSchema),
    defaultValues: {
      diagnosis: '',
      work_performed: '',
      parts_used: '',
      downtime_minutes: undefined as unknown as number | null | undefined,
      repair_cost: undefined as unknown as number | null | undefined,
      is_cost_estimated: false,
    },
  });

  const onSubmit = async (values: WorkLogFormValues) => {
    setSubmitError(null);
    setSuccessMessage(null);

    try {
      await createWorkLogWithOptionalEvidence({
        organizationId,
        complaintId,
        technicianId,
        diagnosis: values.diagnosis,
        workPerformed: values.work_performed,
        partsUsed: values.parts_used,
        downtimeMinutes: values.downtime_minutes ?? null,
        repairCost: values.repair_cost ?? null,
        isCostEstimated: values.is_cost_estimated,
        evidenceFile,
        markResolved,
      });

      reset();
      setEvidenceFile(null);
      setSuccessMessage(
        markResolved
          ? 'Work log saved and task submitted for verification.'
          : 'Work log saved.'
      );

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['complaints'] }),
        queryClient.invalidateQueries({ queryKey: ['complaint', complaintId] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['shell-counts'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-summary-counts'] }),
      ]);

      onSuccess?.();
    } catch (err) {
      setSubmitError(getErrorMessage(err, 'Unable to save work log.'));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-gutter-md">
      {submitError && <ErrorBanner title="Work log failed" message={submitError} />}

      {successMessage && (
        <div
          role="status"
          className="rounded bg-success-container text-on-success-container p-gutter-sm font-body text-body-sm"
        >
          {successMessage}
        </div>
      )}

      <label className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-md text-light-on-surface">Diagnosis *</span>
        <textarea
          rows={2}
          disabled={isSubmitting}
          placeholder="What caused the fault? (e.g., Worn HDMI cable at podium)"
          className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:opacity-60"
          {...register('diagnosis')}
        />
        {errors.diagnosis && (
          <span className="font-body text-body-sm text-light-error">
            {errors.diagnosis.message}
          </span>
        )}
      </label>

      <label className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-md text-light-on-surface">
          Repair Notes / Work Performed *
        </span>
        <textarea
          rows={3}
          disabled={isSubmitting}
          placeholder="Describe repair steps, testing, and verification..."
          className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:opacity-60"
          {...register('work_performed')}
        />
        {errors.work_performed && (
          <span className="font-body text-body-sm text-light-error">
            {errors.work_performed.message}
          </span>
        )}
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
        <label className="flex flex-col gap-gutter-xs sm:col-span-1">
          <span className="font-label text-label-md text-light-on-surface">
            Work Duration (min)
          </span>
          <input
            type="number"
            min={0}
            disabled={isSubmitting}
            placeholder="e.g., 45"
            className="w-full min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:opacity-60"
            {...register('downtime_minutes')}
          />
          {errors.downtime_minutes && (
            <span className="font-body text-body-sm text-light-error">
              {errors.downtime_minutes.message}
            </span>
          )}
        </label>

        <label className="flex flex-col gap-gutter-xs sm:col-span-2">
          <span className="font-label text-label-md text-light-on-surface">
            Parts Used (Optional)
          </span>
          <input
            type="text"
            disabled={isSubmitting}
            placeholder="e.g., HDMI 2.0 5m cable, lamp module"
            className="w-full min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:opacity-60"
            {...register('parts_used')}
          />
          {errors.parts_used && (
            <span className="font-body text-body-sm text-light-error">
              {errors.parts_used.message}
            </span>
          )}
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm items-end">
        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface">
            Repair Cost USD (Optional)
          </span>
          <input
            type="number"
            min={0}
            step="0.01"
            disabled={isSubmitting}
            placeholder="e.g., 120.00"
            className="w-full min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:opacity-60"
            {...register('repair_cost')}
          />
        </label>

        <label className="inline-flex items-center gap-gutter-sm min-h-[40px] px-gutter-sm cursor-pointer">
          <input
            type="checkbox"
            disabled={isSubmitting}
            className="rounded border-light-outline-variant text-accent focus:ring-accent"
            {...register('is_cost_estimated')}
          />
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Cost is an estimate
          </span>
        </label>
      </div>

      <div className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-md text-light-on-surface">
          Repair Evidence Photo (Optional)
        </span>
        <ImageDropzone
          file={evidenceFile}
          onFileChange={setEvidenceFile}
          label="Upload repair photo or drag it here"
          disabled={isSubmitting}
        />
      </div>

      <label className="rounded bg-light-surface-container-low border border-light-outline-variant/60 p-gutter-md flex items-center gap-gutter-sm cursor-pointer">
        <input
          type="checkbox"
          checked={markResolved}
          disabled={isSubmitting}
          onChange={(e) => setMarkResolved(e.target.checked)}
          className="rounded border-light-outline-variant text-accent focus:ring-accent"
        />
        <span className="font-label text-label-md text-light-primary">
          Mark repair as Resolved — Awaiting Verification upon saving
        </span>
      </label>

      <div className="flex flex-wrap items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant/40">
        {onCancel && (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="inline-flex items-center justify-center min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center justify-center gap-gutter-xs min-h-[42px] px-gutter-lg py-gutter-xs rounded bg-accent text-on-accent font-label text-label-md shadow-sm hover:bg-light-secondary transition-colors disabled:opacity-60"
        >
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            {markResolved ? 'task_alt' : 'save'}
          </span>
          <span>
            {isSubmitting
              ? 'Saving...'
              : markResolved
                ? 'Submit for Verification'
                : 'Save Work Log'}
          </span>
        </button>
      </div>
    </form>
  );
}
