-- FixFlow Schema & Least-Privilege Table Grants for `authenticated`
-- Required when Supabase `public` schema default privileges do not grant table access to `authenticated`.
-- Row-Level Security (002_rls_policies.sql) remains strictly enforced on all 9 tables.

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.complaint_ticket_seq TO authenticated;

GRANT SELECT, UPDATE ON public.organizations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.users TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.locations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assets TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.complaints TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.work_logs TO authenticated;
GRANT SELECT ON public.status_history TO authenticated;
GRANT SELECT ON public.verifications TO authenticated;
GRANT SELECT, UPDATE ON public.notifications TO authenticated;

GRANT EXECUTE ON FUNCTION public.current_user_org_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_same_org(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.assign_complaint_technician(uuid, uuid, public.complaint_priority, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transition_complaint_status(uuid, public.complaint_status, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_complaint_repair(uuid, public.verification_result, smallint, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_asset_passport(text) TO authenticated;
