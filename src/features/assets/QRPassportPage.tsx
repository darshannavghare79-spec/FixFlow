import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Link, useNavigate } from 'react-router-dom';
import { AssetStatusBadge } from '@/components/shared/Badges';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { fetchAssetPassport, useOrgAssetsWithRelations } from '@/features/assets/api';
import { useAuth } from '@/features/auth/AuthContext';
import { getErrorMessage } from '@/utils/formatters';
import { parseAssetQrPayload } from '@/utils/qrCode';

const SCANNER_ELEMENT_ID = 'fixflow-qr-reader';

function formatCameraError(err: unknown): string {
  const msg = getErrorMessage(err, 'Unable to start camera scanner.');
  const lower = msg.toLowerCase();
  if (lower.includes('notallowed') || lower.includes('permission') || lower.includes('denied')) {
    return 'Camera permission was denied. Please allow camera access in your browser settings or enter the asset code manually below.';
  }
  if (lower.includes('notfound') || lower.includes('no camera') || lower.includes('device')) {
    return 'No camera was detected on this device. Use the manual asset code lookup below.';
  }
  return msg;
}

export function QRPassportPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const assetsQuery = useOrgAssetsWithRelations(profile?.organization_id);

  const [manualCode, setManualCode] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);

  const [scannerActive, setScannerActive] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const isMountedRef = useRef(true);

  const stopCameraScanner = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (isMountedRef.current) {
      setScannerActive(false);
    }
    if (instance) {
      try {
        await instance.stop();
      } catch {
        // Ignore stop errors if scanner wasn't fully running
      }
      try {
        instance.clear();
      } catch {
        // Ignore clear errors on unmount
      }
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      void stopCameraScanner();
    };
  }, []);

  if (!profile) return null;

  const resolveAndNavigate = async (rawPayload: string) => {
    setLookupError(null);
    const parsed = parseAssetQrPayload(rawPayload);
    if (!parsed) {
      setLookupError(
        'Invalid or unrecognized FixFlow QR code. Scan an official FixFlow sticker or enter an asset code like #PRJ-104.'
      );
      return;
    }

    setIsLookingUp(true);
    try {
      const passport = await fetchAssetPassport(parsed);
      if (!passport) {
        setLookupError(
          `No equipment found matching "${parsed}" in ${profile.organization?.name ?? 'your organization'}.`
        );
        return;
      }
      navigate(`/assets/${encodeURIComponent(passport.asset.id)}`);
    } catch (err) {
      setLookupError(getErrorMessage(err, 'Unable to look up equipment passport.'));
    } finally {
      if (isMountedRef.current) {
        setIsLookingUp(false);
      }
    }
  };

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim() || isLookingUp) return;
    await resolveAndNavigate(manualCode);
  };

  const handleStartScanner = async () => {
    setScannerError(null);
    setLookupError(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setScannerError(
        'Camera scanning is not supported in this browser or context (requires HTTPS/camera API). Please enter the asset code manually below.'
      );
      return;
    }

    setScannerActive(true);

    // Wait a microtask so #fixflow-qr-reader is mounted in the DOM
    await new Promise((resolve) => setTimeout(resolve, 0));

    try {
      const qr = new Html5Qrcode(SCANNER_ELEMENT_ID);
      scannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          void stopCameraScanner().then(() => resolveAndNavigate(decodedText));
        },
        () => {
          // Per-frame decode misses are normal while aiming
        }
      );
    } catch (err) {
      await stopCameraScanner();
      if (isMountedRef.current) {
        setScannerError(formatCameraError(err));
      }
    }
  };

  const assets = assetsQuery.data ?? [];

  return (
    <div className="max-w-6xl w-full mx-auto flex flex-col gap-gutter-xl">
      {/* Page Header matching Stitch design/equipment_qr_passport/code.html */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-primary">
            Equipment QR Passport
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Digital identity card for any campus or facility asset. Scan a sticker or enter an ID.
          </p>
        </div>

        <div className="flex items-center gap-gutter-sm">
          {!scannerActive ? (
            <button
              type="button"
              onClick={() => void handleStartScanner()}
              className="inline-flex items-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-90 transition-opacity duration-state-change"
            >
              <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                qr_code_scanner
              </span>
              <span>Open Camera Scanner</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void stopCameraScanner()}
              className="inline-flex items-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-light-error text-light-on-error font-label text-label-lg hover:opacity-90 transition-opacity"
            >
              <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                stop_circle
              </span>
              <span>Stop Camera</span>
            </button>
          )}
        </div>
      </div>

      {/* Camera Scanner & Manual Lookup Card */}
      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg lg:p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
        {scannerError && <ErrorBanner title="Camera unavailable" message={scannerError} />}
        {lookupError && <ErrorBanner title="Lookup failed" message={lookupError} />}

        {scannerActive && (
          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant/60 p-gutter-md flex flex-col items-center gap-gutter-sm">
            <div
              id={SCANNER_ELEMENT_ID}
              className="w-full max-w-sm rounded overflow-hidden bg-light-surface-container-lowest"
            />
            <p className="font-body text-body-sm text-light-on-surface-variant text-center">
              Point your camera at a FixFlow asset QR label to open its Equipment Passport.
            </p>
          </div>
        )}

        <form
          onSubmit={handleManualSubmit}
          className="flex flex-col sm:flex-row sm:items-end gap-gutter-md"
        >
          <label className="flex-1 flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">
              Manual Asset Code or Passport Link
            </span>
            <input
              type="text"
              value={manualCode}
              disabled={isLookingUp}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="e.g., #PRJ-104 or PRJ-104"
              className="w-full min-h-[44px] px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-outline font-mono text-mono-sm focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={!manualCode.trim() || isLookingUp}
            className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-accent text-on-accent font-label text-label-lg hover:bg-light-secondary transition-colors disabled:opacity-60 shrink-0"
          >
            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
              qr_code_2
            </span>
            <span>{isLookingUp ? 'Looking Up...' : 'Open Equipment Passport'}</span>
          </button>
        </form>
      </section>

      {/* Organization Equipment Quick Access */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <h2 className="font-headline text-headline-sm text-light-primary">
            Registered Organization Equipment
          </h2>
          {profile.role !== 'Reporter' && (
            <Link to="/assets" className="font-label text-label-md text-accent hover:underline">
              Open Asset Register
            </Link>
          )}
        </div>

        {assetsQuery.isLoading ? (
          <LoadingSkeleton rows={3} />
        ) : assetsQuery.isError ? (
          <ErrorBanner
            title="Unable to load equipment list"
            message={getErrorMessage(assetsQuery.error)}
            onRetry={() => void assetsQuery.refetch()}
          />
        ) : assets.length === 0 ? (
          <EmptyState
            icon="inventory_2"
            title="No equipment registered yet"
            description="Once an administrator adds equipment to your organization, its QR passport will appear here."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
            {assets.map((asset) => (
              <Link
                key={asset.id}
                to={`/assets/${asset.id}`}
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md hover:border-accent hover:bg-accent-container/20 transition-colors duration-state-change"
              >
                <div className="flex items-start justify-between gap-gutter-sm">
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <span className="font-mono text-mono-sm text-light-on-surface-variant">
                      {asset.asset_code}
                    </span>
                    <h3 className="font-title text-title-md text-light-primary truncate">
                      {asset.name}
                    </h3>
                    <span className="font-body text-body-sm text-light-on-surface-variant truncate">
                      {asset.location?.name ?? 'Location unspecified'}
                    </span>
                  </div>
                  <span className="w-10 h-10 rounded-md bg-accent-container text-on-accent-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                      qr_code_2
                    </span>
                  </span>
                </div>

                <div className="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant/40">
                  <AssetStatusBadge status={asset.status} />
                  <span className="font-label text-label-md text-accent">Open Passport →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
