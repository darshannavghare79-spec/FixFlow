import { useQuery } from '@tanstack/react-query';
import { getSupabaseClient, isSupabaseConfigured, supabase } from '@/lib/supabase';
import type {
  Asset,
  AssetStatus,
  ComplaintStatus,
  LocationRecord,
} from '@/types/database';

export interface AssetWithLocation extends Asset {
  location?: Pick<LocationRecord, 'id' | 'name' | 'building' | 'floor' | 'area'> | null;
}

export interface AssetHistoryRecord {
  complaint_id: string;
  ticket_code: string;
  title: string;
  category: string;
  status: ComplaintStatus;
  created_at: string;
  resolved_at: string | null;
  technician_name: string | null;
}

export interface AssetPassportBundle {
  asset: Asset;
  location: LocationRecord | null;
  history: AssetHistoryRecord[];
  recent_complaint_count: number;
  recurring_window_days: number;
}

function unwrapSingle<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export function normalizeAssetCode(rawCode: string): string {
  const trimmed = rawCode.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('#') ? trimmed.toUpperCase() : `#${trimmed.toUpperCase()}`;
}

export async function fetchOrgAssetsWithRelations(
  organizationId: string
): Promise<AssetWithLocation[]> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('assets')
    .select(
      `
      id,
      organization_id,
      asset_code,
      name,
      category,
      location_id,
      make_model,
      installation_date,
      status,
      maintenance_interval_days,
      next_inspection_date,
      created_at,
      location:locations(id, name, building, floor, area)
    `
    )
    .eq('organization_id', organizationId)
    .order('name', { ascending: true });

  if (error) {
    throw new Error(error.message || 'Unable to load organization assets.');
  }

  return (data ?? []).map((row) => {
    const r = row as unknown as Asset & {
      location?: AssetWithLocation['location'] | AssetWithLocation['location'][];
    };
    return {
      ...r,
      location: unwrapSingle(r.location),
    };
  });
}

export async function fetchAssetPassport(
  assetLookup: string
): Promise<AssetPassportBundle | null> {
  const client = getSupabaseClient();
  const trimmed = decodeURIComponent(assetLookup).trim();
  if (!trimmed) return null;

  const { data, error } = await client.rpc('get_asset_passport', {
    p_asset_lookup: trimmed,
  });

  if (error) {
    throw new Error(error.message || 'Unable to look up asset details.');
  }
  if (!data) return null;
  return data as AssetPassportBundle;
}

export async function createAsset(params: {
  organizationId: string;
  assetCode: string;
  name: string;
  category: string;
  locationId: string;
  makeModel?: string;
  installationDate?: string;
  status: AssetStatus;
  maintenanceIntervalDays?: number | null;
  nextInspectionDate?: string;
}): Promise<Asset> {
  const client = getSupabaseClient();
  const normalizedCode = normalizeAssetCode(params.assetCode);

  const { data, error } = await client
    .from('assets')
    .insert({
      organization_id: params.organizationId,
      asset_code: normalizedCode,
      name: params.name.trim(),
      category: params.category.trim(),
      location_id: params.locationId,
      make_model: params.makeModel?.trim() || null,
      installation_date: params.installationDate?.trim() || null,
      status: params.status,
      maintenance_interval_days: params.maintenanceIntervalDays ?? null,
      next_inspection_date: params.nextInspectionDate?.trim() || null,
    })
    .select()
    .single();

  if (error || !data) {
    if (error?.code === '23505') {
      throw new Error(`An asset with ID ${normalizedCode} already exists in your organization.`);
    }
    throw new Error(error?.message || 'Unable to create asset.');
  }

  return data as Asset;
}

export async function updateAsset(params: {
  assetId: string;
  organizationId: string;
  assetCode: string;
  name: string;
  category: string;
  locationId: string;
  makeModel?: string;
  installationDate?: string;
  status: AssetStatus;
  maintenanceIntervalDays?: number | null;
  nextInspectionDate?: string;
}): Promise<Asset> {
  const client = getSupabaseClient();
  const normalizedCode = normalizeAssetCode(params.assetCode);

  const { data, error } = await client
    .from('assets')
    .update({
      asset_code: normalizedCode,
      name: params.name.trim(),
      category: params.category.trim(),
      location_id: params.locationId,
      make_model: params.makeModel?.trim() || null,
      installation_date: params.installationDate?.trim() || null,
      status: params.status,
      maintenance_interval_days: params.maintenanceIntervalDays ?? null,
      next_inspection_date: params.nextInspectionDate?.trim() || null,
    })
    .eq('id', params.assetId)
    .eq('organization_id', params.organizationId)
    .select()
    .single();

  if (error || !data) {
    if (error?.code === '23505') {
      throw new Error(`An asset with ID ${normalizedCode} already exists in your organization.`);
    }
    throw new Error(error?.message || 'Unable to update asset.');
  }

  return data as Asset;
}

export async function linkComplaintToAsset(params: {
  complaintId: string;
  organizationId: string;
  assetId: string | null;
}): Promise<void> {
  const client = getSupabaseClient();
  const { error } = await client
    .from('complaints')
    .update({ asset_id: params.assetId })
    .eq('id', params.complaintId)
    .eq('organization_id', params.organizationId);

  if (error) {
    throw new Error(error.message || 'Unable to link complaint to asset.');
  }
}

export function useOrgAssetsWithRelations(organizationId: string | undefined) {
  return useQuery({
    queryKey: ['assets-with-relations', organizationId],
    enabled: Boolean(organizationId && isSupabaseConfigured && supabase),
    queryFn: () => fetchOrgAssetsWithRelations(organizationId!),
  });
}

export function useAssetPassport(assetLookup: string | undefined) {
  return useQuery({
    queryKey: ['asset-passport', assetLookup],
    enabled: Boolean(assetLookup && isSupabaseConfigured && supabase),
    queryFn: () => fetchAssetPassport(assetLookup!),
  });
}
