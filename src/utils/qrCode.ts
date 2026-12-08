const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ASSET_CODE_PATTERN = /^#?[A-Za-z0-9][A-Za-z0-9_-]{1,31}$/;

/**
 * Generates the canonical QR URL using only the asset's stable UUID
 * so zero sensitive organization or database metadata is embedded in the QR payload.
 */
export function buildAssetPassportUrl(assetId: string, origin?: string): string {
  const base =
    origin ??
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : '');
  const encoded = encodeURIComponent(assetId.trim());
  return base ? `${base}/assets/${encoded}` : `/assets/${encoded}`;
}

/**
 * Extracts a safe asset lookup token (UUID or normalized asset code) from a scanned QR string
 * or manual entry. Rejects unrelated external URLs and malformed payloads.
 */
export function parseAssetQrPayload(
  rawText: string,
  expectedOrigin?: string
): string | null {
  const trimmed = rawText.trim();
  if (!trimmed || trimmed.length > 256) return null;

  // 1. Plain UUID
  if (UUID_PATTERN.test(trimmed)) {
    return trimmed;
  }

  // 2. Full URL -> must contain /assets/<lookup> and match expected origin if provided
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const currentOrigin =
        expectedOrigin ??
        (typeof window !== 'undefined' && window.location?.origin
          ? window.location.origin
          : undefined);
      if (currentOrigin && parsed.origin !== currentOrigin) {
        return null;
      }
      const match = parsed.pathname.match(/^\/assets\/([^/]+)\/?$/);
      if (!match) return null;
      const segment = decodeURIComponent(match[1]).trim();
      if (UUID_PATTERN.test(segment) || ASSET_CODE_PATTERN.test(segment)) {
        return segment;
      }
      return null;
    } catch {
      return null;
    }
  }

  // 3. Relative /assets/<lookup> path
  if (trimmed.startsWith('/assets/')) {
    const segment = decodeURIComponent(trimmed.slice('/assets/'.length).replace(/\/+$/, '')).trim();
    if (UUID_PATTERN.test(segment) || ASSET_CODE_PATTERN.test(segment)) {
      return segment;
    }
    return null;
  }

  // 4. Plain asset code (e.g., #PRJ-104 or PRJ-104)
  if (ASSET_CODE_PATTERN.test(trimmed)) {
    return trimmed.startsWith('#') ? trimmed.toUpperCase() : `#${trimmed.toUpperCase()}`;
  }

  return null;
}
