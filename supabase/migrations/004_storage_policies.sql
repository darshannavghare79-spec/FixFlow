-- FixFlow Storage Buckets & Policies
-- Enforces image MIME type restrictions and 10 MB upload cap (per UI & PRD Section 13).

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'complaint-images',
    'complaint-images',
    false,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'repair-evidence',
    'repair-evidence',
    false,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Users may read images scoped to their organization prefix: <organization_id>/<filename>
DROP POLICY IF EXISTS storage_org_read ON storage.objects;
CREATE POLICY storage_org_read ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id IN ('complaint-images', 'repair-evidence')
    AND (storage.foldername(name))[1] = public.current_user_org_id()::text
  );

-- Reporters & Admins can upload complaint images into their org folder
DROP POLICY IF EXISTS storage_complaint_upload ON storage.objects;
CREATE POLICY storage_complaint_upload ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'complaint-images'
    AND public.current_user_role() IN ('Reporter', 'Admin')
    AND (storage.foldername(name))[1] = public.current_user_org_id()::text
  );

-- Technicians & Admins can upload repair evidence into their org folder
DROP POLICY IF EXISTS storage_evidence_upload ON storage.objects;
CREATE POLICY storage_evidence_upload ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'repair-evidence'
    AND public.current_user_role() IN ('Technician', 'Admin')
    AND (storage.foldername(name))[1] = public.current_user_org_id()::text
  );
