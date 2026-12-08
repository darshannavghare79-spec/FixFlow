export type OrganizationType = 'Campus' | 'Industry' | 'Office' | 'Other';

export type UserRole = 'Reporter' | 'Admin' | 'Technician' | 'Management';

export type AssetStatus = 'Active' | 'Under Maintenance' | 'Out of Service' | 'Retired';

export type ComplaintPriority = 'Critical' | 'High' | 'Medium' | 'Low';

export type ComplaintStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Assigned'
  | 'In Progress'
  | 'Pending Parts'
  | 'Resolved — Awaiting Verification'
  | 'Closed'
  | 'Reopened';

export type VerificationResult = 'Verified' | 'Reopened';

export interface Organization {
  id: string;
  name: string;
  organization_type: OrganizationType;
  recurring_window_days: number;
  recurring_min_occurrences?: number;
  is_demo: boolean;
  created_at: string;
}

export interface UserProfile {
  id: string;
  organization_id: string;
  name: string;
  email: string;
  role: UserRole;
  department_title: string | null;
  skills: string[];
  created_at: string;
  organization?: Organization;
}

export interface LocationRecord {
  id: string;
  organization_id: string;
  name: string;
  building: string;
  floor: string | null;
  area: string | null;
  created_at: string;
}

export interface Asset {
  id: string;
  organization_id: string;
  asset_code: string;
  name: string;
  category: string;
  location_id: string;
  make_model: string | null;
  installation_date: string | null;
  status: AssetStatus;
  maintenance_interval_days: number | null;
  next_inspection_date: string | null;
  created_at: string;
}

export interface Complaint {
  id: string;
  ticket_code: string;
  organization_id: string;
  reporter_id: string;
  asset_id: string | null;
  location_id: string;
  title: string;
  description: string;
  category: string;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  image_url: string | null;
  assigned_technician_id: string | null;
  due_at: string | null;
  is_safety_flagged: boolean;
  ai_suggested_category: string | null;
  ai_suggested_priority: ComplaintPriority | null;
  ai_suggestion_reason: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  closed_at: string | null;
}

export interface WorkLog {
  id: string;
  complaint_id: string;
  technician_id: string;
  diagnosis: string;
  work_performed: string;
  parts_used: string | null;
  downtime_minutes: number | null;
  repair_cost: number | null;
  is_cost_estimated: boolean;
  evidence_url: string | null;
  created_at: string;
}

export interface StatusHistory {
  id: string;
  complaint_id: string;
  changed_by: string;
  old_status: ComplaintStatus | null;
  new_status: ComplaintStatus;
  note: string | null;
  created_at: string;
}

export interface Verification {
  id: string;
  complaint_id: string;
  verified_by: string;
  result: VerificationResult;
  rating: number | null;
  reason: string | null;
  created_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  complaint_id: string | null;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}
