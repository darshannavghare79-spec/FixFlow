-- Persist recurrence settings and emit a deduplicated alert when a pattern
-- first reaches its configured organization threshold.
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS recurring_min_occurrences integer NOT NULL DEFAULT 3
  CHECK (recurring_min_occurrences BETWEEN 2 AND 10);

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS dedupe_key text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_user_dedupe_key
  ON public.notifications (user_id, dedupe_key)
  WHERE dedupe_key IS NOT NULL;

CREATE OR REPLACE FUNCTION public.notify_recurring_fault_on_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_window_days integer;
  v_min_occurrences integer;
  v_occurrence_count integer;
  v_dedupe_key text;
BEGIN
  IF NEW.asset_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT recurring_window_days, recurring_min_occurrences
  INTO v_window_days, v_min_occurrences
  FROM public.organizations
  WHERE id = NEW.organization_id;

  SELECT COUNT(*)
  INTO v_occurrence_count
  FROM public.complaints c
  WHERE c.organization_id = NEW.organization_id
    AND c.asset_id = NEW.asset_id
    AND lower(regexp_replace(btrim(c.category), '[[:space:]]+', ' ', 'g')) =
      lower(regexp_replace(btrim(NEW.category), '[[:space:]]+', ' ', 'g'))
    AND c.created_at >= NEW.created_at - make_interval(days => COALESCE(v_window_days, 30))
    AND c.created_at <= NEW.created_at;

  IF v_occurrence_count <> COALESCE(v_min_occurrences, 3) THEN
    RETURN NEW;
  END IF;

  v_dedupe_key :=
    'recurring:' || NEW.organization_id::text || ':' || NEW.asset_id::text || ':' ||
    lower(regexp_replace(btrim(NEW.category), '[[:space:]]+', ' ', 'g'));

  INSERT INTO public.notifications AS existing_notification
    (user_id, complaint_id, title, message, dedupe_key)
  SELECT
    u.id,
    NEW.id,
    'Recurring fault detected — ' || NEW.ticket_code,
    v_occurrence_count::text || ' related ' || NEW.category ||
      ' complaints for this asset were reported within ' ||
      COALESCE(v_window_days, 30)::text || ' days. Review the history and arrange an inspection.',
    v_dedupe_key
  FROM public.users u
  WHERE u.organization_id = NEW.organization_id
    AND u.role = 'Admin'
  ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL
  DO UPDATE SET
    complaint_id = EXCLUDED.complaint_id,
    title = EXCLUDED.title,
    message = EXCLUDED.message,
    is_read = false,
    created_at = now()
  WHERE existing_notification.complaint_id IS DISTINCT FROM EXCLUDED.complaint_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_recurring_fault_on_insert ON public.complaints;
CREATE TRIGGER trg_notify_recurring_fault_on_insert
  AFTER INSERT ON public.complaints
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_recurring_fault_on_insert();
