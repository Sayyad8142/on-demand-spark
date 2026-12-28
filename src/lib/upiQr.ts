/** Reads only the UPI ID from a personal UPI QR code. Nothing here opens a link, starts a payment or leaves the device. */
const UPI_ID = /^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+$/; // Same pattern as the Admin worker-upi-penny-drop contract.
export type UpiIdRead = { ok: true; vpa: string } | { ok: false; reason: 'not_upi' | 'invalid_upi_id' | 'merchant_qr' };

/** Trimmed, lower-cased UPI ID, or null. Never corrects or guesses characters. */
export function normalizeUpiId(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const value = input.trim().toLowerCase();
  return value.length >= 3 && value.length <= 100 && UPI_ID.test(value) ? value : null;
}

/** Accepts only `upi://pay?...` text with exactly one payee address. Amounts and other fields are ignored. */
export function extractUpiId(raw: unknown): UpiIdRead {
  if (typeof raw !== 'string') return { ok: false, reason: 'not_upi' };
  const text = raw.trim();
  if (!text || text.length > 2048 || /[\r\n]/.test(text)) return { ok: false, reason: 'not_upi' };
  const match = /^upi:\/\/pay\/?\?(.+)$/i.exec(text);
  if (!match) return { ok: false, reason: 'not_upi' };
  let params: URLSearchParams;
  try { params = new URLSearchParams(match[1]); } catch { return { ok: false, reason: 'not_upi' }; }
  const payees = params.getAll('pa');
  if (payees.length !== 1) return { ok: false, reason: 'invalid_upi_id' };
  const vpa = normalizeUpiId(payees[0]);
  if (!vpa) return { ok: false, reason: 'invalid_upi_id' };
  // A merchant category marks a shop QR; the worker must use their own personal QR.
  const merchant = params.get('mc');
  if (merchant && !/^0+$/.test(merchant)) return { ok: false, reason: 'merchant_qr' };
  return { ok: true, vpa };
}

export type QrImageRead = { text: string | null; error: 'invalid_image' | 'unsupported_image' | null };

/** Decodes a QR from a chosen photo fully in memory. The image is never uploaded, stored or logged. */
export async function readQrImage(file: File): Promise<QrImageRead> {
  if (!file || !file.type.startsWith('image/') || file.size <= 0 || file.size > 12 * 1024 * 1024) return { text: null, error: 'invalid_image' };
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { return { text: null, error: 'unsupported_image' }; }
  try {
    const { default: jsQR } = await import('jsqr');
    for (const limit of [1400, 800, 2200]) {
      const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale)), height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) return { text: null, error: 'unsupported_image' };
      context.drawImage(bitmap, 0, 0, width, height);
      const found = jsQR(context.getImageData(0, 0, width, height).data, width, height, { inversionAttempts: 'attemptBoth' });
      canvas.width = 0; canvas.height = 0;
      if (found?.data) return { text: found.data, error: null };
    }
    return { text: null, error: null };
  } catch { return { text: null, error: 'unsupported_image' }; }
  finally { bitmap.close?.(); }
}
