import { getSupabaseClient } from '@/lib/supabase';
import { validateImageFile } from '@/lib/validators';
import { getErrorMessage } from '@/utils/formatters';

export type FixFlowStorageBucket = 'complaint-images' | 'repair-evidence';

export interface UploadedStorageObject {
  bucket: FixFlowStorageBucket;
  path: string;
}

export interface CleanupResult {
  cleaned: boolean;
  reason?: string;
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'image.png';
}

export function buildOrgStoragePath(organizationId: string, fileName: string): string {
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${organizationId}/${uuid}-${sanitizeFileName(fileName)}`;
}

export async function uploadOrgImage(params: {
  bucket: FixFlowStorageBucket;
  organizationId: string;
  file: File;
}): Promise<UploadedStorageObject> {
  const validationError = validateImageFile(params.file);
  if (validationError) {
    throw new Error(validationError);
  }

  const client = getSupabaseClient();
  const objectPath = buildOrgStoragePath(params.organizationId, params.file.name);

  const { error } = await client.storage.from(params.bucket).upload(objectPath, params.file, {
    contentType: params.file.type,
    upsert: false,
  });

  if (error) {
    throw new Error(error.message || 'Image upload failed.');
  }

  return { bucket: params.bucket, path: objectPath };
}

/**
 * Attempts to remove an orphaned upload when a follow-up database write fails.
 * Never throws if storage RLS disallows client-side DELETE; reports outcome safely.
 */
export async function removeStorageObjectSafely(
  target: UploadedStorageObject | null | undefined
): Promise<CleanupResult> {
  if (!target) return { cleaned: false, reason: 'No uploaded file to clean up.' };

  try {
    const client = getSupabaseClient();
    const { data, error } = await client.storage.from(target.bucket).remove([target.path]);
    if (error) {
      return {
        cleaned: false,
        reason: getErrorMessage(error, 'Storage policy does not permit client deletion.'),
      };
    }
    if (!data || data.length === 0) {
      return {
        cleaned: false,
        reason: 'Storage object was not removed (insufficient permissions or already absent).',
      };
    }
    return { cleaned: true };
  } catch (err) {
    return {
      cleaned: false,
      reason: getErrorMessage(err, 'Cleanup attempt failed.'),
    };
  }
}

export async function createSignedStorageUrl(
  bucket: FixFlowStorageBucket,
  path: string,
  expiresInSeconds = 3600
): Promise<string> {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const client = getSupabaseClient();
  const { data, error } = await client.storage
    .from(bucket)
    .createSignedUrl(path, expiresInSeconds);
  if (error || !data?.signedUrl) {
    throw new Error(error?.message || 'Unable to load private image.');
  }
  return data.signedUrl;
}
