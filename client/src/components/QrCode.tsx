import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeProps {
  /** Payload encoded into the image — the visitor's unique pass URL. */
  value: string;
  size?: number;
  /** Filename used when the user downloads the PNG. */
  downloadName?: string;
  className?: string;
}

/**
 * Renders the invitation QR code onto a canvas with the `qrcode` library.
 *
 * Error-correction level "M" keeps the code readable even if the printed pass
 * is slightly creased or partially glared on a phone screen.
 */
export function QrCode({ value, size = 220, downloadName, className = '' }: QrCodeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !value) return;

    let cancelled = false;
    QRCode.toCanvas(canvas, value, {
      width: size,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#12283f', light: '#ffffff' },
    })
      .then(() => {
        if (!cancelled) setError(null);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (error) {
    return (
      <div className="alert alert--error">
        <span className="alert__icon">!</span>
        <div>The QR code could not be generated: {error}</div>
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      className={className}
      role="img"
      aria-label="Invitation QR code"
      data-download-name={downloadName}
      style={{ width: size, height: size, borderRadius: 8 }}
    />
  );
}

/** Saves the rendered canvas as a PNG the visitor can be sent. */
export function downloadQrCanvas(canvas: HTMLCanvasElement | null, filename: string): void {
  if (!canvas) return;
  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
