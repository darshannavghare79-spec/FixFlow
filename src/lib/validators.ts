import { z } from 'zod';

export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB (matches Stitch UI & 004_storage_policies.sql)

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const faultReportSchema = z.object({
  title: z
    .string()
    .trim()
    .min(4, 'Please enter a short summary (at least 4 characters)')
    .max(120, 'Title must be 120 characters or fewer'),
  category: z.string().trim().min(1, 'Please select a problem category'),
  description: z
    .string()
    .trim()
    .max(2000, 'Description must be 2000 characters or fewer')
    .default(''),
  location_id: z.string().uuid('Please select a valid location'),
  asset_id: z.string().uuid().nullable().optional().or(z.literal('')),
});

export type FaultReportFormValues = z.infer<typeof faultReportSchema>;

export const workLogSchema = z.object({
  diagnosis: z
    .string()
    .trim()
    .min(3, 'Please describe the root issue or inspection findings')
    .max(1500, 'Diagnosis must be 1500 characters or fewer'),
  work_performed: z
    .string()
    .trim()
    .min(3, 'Please describe the repair or work performed')
    .max(2000, 'Work performed must be 2000 characters or fewer'),
  parts_used: z
    .string()
    .trim()
    .max(500, 'Parts list must be 500 characters or fewer')
    .optional()
    .or(z.literal('')),
  downtime_minutes: z
    .preprocess(
      (val) => (val === '' || val === null || val === undefined ? null : Number(val)),
      z.number().int().min(0, 'Downtime cannot be negative').max(525600).nullable()
    )
    .optional(),
  repair_cost: z
    .preprocess(
      (val) => (val === '' || val === null || val === undefined ? null : Number(val)),
      z.number().min(0, 'Cost cannot be negative').max(1000000).nullable()
    )
    .optional(),
  is_cost_estimated: z.boolean().default(false),
});

export type WorkLogFormValues = z.infer<typeof workLogSchema>;

export const verificationSchema = z
  .object({
    result: z.enum(['Verified', 'Reopened']),
    rating: z.number().int().min(1).max(5).nullable().optional(),
    reason: z.string().trim().max(1000, 'Comment must be 1000 characters or fewer').optional(),
  })
  .superRefine((data, ctx) => {
    if (data.result === 'Reopened' && (!data.reason || data.reason.trim().length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'Please provide a brief reason when reopening a repair (at least 3 characters).',
      });
    }
  });

export type VerificationFormValues = z.infer<typeof verificationSchema>;

export const assetSchema = z.object({
  asset_code: z
    .string()
    .trim()
    .min(2, 'Asset ID / code must be at least 2 characters')
    .max(32, 'Asset ID / code must be 32 characters or fewer'),
  name: z
    .string()
    .trim()
    .min(2, 'Asset name must be at least 2 characters')
    .max(120, 'Asset name must be 120 characters or fewer'),
  category: z.string().trim().min(1, 'Please select an asset category'),
  location_id: z.string().uuid('Please select a valid location'),
  make_model: z.string().trim().max(120, 'Make / model must be 120 characters or fewer').optional().or(z.literal('')),
  installation_date: z.string().trim().optional().or(z.literal('')),
  status: z.enum(['Active', 'Under Maintenance', 'Out of Service', 'Retired']),
  maintenance_interval_days: z
    .preprocess(
      (val) => (val === '' || val === null || val === undefined ? null : Number(val)),
      z.number().int().min(1, 'Interval must be at least 1 day').max(3650).nullable()
    )
    .optional(),
  next_inspection_date: z.string().trim().optional().or(z.literal('')),
});

export type AssetFormValues = z.infer<typeof assetSchema>;

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return 'Unsupported file type. Please upload a JPG, PNG, or WebP image.';
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return 'Image exceeds the 10 MB upload limit. Please choose a smaller file.';
  }
  return null;
}
