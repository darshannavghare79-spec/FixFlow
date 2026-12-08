-- FixFlow Triggers & Atomic RPC Functions
-- Guarantees ticket code generation, immutable status history, and role-safe workflows.

-- ---------------------------------------------------------------------------
-- Trigger: Generate #FF-XXXX ticket code & updated_at timestamps
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.before_complaint_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.ticket_code IS NULL OR btrim(NEW.ticket_code) = '' THEN
    NEW.ticket_code := '#FF-' || nextval('public.complaint_ticket_seq')::text;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_before_complaint_insert ON public.complaints;
CREATE TRIGGER trg_before_complaint_insert
  BEFORE INSERT ON public.complaints
  FOR EACH ROW
  EXECUTE FUNCTION public.before_complaint_insert();

CREATE OR REPLACE FUNCTION public.after_complaint_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'Submitted' THEN
    INSERT INTO public.status_history (complaint_id, changed_by, old_status, new_status, note)
    VALUES (NEW.id, NEW.reporter_id, NULL, NEW.status, 'Fault report submitted');

    -- Notify admins in the same organization
    INSERT INTO public.notifications (user_id, complaint_id, title, message)
    SELECT
      u.id,
      NEW.id,
      'New complaint submitted — ' || NEW.ticket_code,
      NEW.title || ' (' || NEW.priority::text || ' priority)'
    FROM public.users u
    WHERE u.organization_id = NEW.organization_id
      AND u.role = 'Admin'
      AND u.id <> NEW.reporter_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_after_complaint_insert ON public.complaints;
CREATE TRIGGER trg_after_complaint_insert
  AFTER INSERT ON public.complaints
  FOR EACH ROW
  EXECUTE FUNCTION public.after_complaint_insert();

CREATE OR REPLACE FUNCTION public.before_complaint_update_timestamp()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_before_complaint_update_timestamp ON public.complaints;
CREATE TRIGGER trg_before_complaint_update_timestamp
  BEFORE UPDATE ON public.complaints
  FOR EACH ROW
  EXECUTE FUNCTION public.before_complaint_update_timestamp();

-- ---------------------------------------------------------------------------
-- RPC: Assign Technician (Admin Only)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assign_complaint_technician(
  p_complaint_id uuid,
  p_technician_id uuid,
  p_priority public.complaint_priority DEFAULT NULL,
  p_category text DEFAULT NULL,
  p_note text DEFAULT NULL
)
RETURNS public.complaints
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role public.user_role;
  v_caller_org uuid;
  v_complaint public.complaints;
  v_tech public.users;
  v_old_status public.complaint_status;
BEGIN
  v_caller_role := public.current_user_role();
  v_caller_org := public.current_user_org_id();

  IF v_caller_role <> 'Admin' THEN
    RAISE EXCEPTION 'Only administrators can assign technicians';
  END IF;

  SELECT * INTO v_complaint
  FROM public.complaints
  WHERE id = p_complaint_id AND organization_id = v_caller_org;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Complaint not found in your organization';
  END IF;

  IF v_complaint.status = 'Closed' THEN
    RAISE EXCEPTION 'Cannot reassign a closed complaint';
  END IF;

  SELECT * INTO v_tech
  FROM public.users
  WHERE id = p_technician_id
    AND organization_id = v_caller_org
    AND role = 'Technician';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Technician not found in your organization';
  END IF;

  v_old_status := v_complaint.status;

  UPDATE public.complaints
  SET
    assigned_technician_id = p_technician_id,
    priority = COALESCE(p_priority, priority),
    category = COALESCE(NULLIF(btrim(p_category), ''), category),
    status = 'Assigned'
  WHERE id = p_complaint_id
  RETURNING * INTO v_complaint;

  INSERT INTO public.status_history (complaint_id, changed_by, old_status, new_status, note)
  VALUES (
    p_complaint_id,
    auth.uid(),
    v_old_status,
    'Assigned',
    COALESCE(p_note, 'Assigned to ' || v_tech.name)
  );

  INSERT INTO public.notifications (user_id, complaint_id, title, message)
  VALUES
    (
      p_technician_id,
      p_complaint_id,
      'New task assigned — ' || v_complaint.ticket_code,
      'You have been assigned: ' || v_complaint.title
    ),
    (
      v_complaint.reporter_id,
      p_complaint_id,
      'Technician assigned — ' || v_complaint.ticket_code,
      v_tech.name || ' was assigned to your report: ' || v_complaint.title
    );

  RETURN v_complaint;
END;
$$;

-- ---------------------------------------------------------------------------
-- RPC: Transition Complaint Status (Admin or Assigned Technician)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.transition_complaint_status(
  p_complaint_id uuid,
  p_new_status public.complaint_status,
  p_note text DEFAULT NULL
)
RETURNS public.complaints
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role public.user_role;
  v_caller_org uuid;
  v_complaint public.complaints;
  v_old_status public.complaint_status;
BEGIN
  v_caller_role := public.current_user_role();
  v_caller_org := public.current_user_org_id();

  IF v_caller_role NOT IN ('Admin', 'Technician') THEN
    RAISE EXCEPTION 'Not authorized to transition complaint status';
  END IF;

  SELECT * INTO v_complaint
  FROM public.complaints
  WHERE id = p_complaint_id AND organization_id = v_caller_org;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Complaint not found in your organization';
  END IF;

  IF v_complaint.status = 'Closed' THEN
    RAISE EXCEPTION 'Closed complaints cannot be modified directly';
  END IF;

  IF v_caller_role = 'Technician' THEN
    IF v_complaint.assigned_technician_id <> auth.uid() THEN
      RAISE EXCEPTION 'Technicians can only update complaints assigned to them';
    END IF;
    IF p_new_status NOT IN ('In Progress', 'Pending Parts', 'Resolved — Awaiting Verification') THEN
      RAISE EXCEPTION 'Technicians cannot set status to %', p_new_status;
    END IF;
  END IF;

  v_old_status := v_complaint.status;

  UPDATE public.complaints
  SET
    status = p_new_status,
    resolved_at = CASE
      WHEN p_new_status = 'Resolved — Awaiting Verification' THEN COALESCE(resolved_at, now())
      ELSE resolved_at
    END
  WHERE id = p_complaint_id
  RETURNING * INTO v_complaint;

  INSERT INTO public.status_history (complaint_id, changed_by, old_status, new_status, note)
  VALUES (p_complaint_id, auth.uid(), v_old_status, p_new_status, p_note);

  INSERT INTO public.notifications (user_id, complaint_id, title, message)
  VALUES (
    v_complaint.reporter_id,
    p_complaint_id,
    CASE
      WHEN p_new_status = 'Resolved — Awaiting Verification'
        THEN 'Repair ready for your confirmation — ' || v_complaint.ticket_code
      ELSE 'Status updated (' || p_new_status::text || ') — ' || v_complaint.ticket_code
    END,
    COALESCE(p_note, v_complaint.title || ' moved to ' || p_new_status::text)
  );

  RETURN v_complaint;
END;
$$;

-- ---------------------------------------------------------------------------
-- RPC: Verify or Reopen Repair (Reporter of complaint or Admin)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_complaint_repair(
  p_complaint_id uuid,
  p_result public.verification_result,
  p_rating smallint DEFAULT NULL,
  p_reason text DEFAULT NULL
)
RETURNS public.complaints
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role public.user_role;
  v_caller_org uuid;
  v_complaint public.complaints;
  v_target_status public.complaint_status;
BEGIN
  v_caller_role := public.current_user_role();
  v_caller_org := public.current_user_org_id();

  SELECT * INTO v_complaint
  FROM public.complaints
  WHERE id = p_complaint_id AND organization_id = v_caller_org;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Complaint not found in your organization';
  END IF;

  IF v_caller_role <> 'Admin' AND v_complaint.reporter_id <> auth.uid() THEN
    RAISE EXCEPTION 'Only the reporter or an administrator can verify this repair';
  END IF;

  IF v_complaint.status <> 'Resolved — Awaiting Verification' THEN
    RAISE EXCEPTION 'Only complaints awaiting verification can be verified or reopened';
  END IF;

  IF p_result = 'Reopened' AND (p_reason IS NULL OR btrim(p_reason) = '') THEN
    RAISE EXCEPTION 'A reason is required when reopening a repair';
  END IF;

  v_target_status := CASE WHEN p_result = 'Verified' THEN 'Closed'::public.complaint_status ELSE 'Reopened'::public.complaint_status END;

  INSERT INTO public.verifications (complaint_id, verified_by, result, rating, reason)
  VALUES (p_complaint_id, auth.uid(), p_result, p_rating, p_reason);

  UPDATE public.complaints
  SET
    status = v_target_status,
    closed_at = CASE WHEN p_result = 'Verified' THEN now() ELSE NULL END
  WHERE id = p_complaint_id
  RETURNING * INTO v_complaint;

  INSERT INTO public.status_history (complaint_id, changed_by, old_status, new_status, note)
  VALUES (
    p_complaint_id,
    auth.uid(),
    'Resolved — Awaiting Verification',
    v_target_status,
    COALESCE(p_reason, CASE WHEN p_result = 'Verified' THEN 'Repair verified and closed' ELSE 'Repair reopened' END)
  );

  IF v_complaint.assigned_technician_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, complaint_id, title, message)
    VALUES (
      v_complaint.assigned_technician_id,
      p_complaint_id,
      CASE WHEN p_result = 'Verified'
        THEN 'Repair verified — ' || v_complaint.ticket_code
        ELSE 'Repair reopened — ' || v_complaint.ticket_code
      END,
      COALESCE(p_reason, v_complaint.title || ' was marked ' || v_target_status::text)
    );
  END IF;

  RETURN v_complaint;
END;
$$;

-- ---------------------------------------------------------------------------
-- RPC: QR Asset Passport Lookup (Organization-Scoped, Sanitized History)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_asset_passport(p_asset_lookup text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id uuid;
  v_asset public.assets;
  v_location public.locations;
  v_history jsonb;
  v_window_days integer;
  v_repeat_count integer;
BEGIN
  v_org_id := public.current_user_org_id();
  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT recurring_window_days INTO v_window_days
  FROM public.organizations
  WHERE id = v_org_id;

  SELECT * INTO v_asset
  FROM public.assets
  WHERE organization_id = v_org_id
    AND (id::text = p_asset_lookup OR lower(asset_code) = lower(p_asset_lookup) OR lower(asset_code) = lower('#' || p_asset_lookup))
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_location
  FROM public.locations
  WHERE id = v_asset.location_id;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'complaint_id', c.id,
      'ticket_code', c.ticket_code,
      'title', c.title,
      'category', c.category,
      'status', c.status,
      'created_at', c.created_at,
      'resolved_at', c.resolved_at,
      'technician_name', tech.name
    ) ORDER BY c.created_at DESC
  ), '[]'::jsonb)
  INTO v_history
  FROM public.complaints c
  LEFT JOIN public.users tech ON tech.id = c.assigned_technician_id
  WHERE c.asset_id = v_asset.id AND c.organization_id = v_org_id;

  SELECT COUNT(*) INTO v_repeat_count
  FROM public.complaints c
  WHERE c.asset_id = v_asset.id
    AND c.organization_id = v_org_id
    AND c.created_at >= now() - make_interval(days => COALESCE(v_window_days, 30));

  RETURN jsonb_build_object(
    'asset', to_jsonb(v_asset),
    'location', to_jsonb(v_location),
    'history', v_history,
    'recent_complaint_count', v_repeat_count,
    'recurring_window_days', COALESCE(v_window_days, 30)
  );
END;
$$;
