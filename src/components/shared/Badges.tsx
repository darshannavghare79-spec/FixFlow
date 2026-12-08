import { PRIORITY_BADGE_STYLES, STATUS_BADGE_STYLES } from '@/lib/constants';
import type { AssetStatus, ComplaintPriority, ComplaintStatus } from '@/types/database';
import type { RecurringSeverity } from '@/utils/recurrence';
import type { AvailabilityTier } from '@/utils/technicianRecommendations';

export function StatusBadge({ status }: { status: ComplaintStatus }) {
  return (
    <span
      role="status"
      className={`inline-flex items-center px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm whitespace-nowrap ${STATUS_BADGE_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: ComplaintPriority }) {
  return (
    <span
      className={`inline-flex items-center px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm whitespace-nowrap ${PRIORITY_BADGE_STYLES[priority]}`}
    >
      {priority}
    </span>
  );
}

export function SafetyFlagBadge() {
  return (
    <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm whitespace-nowrap">
      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
        health_and_safety
      </span>
      <span>Safety Review</span>
    </span>
  );
}

const AVAILABILITY_STYLES: Record<AvailabilityTier, string> = {
  Available: 'bg-success-container text-on-success-container',
  'Moderate Load': 'bg-warning-container text-on-warning-container',
  'High Load': 'bg-light-error-container text-light-on-error-container',
};

export function AvailabilityBadge({ tier }: { tier: AvailabilityTier }) {
  return (
    <span
      className={`inline-flex items-center px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm whitespace-nowrap ${AVAILABILITY_STYLES[tier]}`}
    >
      {tier}
    </span>
  );
}

const ASSET_STATUS_STYLES: Record<AssetStatus, string> = {
  Active: 'bg-success-container text-on-success-container',
  'Under Maintenance': 'bg-warning-container text-on-warning-container',
  'Out of Service': 'bg-light-error-container text-light-on-error-container',
  Retired: 'bg-light-surface-container text-light-on-surface-variant',
};

export function AssetStatusBadge({ status }: { status: AssetStatus }) {
  return (
    <span
      className={`inline-flex items-center px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm whitespace-nowrap ${ASSET_STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

const RECURRING_SEVERITY_STYLES: Record<RecurringSeverity, string> = {
  Critical: 'bg-light-error-container text-light-on-error-container',
  High: 'bg-warning-container text-on-warning-container',
  Medium: 'bg-accent-container text-on-accent-container',
  Low: 'bg-light-surface-container text-light-on-surface-variant',
};

const RECURRING_SEVERITY_ICONS: Record<RecurringSeverity, string> = {
  Critical: 'emergency_home',
  High: 'warning',
  Medium: 'repeat',
  Low: 'info',
};

export function RecurringSeverityBadge({ severity }: { severity: RecurringSeverity }) {
  return (
    <span
      className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm whitespace-nowrap ${RECURRING_SEVERITY_STYLES[severity]}`}
    >
      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
        {RECURRING_SEVERITY_ICONS[severity]}
      </span>
      <span>{severity} Severity</span>
    </span>
  );
}
