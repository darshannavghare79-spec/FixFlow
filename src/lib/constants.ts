import type { ComplaintPriority, ComplaintStatus, UserRole } from '@/types/database';

export interface NavItemConfig {
  label: string;
  to: string;
  icon: string;
  roles: UserRole[];
  badgeKey?: 'complaints' | 'notifications';
}

export const ROLE_NAV_ITEMS: NavItemConfig[] = [
  {
    label: 'Dashboard',
    to: '/dashboard',
    icon: 'dashboard',
    roles: ['Reporter', 'Admin', 'Technician', 'Management'],
  },
  {
    label: 'Report a Problem',
    to: '/report',
    icon: 'add_circle',
    roles: ['Reporter', 'Admin'],
  },
  {
    label: 'My Complaints',
    to: '/my-complaints',
    icon: 'assignment',
    roles: ['Reporter'],
    badgeKey: 'complaints',
  },
  {
    label: 'Complaint Queue',
    to: '/admin/complaints',
    icon: 'inbox',
    roles: ['Admin'],
    badgeKey: 'complaints',
  },
  {
    label: 'Assigned Tasks',
    to: '/technician/tasks',
    icon: 'engineering',
    roles: ['Technician'],
    badgeKey: 'complaints',
  },
  {
    label: 'Asset Register',
    to: '/assets',
    icon: 'inventory_2',
    roles: ['Admin', 'Technician', 'Management'],
  },
  {
    label: 'Scan QR Code',
    to: '/qr-passport',
    icon: 'qr_code_scanner',
    roles: ['Reporter', 'Admin', 'Technician'],
  },
  {
    label: 'Recurring Faults',
    to: '/recurring-faults',
    icon: 'warning',
    roles: ['Admin', 'Technician', 'Management'],
  },
  {
    label: 'Analytics & Reports',
    to: '/analytics',
    icon: 'bar_chart',
    roles: ['Admin', 'Management'],
  },
  {
    label: 'Notifications',
    to: '/notifications',
    icon: 'notifications',
    roles: ['Reporter', 'Admin', 'Technician'],
    badgeKey: 'notifications',
  },
  {
    label: 'Org & Settings',
    to: '/settings',
    icon: 'settings',
    roles: ['Reporter', 'Admin', 'Technician', 'Management'],
  },
];

export const ROLE_PORTAL_LABELS: Record<UserRole, string> = {
  Reporter: 'Reporter Portal',
  Admin: 'Admin Console',
  Technician: 'Technician Portal',
  Management: 'Executive View',
};

export const STATUS_BADGE_STYLES: Record<ComplaintStatus, string> = {
  Submitted: 'bg-light-surface-container text-light-on-surface',
  'Under Review': 'bg-accent-container text-on-accent-container',
  Assigned: 'bg-accent-container text-on-accent-container',
  'In Progress': 'bg-warning-container text-on-warning-container',
  'Pending Parts': 'bg-warning-container text-on-warning-container',
  'Resolved — Awaiting Verification': 'bg-success-container text-on-success-container',
  Closed: 'bg-success-container text-on-success-container',
  Reopened: 'bg-light-error-container text-light-on-error-container',
};

export const PRIORITY_BADGE_STYLES: Record<ComplaintPriority, string> = {
  Critical: 'bg-light-error-container text-light-on-error-container',
  High: 'bg-warning-container text-on-warning-container',
  Medium: 'bg-accent-container text-on-accent-container',
  Low: 'bg-light-surface-container text-light-on-surface-variant',
};

export const FAULT_CATEGORIES = [
  'Projectors & Classroom IT',
  'AC, Heating & Ventilation',
  'Lights & Electrical Outlets',
  'Water, Sinks & Leaks',
  'Doors, Desks & Furniture',
  'Safety & Structural',
] as const;

export interface DemoAccountPreset {
  role: UserRole;
  title: string;
  personaName: string;
  subtitle: string;
  email: string;
  icon: string;
  summary: string;
}

export const DEMO_ACCOUNTS: DemoAccountPreset[] = [
  {
    role: 'Reporter',
    title: 'Reporter',
    personaName: 'Maya Lin',
    subtitle: 'Faculty • Northbridge Univ.',
    email: 'reporter@fixflow.demo',
    icon: 'person',
    summary: 'Submit faults, scan asset QR codes, track status, and verify repairs.',
  },
  {
    role: 'Admin',
    title: 'Administrator',
    personaName: 'Jordan Hayes',
    subtitle: 'Facilities Coordinator',
    email: 'admin@fixflow.demo',
    icon: 'admin_panel_settings',
    summary: 'Triage complaints, set priorities, assign technicians, and manage assets.',
  },
  {
    role: 'Technician',
    title: 'Technician',
    personaName: 'David Miller',
    subtitle: 'Senior AV & HVAC Tech',
    email: 'tech@fixflow.demo',
    icon: 'engineering',
    summary: 'Inspect assigned tasks, check asset history, log work, and resolve issues.',
  },
  {
    role: 'Management',
    title: 'Management',
    personaName: 'Dr. Priya Nair',
    subtitle: 'VP Campus Operations',
    email: 'management@fixflow.demo',
    icon: 'monitoring',
    summary: 'Read-only oversight of downtime, resolution time, costs, and repeat faults.',
  },
];
