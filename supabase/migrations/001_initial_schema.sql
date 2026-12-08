-- FixFlow Initial Schema (PRD Section 10 + Stitch Design Extensions)
-- Creates core enums, tables, sequences, and performance indexes.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.organization_type AS ENUM ('Campus', 'Industry', 'Office', 'Other');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('Reporter', 'Admin', 'Technician', 'Management');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.asset_status AS ENUM ('Active', 'Under Maintenance', 'Out of Service', 'Retired');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.complaint_priority AS ENUM ('Critical', 'High', 'Medium', 'Low');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.complaint_status AS ENUM (
    'Submitted',
    'Under Review',
    'Assigned',
    'In Progress',
    'Pending Parts',
    'Resolved — Awaiting Verification',
    'Closed',
    'Reopened'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.verification_result AS ENUM ('Verified', 'Reopened');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- ---------------------------------------------------------------------------
-- Sequences
-- ---------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.complaint_ticket_seq START WITH 2050;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  organization_type public.organization_type NOT NULL DEFAULT 'Campus',
  recurring_window_days integer NOT NULL DEFAULT 30 CHECK (recurring_window_days BETWEEN 1 AND 365),
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL,
  role public.user_role NOT NULL,
  department_title text,
  skills text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, email)
);

CREATE TABLE IF NOT EXISTS public.locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  building text NOT NULL,
  floor text,
  area text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  asset_code text NOT NULL,
  name text NOT NULL,
  category text NOT NULL,
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE RESTRICT,
  make_model text,
  installation_date date,
  status public.asset_status NOT NULL DEFAULT 'Active',
  maintenance_interval_days integer CHECK (maintenance_interval_days IS NULL OR maintenance_interval_days > 0),
  next_inspection_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, asset_code)
);

CREATE TABLE IF NOT EXISTS public.complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code text NOT NULL,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  asset_id uuid REFERENCES public.assets(id) ON DELETE SET NULL,
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE RESTRICT,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL,
  priority public.complaint_priority NOT NULL DEFAULT 'Medium',
  status public.complaint_status NOT NULL DEFAULT 'Submitted',
  image_url text,
  assigned_technician_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  due_at timestamptz,
  is_safety_flagged boolean NOT NULL DEFAULT false,
  ai_suggested_category text,
  ai_suggested_priority public.complaint_priority,
  ai_suggestion_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  closed_at timestamptz,
  UNIQUE (organization_id, ticket_code)
);

CREATE TABLE IF NOT EXISTS public.work_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  technician_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  diagnosis text NOT NULL,
  work_performed text NOT NULL,
  parts_used text,
  downtime_minutes integer CHECK (downtime_minutes IS NULL OR downtime_minutes >= 0),
  repair_cost numeric(10, 2) CHECK (repair_cost IS NULL OR repair_cost >= 0),
  is_cost_estimated boolean NOT NULL DEFAULT false,
  evidence_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  changed_by uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  old_status public.complaint_status,
  new_status public.complaint_status NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  verified_by uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  result public.verification_result NOT NULL,
  rating smallint CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  complaint_id uuid REFERENCES public.complaints(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_users_org ON public.users(organization_id);
CREATE INDEX IF NOT EXISTS idx_locations_org ON public.locations(organization_id);
CREATE INDEX IF NOT EXISTS idx_assets_org ON public.assets(organization_id);
CREATE INDEX IF NOT EXISTS idx_assets_location ON public.assets(location_id);
CREATE INDEX IF NOT EXISTS idx_complaints_org_status ON public.complaints(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_complaints_reporter ON public.complaints(reporter_id);
CREATE INDEX IF NOT EXISTS idx_complaints_technician ON public.complaints(assigned_technician_id);
CREATE INDEX IF NOT EXISTS idx_complaints_asset_cat ON public.complaints(asset_id, category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_work_logs_complaint ON public.work_logs(complaint_id);
CREATE INDEX IF NOT EXISTS idx_status_history_complaint ON public.status_history(complaint_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_verifications_complaint ON public.verifications(complaint_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);
