import { useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { buildAssetPassportUrl } from '@/utils/qrCode';

interface AssetQRCardProps {
  assetId: string;
  assetCode: string;
  assetName: string;
  locationName?: string | null;
  canExport: boolean;
}

export function AssetQRCard({
  assetId,
  assetCode,
  assetName,
  locationName,
  canExport,
}: AssetQRCardProps) {
  const qrWrapperRef = useRef<HTMLDivElement>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const qrValue = buildAssetPassportUrl(assetId);

  const getQrSvg = (): SVGSVGElement | null => {
    return qrWrapperRef.current?.querySelector('svg') ?? null;
  };

  const buildStickerDataUrl = (svgEl: SVGSVGElement): Promise<string> =>
    new Promise((resolve, reject) => {
      const serializer = new XMLSerializer();
      const svgString = serializer.serializeToString(svgEl);
      const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;

      const img = new Image();
      img.onload = () => {
        const sticker = document.createElement('canvas');
        sticker.width = 420;
        sticker.height = 500;
        const ctx = sticker.getContext('2d');
        if (!ctx) {
          resolve(svgDataUrl);
          return;
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, sticker.width, sticker.height);

        ctx.strokeStyle = '#C4C6CF';
        ctx.lineWidth = 4;
        ctx.strokeRect(12, 12, sticker.width - 24, sticker.height - 24);

        ctx.fillStyle = '#001432';
        ctx.font = '700 22px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('FixFlow Equipment Passport', sticker.width / 2, 54);

        const qrSize = 260;
        ctx.drawImage(img, (sticker.width - qrSize) / 2, 76, qrSize, qrSize);

        ctx.fillStyle = '#2563EB';
        ctx.font = '600 22px "Spline Sans Mono", monospace';
        ctx.fillText(assetCode, sticker.width / 2, 376);

        ctx.fillStyle = '#1B1B1E';
        ctx.font = '600 18px Inter, sans-serif';
        ctx.fillText(assetName.slice(0, 34), sticker.width / 2, 412);

        if (locationName) {
          ctx.fillStyle = '#44474E';
          ctx.font = '400 15px Inter, sans-serif';
          ctx.fillText(locationName.slice(0, 40), sticker.width / 2, 444);
        }

        resolve(sticker.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Failed to render QR SVG image.'));
      img.src = svgDataUrl;
    });

  const handleDownloadPng = async () => {
    setExportError(null);
    const svg = getQrSvg();
    if (!svg) {
      setExportError('QR image is not ready yet.');
      return;
    }
    try {
      const dataUrl = await buildStickerDataUrl(svg);
      const link = document.createElement('a');
      const safeCode = assetCode.replace(/[^a-zA-Z0-9_-]+/g, '') || 'asset';
      link.download = `fixflow-${safeCode}-qr.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      setExportError('Unable to export QR label image.');
    }
  };

  const handlePrintLabel = async () => {
    setExportError(null);
    const svg = getQrSvg();
    if (!svg) {
      setExportError('QR image is not ready yet.');
      return;
    }
    const printWin = window.open('', '_blank', 'width=480,height=600');
    if (!printWin) {
      setExportError('Pop-up blocked. Please allow pop-ups to print the QR label.');
      return;
    }

    try {
      const dataUrl = await buildStickerDataUrl(svg);
      const doc = printWin.document;
      doc.title = `QR Label — ${assetCode}`;
      doc.body.style.margin = '24px';
      doc.body.style.display = 'flex';
      doc.body.style.flexDirection = 'column';
      doc.body.style.alignItems = 'center';
      doc.body.style.fontFamily = 'Inter, sans-serif';

      const img = doc.createElement('img');
      img.src = dataUrl;
      img.alt = `QR Passport for ${assetCode}`;
      img.style.maxWidth = '380px';
      img.style.height = 'auto';
      doc.body.appendChild(img);

      img.onload = () => {
        printWin.focus();
        printWin.print();
      };
    } catch {
      printWin.close();
      setExportError('Unable to prepare QR label for printing.');
    }
  };

  return (
    <section
      aria-label="Equipment QR Code"
      className="rounded-md bg-light-surface-container-low/70 border border-light-outline-variant/60 p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-lg"
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-gutter-lg">
        <div
          ref={qrWrapperRef}
          className="p-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 inline-flex items-center justify-center shrink-0 w-fit"
        >
          <QRCodeSVG
            value={qrValue}
            size={136}
            level="M"
            bgColor="#FFFFFF"
            fgColor="#001432"
            includeMargin
          />
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-accent">QR Equipment Passport</span>
          <h2 className="font-title text-title-md text-light-primary">
            Scannable Asset Sticker ({assetCode})
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant max-w-md">
            Scanning this QR code opens {assetName}&apos;s equipment passport and allows authorized
            members to view repair history or report a fault in one tap.
          </p>
          <span className="font-mono text-mono-sm text-light-outline break-all">
            {qrValue}
          </span>
          {exportError && (
            <span role="alert" className="font-body text-body-sm text-light-error">
              {exportError}
            </span>
          )}
        </div>
      </div>

      {canExport && (
        <div className="flex flex-wrap sm:flex-col gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={() => void handleDownloadPng()}
            className="inline-flex items-center justify-center gap-gutter-xs min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md hover:opacity-90 transition-opacity"
          >
            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
              download
            </span>
            <span>Download QR PNG</span>
          </button>
          <button
            type="button"
            onClick={() => void handlePrintLabel()}
            className="inline-flex items-center justify-center gap-gutter-xs min-h-[40px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest text-light-primary border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low transition-colors"
          >
            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
              print
            </span>
            <span>Print QR Label</span>
          </button>
        </div>
      )}
    </section>
  );
}
