import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AvailabilityBadge, PriorityBadge, SafetyFlagBadge } from '@/components/shared/Badges';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import {
  assignComplaintTechnician,
  type ComplaintWithRelations,
} from '@/features/complaints/api';
import { FAULT_CATEGORIES } from '@/lib/constants';
import type { ComplaintPriority, UserProfile } from '@/types/database';
import { getErrorMessage } from '@/utils/formatters';
import { recommendTechnicians } from '@/utils/technicianRecommendations';

interface AssignTechnicianModalProps {
  complaint: ComplaintWithRelations;
  technicians: UserProfile[];
  allComplaints: ComplaintWithRelations[];
  onClose: () => void;
  onAssigned?: () => void;
}

const PRIORITIES: ComplaintPriority[] = ['Critical', 'High', 'Medium', 'Low'];

export function AssignTechnicianModal({
  complaint,
  technicians,
  allComplaints,
  onClose,
  onAssigned,
}: AssignTechnicianModalProps) {
  const queryClient = useQueryClient();

  const recommendations = useMemo(
    () =>
      recommendTechnicians({
        technicians,
        activeComplaints: allComplaints,
        complaintCategory: complaint.category,
      }),
    [technicians, allComplaints, complaint.category]
  );

  const [selectedTechId, setSelectedTechId] = useState<string>(
    complaint.assigned_technician_id ?? recommendations[0]?.technician.id ?? ''
  );
  const [priority, setPriority] = useState<ComplaintPriority>(complaint.priority);
  const [category, setCategory] = useState<string>(complaint.category);
  const [note, setNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAssign = async () => {
    if (!selectedTechId || isSubmitting) return;
    setIsSubmitting(true);
    setError(null);

    try {
      await assignComplaintTechnician({
        complaintId: complaint.id,
        technicianId: selectedTechId,
        priority,
        category,
        note: note.trim() || undefined,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['complaints'] }),
        queryClient.invalidateQueries({ queryKey: ['complaint', complaint.id] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['shell-counts'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-summary-counts'] }),
      ]);

      onAssigned?.();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to assign technician.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="assign-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-light-scrim/50"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-xl p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg">
        {/* Header */}
        <div className="flex items-start justify-between gap-gutter-md border-b border-light-outline-variant/40 pb-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                {complaint.ticket_code}
              </span>
              <PriorityBadge priority={complaint.priority} />
              {complaint.is_safety_flagged && <SafetyFlagBadge />}
            </div>
            <h2 id="assign-modal-title" className="font-headline text-headline-md text-light-primary">
              Assign Technician
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {complaint.title} • {complaint.location?.name ?? 'Location unspecified'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            disabled={isSubmitting}
            onClick={onClose}
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-low text-light-on-surface-variant hover:text-light-primary"
          >
            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {error && <ErrorBanner title="Assignment failed" message={error} />}

        {/* Priority & Category Review */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">
              Confirm or Override Priority
            </span>
            <select
              disabled={isSubmitting}
              value={priority}
              onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
              className="min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">
              Confirm or Override Category
            </span>
            <select
              disabled={isSubmitting}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
            >
              {!FAULT_CATEGORIES.includes(category as (typeof FAULT_CATEGORIES)[number]) && (
                <option value={category}>{category}</option>
              )}
              {FAULT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Smart Technician Recommendations */}
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-md text-light-primary">
              Select Technician (Recommended by Skill &amp; Workload)
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Admin makes final decision
            </span>
          </div>

          {recommendations.length === 0 ? (
            <ErrorBanner
              title="No technicians available"
              message="No users with the Technician role were found in your organization."
            />
          ) : (
            <div className="flex flex-col gap-gutter-sm" role="radiogroup" aria-label="Technicians">
              {recommendations.map((rec, index) => {
                const isSelected = selectedTechId === rec.technician.id;
                return (
                  <label
                    key={rec.technician.id}
                    className={`rounded-md border p-gutter-md flex flex-col gap-gutter-xs cursor-pointer transition-colors duration-state-change ${
                      isSelected
                        ? 'border-accent bg-accent-container/40'
                        : 'border-light-outline-variant/60 bg-light-surface-container-low/50 hover:border-accent/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                      <div className="flex items-center gap-gutter-sm">
                        <input
                          type="radio"
                          name="technician"
                          value={rec.technician.id}
                          checked={isSelected}
                          disabled={isSubmitting}
                          onChange={() => setSelectedTechId(rec.technician.id)}
                          className="text-accent focus:ring-accent"
                        />
                        <div className="flex flex-col">
                          <span className="font-title text-title-md text-light-primary">
                            {rec.technician.name}
                            {index === 0 && (
                              <span className="ml-gutter-sm inline-flex items-center px-gutter-xs py-[2px] rounded bg-accent text-on-accent font-label text-label-sm">
                                Top Match
                              </span>
                            )}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {rec.technician.department_title || 'Technician'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-gutter-xs">
                        {rec.skillMatch && (
                          <span className="inline-flex items-center px-gutter-sm py-gutter-xs rounded-full bg-accent-container text-on-accent-container font-label text-label-sm">
                            Skill Match
                          </span>
                        )}
                        <AvailabilityBadge tier={rec.availability} />
                      </div>
                    </div>

                    <p className="font-body text-body-sm text-light-on-surface-variant pl-6">
                      {rec.reasons.join(' • ')}
                    </p>

                    {rec.technician.skills.length > 0 && (
                      <div className="flex flex-wrap gap-gutter-xs pl-6">
                        {rec.technician.skills.map((skill) => (
                          <span
                            key={skill}
                            className="px-gutter-sm py-[2px] rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Optional Assignment Note */}
        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface">
            Assignment note (Optional)
          </span>
          <input
            type="text"
            disabled={isSubmitting}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g., Inspect projector HDMI board before afternoon lecture"
            className="w-full min-h-[42px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-body text-body-md focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
          />
        </label>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-gutter-sm pt-gutter-md border-t border-light-outline-variant/40">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="inline-flex items-center justify-center min-h-[42px] px-gutter-lg py-gutter-xs rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container-low"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!selectedTechId || isSubmitting || recommendations.length === 0}
            onClick={() => void handleAssign()}
            className="inline-flex items-center justify-center gap-gutter-xs min-h-[42px] px-gutter-lg py-gutter-xs rounded bg-accent text-on-accent font-label text-label-lg shadow-sm hover:bg-light-secondary transition-colors duration-state-change disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
              person_add
            </span>
            <span>{isSubmitting ? 'Assigning...' : 'Confirm Assignment'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
