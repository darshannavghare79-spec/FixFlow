-- FixFlow Demo Seed Data (Northbridge University)
-- Safe to run on local Supabase (`supabase db reset`) or via SQL editor for hackathon demo.
-- Demo password for all 4 roles: FixFlowDemo123!

SET search_path TO public, extensions, auth;

DO $$
DECLARE
  v_org_id uuid := '11111111-1111-4111-8111-111111111111';
  v_reporter_id uuid := '22222222-2222-4222-8222-222222222201';
  v_admin_id uuid := '22222222-2222-4222-8222-222222222202';
  v_tech_david_id uuid := '22222222-2222-4222-8222-222222222203';
  v_tech_elena_id uuid := '22222222-2222-4222-8222-222222222204';
  v_mgmt_id uuid := '22222222-2222-4222-8222-222222222205';

  v_loc_lec2b uuid := '33333333-3333-4333-8333-333333333301';
  v_loc_sci204 uuid := '33333333-3333-4333-8333-333333333302';
  v_loc_lib3 uuid := '33333333-3333-4333-8333-333333333303';
  v_loc_eng1b uuid := '33333333-3333-4333-8333-333333333304';
  v_loc_lounge uuid := '33333333-3333-4333-8333-333333333305';

  v_asset_prj uuid := '44444444-4444-4444-8444-444444444401';
  v_asset_hvac uuid := '44444444-4444-4444-8444-444444444402';
  v_asset_wtr uuid := '44444444-4444-4444-8444-444444444403';

  v_c_2041 uuid := '55555555-5555-4555-8555-555555555501';
  v_c_2039 uuid := '55555555-5555-4555-8555-555555555502';
  v_c_2036 uuid := '55555555-5555-4555-8555-555555555503';
  v_c_2034 uuid := '55555555-5555-4555-8555-555555555504';
  v_c_2028 uuid := '55555555-5555-4555-8555-555555555505';
  v_c_2019 uuid := '55555555-5555-4555-8555-555555555506';

  v_pw_hash text := crypt('FixFlowDemo123!', gen_salt('bf'));
BEGIN
  -- 1. Organization
  INSERT INTO public.organizations (id, name, organization_type, recurring_window_days, is_demo)
  VALUES (v_org_id, 'Northbridge University', 'Campus', 30, true)
  ON CONFLICT (id) DO NOTHING;

  -- 2. Auth Users (Supabase GoTrue compatible)
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  )
  VALUES
    (v_reporter_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'reporter@fixflow.demo', v_pw_hash, now(),
      '{"provider":"email","providers":["email"]}', '{"name":"Maya Lin","role":"Reporter"}', now(), now(), '', '', '', ''),
    (v_admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'admin@fixflow.demo', v_pw_hash, now(),
      '{"provider":"email","providers":["email"]}', '{"name":"Jordan Hayes","role":"Admin"}', now(), now(), '', '', '', ''),
    (v_tech_david_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'tech@fixflow.demo', v_pw_hash, now(),
      '{"provider":"email","providers":["email"]}', '{"name":"David Miller","role":"Technician"}', now(), now(), '', '', '', ''),
    (v_tech_elena_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'elena@fixflow.demo', v_pw_hash, now(),
      '{"provider":"email","providers":["email"]}', '{"name":"Elena Rostova","role":"Technician"}', now(), now(), '', '', '', ''),
    (v_mgmt_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'management@fixflow.demo', v_pw_hash, now(),
      '{"provider":"email","providers":["email"]}', '{"name":"Dr. Priya Nair","role":"Management"}', now(), now(), '', '', '', '')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  )
  VALUES
    (gen_random_uuid(), v_reporter_id, jsonb_build_object('sub', v_reporter_id::text, 'email', 'reporter@fixflow.demo'), 'email', v_reporter_id::text, now(), now(), now()),
    (gen_random_uuid(), v_admin_id, jsonb_build_object('sub', v_admin_id::text, 'email', 'admin@fixflow.demo'), 'email', v_admin_id::text, now(), now(), now()),
    (gen_random_uuid(), v_tech_david_id, jsonb_build_object('sub', v_tech_david_id::text, 'email', 'tech@fixflow.demo'), 'email', v_tech_david_id::text, now(), now(), now()),
    (gen_random_uuid(), v_tech_elena_id, jsonb_build_object('sub', v_tech_elena_id::text, 'email', 'elena@fixflow.demo'), 'email', v_tech_elena_id::text, now(), now(), now()),
    (gen_random_uuid(), v_mgmt_id, jsonb_build_object('sub', v_mgmt_id::text, 'email', 'management@fixflow.demo'), 'email', v_mgmt_id::text, now(), now(), now())
  ON CONFLICT DO NOTHING;

  -- 3. Public Users
  INSERT INTO public.users (id, organization_id, name, email, role, department_title, skills)
  VALUES
    (v_reporter_id, v_org_id, 'Maya Lin', 'reporter@fixflow.demo', 'Reporter', 'Faculty', '{}'),
    (v_admin_id, v_org_id, 'Jordan Hayes', 'admin@fixflow.demo', 'Admin', 'Facilities Coordinator', '{}'),
    (v_tech_david_id, v_org_id, 'David Miller', 'tech@fixflow.demo', 'Technician', 'Senior AV & HVAC Tech', ARRAY['Projectors & Classroom IT', 'AC & Heating']),
    (v_tech_elena_id, v_org_id, 'Elena Rostova', 'elena@fixflow.demo', 'Technician', 'Electrical & Building Systems', ARRAY['Lights & Power', 'Doors & Furniture']),
    (v_mgmt_id, v_org_id, 'Dr. Priya Nair', 'management@fixflow.demo', 'Management', 'VP Campus Operations', '{}')
  ON CONFLICT (id) DO NOTHING;

  -- 4. Locations
  INSERT INTO public.locations (id, organization_id, name, building, floor, area)
  VALUES
    (v_loc_lec2b, v_org_id, 'Lecture Hall 2B', 'Academic Wing B', 'Floor 2', 'Ceiling Mount'),
    (v_loc_sci204, v_org_id, 'Science Block • Room 204', 'Science Block', 'Floor 2', 'Room 204'),
    (v_loc_lib3, v_org_id, 'Library • Quiet Study Floor 3', 'Main Library', 'Floor 3', 'Quiet Study'),
    (v_loc_eng1b, v_org_id, 'Engineering Wing • Hallway 1B', 'Engineering Wing', 'Floor 1', 'Hallway 1B'),
    (v_loc_lounge, v_org_id, 'Faculty Lounge • East Exit', 'Administration Building', 'Floor 1', 'East Exit')
  ON CONFLICT (id) DO NOTHING;

  -- 5. Assets
  INSERT INTO public.assets (id, organization_id, asset_code, name, category, location_id, make_model, installation_date, status, maintenance_interval_days, next_inspection_date)
  VALUES
    (v_asset_prj, v_org_id, '#PRJ-104', 'Epson Laser Projector EB-L530U', 'Projectors & Classroom IT', v_loc_lec2b, 'Epson EB-L530U', '2024-08-15', 'Active', 90, '2027-02-15'),
    (v_asset_hvac, v_org_id, '#HVAC-204B', 'Daikin Split AC Unit', 'AC, Heating & Ventilation', v_loc_sci204, 'Daikin Inverter 2.5T', '2023-05-10', 'Under Maintenance', 180, '2027-01-20'),
    (v_asset_wtr, v_org_id, '#WTR-112', 'Elkay Water Dispenser', 'Water, Sinks & Leaks', v_loc_eng1b, 'Elkay EZH2O', '2024-01-12', 'Active', 90, '2027-01-05')
  ON CONFLICT (id) DO NOTHING;

  -- 6. Sample Complaints (Matching Stitch Design Mock Data)
  INSERT INTO public.complaints (
    id, ticket_code, organization_id, reporter_id, asset_id, location_id,
    title, description, category, priority, status, assigned_technician_id,
    due_at, created_at, updated_at, resolved_at, closed_at
  )
  VALUES
    (v_c_2041, '#FF-2041', v_org_id, v_reporter_id, v_asset_hvac, v_loc_sci204,
      'AC not cooling', 'Unit runs fan only and room temperature stays above 27C during afternoon lectures.',
      'AC, Heating & Ventilation', 'High', 'In Progress', v_tech_david_id,
      now() + interval '1 day', now() - interval '3 hours', now() - interval '25 minutes', NULL, NULL),
    (v_c_2039, '#FF-2039', v_org_id, v_reporter_id, NULL, v_loc_lib3,
      'Flickering ceiling light', 'Two LED fixtures near study bay C flicker continuously.',
      'Lights & Electrical Outlets', 'Medium', 'Assigned', v_tech_elena_id,
      now() + interval '2 days', now() - interval '5 hours', now() - interval '2 hours', NULL, NULL),
    (v_c_2036, '#FF-2036', v_org_id, v_reporter_id, v_asset_wtr, v_loc_eng1b,
      'Water dispenser leaking', 'Puddle forming beneath the bottle refill station near Hallway 1B.',
      'Water, Sinks & Leaks', 'High', 'Pending Parts', v_tech_david_id,
      now() - interval '6 hours', now() - interval '2 days', now() - interval '1 day', NULL, NULL),
    (v_c_2034, '#FF-2034', v_org_id, v_reporter_id, v_asset_prj, v_loc_lec2b,
      'Projector no HDMI signal', 'Podium HDMI cable does not display laptop screen on Epson projector.',
      'Projectors & Classroom IT', 'High', 'Resolved — Awaiting Verification', v_tech_david_id,
      now() + interval '1 day', now() - interval '4 days', now() - interval '1 day', now() - interval '1 day', NULL),
    (v_c_2028, '#FF-2028', v_org_id, v_reporter_id, NULL, v_loc_lounge,
      'Door closer loose', 'East exit door slams shut because hydraulic arm bracket is loose.',
      'Doors, Desks & Furniture', 'Medium', 'Submitted', NULL,
      now() + interval '3 days', now() - interval '3 days', now() - interval '3 days', NULL, NULL),
    (v_c_2019, '#FF-2019', v_org_id, v_reporter_id, NULL, v_loc_lib3,
      'Broken power outlet', 'Wall socket at Desk 14 has no power and loose faceplate.',
      'Lights & Electrical Outlets', 'High', 'Closed', v_tech_elena_id,
      now() - interval '6 days', now() - interval '10 days', now() - interval '9 days', now() - interval '9 days', now() - interval '8 days')
  ON CONFLICT (id) DO NOTHING;

  -- 7. Sample Work Log for #FF-2034 (matches complaint_details/code.html)
  INSERT INTO public.work_logs (
    id, complaint_id, technician_id, diagnosis, work_performed, parts_used,
    downtime_minutes, repair_cost, is_cost_estimated, created_at
  )
  VALUES (
    '66666666-6666-4666-8666-666666666601',
    v_c_2034,
    v_tech_david_id,
    'Worn HDMI cable at podium and lamp module nearing end-of-life.',
    'Tested the wall plate and projector HDMI input. Replaced both the HDMI cable and lamp module and verified 1080p laptop projection.',
    'HDMI 2.0 5m cable, Epson ELPLP97 lamp module',
    95,
    185.00,
    false,
    now() - interval '1 day'
  )
  ON CONFLICT (id) DO NOTHING;

  -- 8. Seeded Multi-Step Status History & Verification Records
  INSERT INTO public.status_history (id, complaint_id, changed_by, old_status, new_status, note, created_at)
  VALUES
    ('88888888-8888-4888-8888-888888888801', v_c_2034, v_reporter_id, NULL, 'Submitted', 'Fault report submitted', now() - interval '4 days'),
    ('88888888-8888-4888-8888-888888888802', v_c_2034, v_admin_id, 'Submitted', 'Assigned', 'Assigned to David Miller (AV & Classroom IT)', now() - interval '3 days 20 hours'),
    ('88888888-8888-4888-8888-888888888803', v_c_2034, v_tech_david_id, 'Assigned', 'In Progress', 'Technician arrived at Lecture Hall 2B', now() - interval '1 day 2 hours'),
    ('88888888-8888-4888-8888-888888888804', v_c_2034, v_tech_david_id, 'In Progress', 'Resolved — Awaiting Verification', 'Replaced lamp module and tested HDMI port 1 & 2', now() - interval '1 day'),
    ('88888888-8888-4888-8888-888888888805', v_c_2041, v_reporter_id, NULL, 'Submitted', 'Fault report submitted', now() - interval '3 hours'),
    ('88888888-8888-4888-8888-888888888806', v_c_2041, v_admin_id, 'Submitted', 'Assigned', 'Assigned to David Miller', now() - interval '2 hours'),
    ('88888888-8888-4888-8888-888888888807', v_c_2041, v_tech_david_id, 'Assigned', 'In Progress', 'Inspecting condenser & refrigerant pressure', now() - interval '25 minutes'),
    ('88888888-8888-4888-8888-888888888808', v_c_2019, v_reporter_id, NULL, 'Submitted', 'Fault report submitted', now() - interval '10 days'),
    ('88888888-8888-4888-8888-888888888809', v_c_2019, v_tech_elena_id, 'In Progress', 'Resolved — Awaiting Verification', 'Replaced outlet receptacle and faceplate', now() - interval '9 days'),
    ('88888888-8888-4888-8888-888888888810', v_c_2019, v_reporter_id, 'Resolved — Awaiting Verification', 'Closed', 'Verified outlet power works', now() - interval '8 days')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.verifications (id, complaint_id, verified_by, result, rating, reason, created_at)
  VALUES (
    '99999999-9999-4999-8999-999999999901',
    v_c_2019,
    v_reporter_id,
    'Verified',
    5,
    'Outlet tested and working properly.',
    now() - interval '8 days'
  )
  ON CONFLICT (id) DO NOTHING;

  -- 9. Notifications for Maya Lin (matches reporter_notifications/code.html)
  INSERT INTO public.notifications (id, user_id, complaint_id, title, message, is_read, created_at)
  VALUES
    ('77777777-7777-4777-8777-777777777701', v_reporter_id, v_c_2034,
      'Repair ready for your confirmation — #FF-2034',
      'David Miller finished repairing Projector #PRJ-104 in Lecture Hall 2B.', false, now() - interval '1 day'),
    ('77777777-7777-4777-8777-777777777702', v_reporter_id, v_c_2041,
      'Technician started work — #FF-2041',
      'David Miller is inspecting AC not cooling in Science Block Room 204.', false, now() - interval '25 minutes'),
    ('77777777-7777-4777-8777-777777777703', v_reporter_id, v_c_2039,
      'Technician assigned — #FF-2039',
      'Elena Rostova was assigned to Flickering ceiling light in Library Floor 3.', true, now() - interval '2 hours')
  ON CONFLICT (id) DO NOTHING;
END $$;
