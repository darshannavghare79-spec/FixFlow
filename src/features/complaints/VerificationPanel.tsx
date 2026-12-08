import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { verifyComplaintRepair } from '@/features/complaints/api';
import { verificationSchema } from '@/lib/validators';
import type { VerificationResult } from '@/types/database';
import { getErrorMessage } from '@/utils/formatters';

interface VerificationPanelProps {
  complaintId: string;
  onCompleted?: () => void;
}

export function VerificationPanel({ complaintId, onCompleted }: VerificationPanelProps) {
  const queryClient = useQueryClient();
  const [rating, setRating] = useState<number>(5);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleAction = async (result: VerificationResult) => {
    if (isSubmitting) return;

    const parsed = verificationSchema.safeParse({
      result,
      rating: result === 'Verified' ? rating : null,
      reason,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Validation failed.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await verifyComplaintRepair({
        complaintId,
        result,
        rating: result === 'Verified' ? rating : null,
        reason: reason.trim() || undefined,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['complaint', complaintId] }),
        queryClient.invalidateQueries({ queryKey: ['complaints'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['shell-counts'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-summary-counts'] }),
      ]);

      onCompleted?.();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to complete verification.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
      <div className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm text-success">Action Needed</span>
        <h2 className="font-headline text-headline-sm text-light-primary">
          Confirm Repair &amp; Feedback
        </h2>
        <p className="font-body text-body-sm text-light-on-surface-variant">
          Verify that the repair resolved the issue, or reopen it with a reason for the technician.
        </p>
      </div>

      {error && <ErrorBanner title="Verification error" message={error} />}

      <div className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-md text-light-on-surface">
          How was the repair quality?
        </span>
        <div className="flex items-center gap-gutter-xs" role="group" aria-label="Rate repair">
          {[1, 2, 3, 4, 5].map((star) => {
            const active = star <= rating;
            return (
              <button
                key={star}
                type="button"
                disabled={isSubmitting}
                aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
                aria-pressed={active}
                onClick={() => setRating(star)}
                className={`w-10 h-10 rounded flex items-center justify-center transition-colors ${
                  active
                    ? 'bg-warning-container text-on-warning-container'
                    : 'bg-light-surface-container-low text-light-on-surface-variant'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-headline-md ${
                    active ? 'material-symbol-filled' : ''
                  }`}
                  aria-hidden="true"
                >
                  star
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <label className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-md text-light-on-surface">
          Comment (required if reopening)
        </span>
        <textarea
          rows={3}
          disabled={isSubmitting}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Verification notes or reason if the fault persists..."
          className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:opacity-60"
        />
      </label>

      <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant/40">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => void handleAction('Verified')}
          className="flex-1 inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-md py-gutter-sm rounded bg-success text-on-success font-label text-label-lg hover:opacity-90 transition-opacity duration-state-change disabled:opacity-60"
        >
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            check_circle
          </span>
          <span>{isSubmitting ? 'Submitting...' : 'Confirm Repair'}</span>
        </button>
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => void handleAction('Reopened')}
          className="inline-flex items-center justify-center min-h-[44px] px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest text-light-error border border-light-outline-variant font-label text-label-lg hover:bg-light-error-container/40 transition-colors duration-state-change disabled:opacity-60"
        >
          Reopen Issue
        </button>
      </div>
    </section>
  );
}
