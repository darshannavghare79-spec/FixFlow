-- FixFlow Row-Level Security (RLS) Policies
-- Enforces strict organization-level isolation and server-side role permissions.

-- ---------------------------------------------------------------------------
-- Helper Functions (SECURITY DEFINER to avoid recursive RLS lookups)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_org_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT organization_id
  FROM public.users
  WHERE id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.users
  WHERE id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_same_org(target_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT target_org_id IS NOT NULL
    AND target_org_id = public.current_user_org_id();
$$;

-- Enable RLS on all application tables
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Organizations
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS org_select_own ON public.organizations;
CREATE POLICY org_select_own ON public.organizations
  FOR SELECT TO authenticated
  USING (id = public.current_user_org_id());

DROP POLICY IF EXISTS org_update_admin ON public.organizations;
CREATE POLICY org_update_admin ON public.organizations
  FOR UPDATE TO authenticated
  USING (id = public.current_user_org_id() AND public.current_user_role() = 'Admin')
  WITH CHECK (id = public.current_user_org_id() AND public.current_user_role() = 'Admin');

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS users_select_same_org ON public.users;
CREATE POLICY users_select_same_org ON public.users
  FOR SELECT TO authenticated
  USING (public.is_same_org(organization_id));

DROP POLICY IF EXISTS users_update_self_safe ON public.users;
CREATE POLICY users_update_self_safe ON public.users
  FOR UPDATE TO authenticated
  USING (id = auth.uid() AND public.is_same_org(organization_id))
  WITH CHECK (
    id = auth.uid()
    AND organization_id = public.current_user_org_id()
    AND role = public.current_user_role()
  );

DROP POLICY IF EXISTS users_admin_manage ON public.users;
CREATE POLICY users_admin_manage ON public.users
  FOR ALL TO authenticated
  USING (public.is_same_org(organization_id) AND public.current_user_role() = 'Admin')
  WITH CHECK (public.is_same_org(organization_id) AND public.current_user_role() = 'Admin');

-- ---------------------------------------------------------------------------
-- Locations
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS locations_select_same_org ON public.locations;
CREATE POLICY locations_select_same_org ON public.locations
  FOR SELECT TO authenticated
  USING (public.is_same_org(organization_id));

DROP POLICY IF EXISTS locations_admin_write ON public.locations;
CREATE POLICY locations_admin_write ON public.locations
  FOR ALL TO authenticated
  USING (public.is_same_org(organization_id) AND public.current_user_role() = 'Admin')
  WITH CHECK (public.is_same_org(organization_id) AND public.current_user_role() = 'Admin');

-- ---------------------------------------------------------------------------
-- Assets
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS assets_select_same_org ON public.assets;
CREATE POLICY assets_select_same_org ON public.assets
  FOR SELECT TO authenticated
  USING (public.is_same_org(organization_id));

DROP POLICY IF EXISTS assets_admin_write ON public.assets;
CREATE POLICY assets_admin_write ON public.assets
  FOR ALL TO authenticated
  USING (public.is_same_org(organization_id) AND public.current_user_role() = 'Admin')
  WITH CHECK (public.is_same_org(organization_id) AND public.current_user_role() = 'Admin');

-- ---------------------------------------------------------------------------
-- Complaints
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS complaints_select_scoped ON public.complaints;
CREATE POLICY complaints_select_scoped ON public.complaints
  FOR SELECT TO authenticated
  USING (
    public.is_same_org(organization_id)
    AND (
      public.current_user_role() IN ('Admin', 'Management')
      OR reporter_id = auth.uid()
      OR (
        public.current_user_role() = 'Technician'
        AND (assigned_technician_id = auth.uid() OR asset_id IS NOT NULL)
      )
    )
  );

DROP POLICY IF EXISTS complaints_insert_reporter_or_admin ON public.complaints;
CREATE POLICY complaints_insert_reporter_or_admin ON public.complaints
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_same_org(organization_id)
    AND public.current_user_role() IN ('Reporter', 'Admin')
    AND reporter_id = auth.uid()
    AND status = 'Submitted'
  );

DROP POLICY IF EXISTS complaints_update_admin ON public.complaints;
CREATE POLICY complaints_update_admin ON public.complaints
  FOR UPDATE TO authenticated
  USING (public.is_same_org(organization_id) AND public.current_user_role() = 'Admin')
  WITH CHECK (public.is_same_org(organization_id) AND public.current_user_role() = 'Admin');

DROP POLICY IF EXISTS complaints_update_technician ON public.complaints;
CREATE POLICY complaints_update_technician ON public.complaints
  FOR UPDATE TO authenticated
  USING (
    public.is_same_org(organization_id)
    AND public.current_user_role() = 'Technician'
    AND assigned_technician_id = auth.uid()
    AND status <> 'Closed'
  )
  WITH CHECK (
    public.is_same_org(organization_id)
    AND public.current_user_role() = 'Technician'
    AND assigned_technician_id = auth.uid()
    AND status IN ('In Progress', 'Pending Parts', 'Resolved — Awaiting Verification')
  );

-- ---------------------------------------------------------------------------
-- Work Logs
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS work_logs_select_scoped ON public.work_logs;
CREATE POLICY work_logs_select_scoped ON public.work_logs
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.complaints c
      WHERE c.id = complaint_id
        AND public.is_same_org(c.organization_id)
        AND (
          public.current_user_role() IN ('Admin', 'Management')
          OR c.reporter_id = auth.uid()
          OR (public.current_user_role() = 'Technician' AND (c.assigned_technician_id = auth.uid() OR c.asset_id IS NOT NULL))
        )
    )
  );

DROP POLICY IF EXISTS work_logs_insert_tech_or_admin ON public.work_logs;
CREATE POLICY work_logs_insert_tech_or_admin ON public.work_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    technician_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.complaints c
      WHERE c.id = complaint_id
        AND public.is_same_org(c.organization_id)
        AND c.status <> 'Closed'
        AND (
          public.current_user_role() = 'Admin'
          OR (public.current_user_role() = 'Technician' AND c.assigned_technician_id = auth.uid())
        )
    )
  );

DROP POLICY IF EXISTS work_logs_update_non_closed ON public.work_logs;
CREATE POLICY work_logs_update_non_closed ON public.work_logs
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.complaints c
      WHERE c.id = complaint_id
        AND public.is_same_org(c.organization_id)
        AND c.status <> 'Closed'
        AND (
          public.current_user_role() = 'Admin'
          OR (public.current_user_role() = 'Technician' AND technician_id = auth.uid() AND c.assigned_technician_id = auth.uid())
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.complaints c
      WHERE c.id = complaint_id
        AND public.is_same_org(c.organization_id)
        AND c.status <> 'Closed'
        AND (
          public.current_user_role() = 'Admin'
          OR (public.current_user_role() = 'Technician' AND technician_id = auth.uid() AND c.assigned_technician_id = auth.uid())
        )
    )
  );

-- ---------------------------------------------------------------------------
-- Status History (Immutable from direct client writes; written via RPC/triggers)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS status_history_select_scoped ON public.status_history;
CREATE POLICY status_history_select_scoped ON public.status_history
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.complaints c
      WHERE c.id = complaint_id
        AND public.is_same_org(c.organization_id)
        AND (
          public.current_user_role() IN ('Admin', 'Management')
          OR c.reporter_id = auth.uid()
          OR (public.current_user_role() = 'Technician' AND (c.assigned_technician_id = auth.uid() OR c.asset_id IS NOT NULL))
        )
    )
  );

-- ---------------------------------------------------------------------------
-- Verifications (Immutable record; reporters cannot edit verified records)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS verifications_select_scoped ON public.verifications;
CREATE POLICY verifications_select_scoped ON public.verifications
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.complaints c
      WHERE c.id = complaint_id
        AND public.is_same_org(c.organization_id)
        AND (
          public.current_user_role() IN ('Admin', 'Management')
          OR c.reporter_id = auth.uid()
          OR (public.current_user_role() = 'Technician' AND c.assigned_technician_id = auth.uid())
        )
    )
  );

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
