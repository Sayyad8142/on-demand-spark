/** Short-lived image capability. Call only AFTER verified Admin/worker/customer ownership. */
export function legacyQrObjectKey(reference: string | null, storageOrigin: string): string | null {
  if (!reference) return null;
  let key = reference;
  if (/^https?:/i.test(reference)) {
    const url = new URL(reference), expected = new URL(storageOrigin);
    const prefix = '/storage/v1/object/public/worker-upi-qr/';
    if (url.origin !== expected.origin || !url.pathname.startsWith(prefix) || url.search || url.hash) throw new Error('invalid_qr_reference');
    key = decodeURIComponent(url.pathname.slice(prefix.length));
  }
  if (!key || key.length > 512 || key.startsWith('/') || /[\\\u0000-\u001f]/.test(key) || key.split('/').some(part => !part || part === '.' || part === '..') || /%2e|%2f|%5c/i.test(key)) throw new Error('invalid_qr_reference');
  return key;
}
export async function signAuthorizedQr(reference: string | null, storageOrigin: string, signer: (key: string, expiry: number) => Promise<string>) {
  const key = legacyQrObjectKey(reference, storageOrigin);
  if (!key) return { signedUrl: null, expiresIn: 0 };
  const signedUrl = await signer(key, 300);
  const url = new URL(signedUrl);
  if (url.protocol !== 'https:' || url.origin !== new URL(storageOrigin).origin || !url.pathname.startsWith('/storage/v1/object/sign/worker-upi-qr/')) throw new Error('invalid_signed_image');
  return { signedUrl, expiresIn: 300 };
}
