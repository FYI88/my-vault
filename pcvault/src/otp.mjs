// otp.mjs — time-based one-time codes (RFC 6238), computed offline.
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const HASHES = { SHA1: 'SHA-1', SHA256: 'SHA-256', SHA512: 'SHA-512' };

function base32(text) {
  const clean = text.toUpperCase().replace(/[\s-]/g, '').replace(/=+$/, '');
  if (clean.length < 8 || /[^A-Z2-7]/.test(clean)) return null;
  const out = [];
  let bits = 0;
  let value = 0;
  for (const letter of clean) {
    value = (value << 5) | ALPHABET.indexOf(letter);
    bits += 5;
    if (bits >= 8) { bits -= 8; out.push((value >> bits) & 255); value &= (1 << bits) - 1; }
  }
  return new Uint8Array(out);
}

// Accepts the setup key a site shows, or the otpauth:// link inside its QR code.
export function parseOtp(input) {
  const text = String(input || '').trim();
  if (!text) return null;
  let key = text;
  let digits = 6;
  let period = 30;
  let algorithm = 'SHA1';
  if (/^otpauth:/i.test(text)) {
    let url;
    try { url = new URL(text); } catch { return null; }
    if (!/^otpauth:\/\/totp\//i.test(text)) return null; // counter-based codes need state
    key = url.searchParams.get('secret') || '';
    digits = Number(url.searchParams.get('digits') || 6);
    period = Number(url.searchParams.get('period') || 30);
    algorithm = (url.searchParams.get('algorithm') || 'SHA1').toUpperCase().replace('-', '');
  }
  const bytes = base32(key);
  if (!bytes || !HASHES[algorithm] || ![6, 7, 8].includes(digits) || !(period >= 10 && period <= 300)) return null;
  return { bytes, digits, period, hash: HASHES[algorithm] };
}

export async function otpCode({ bytes, digits, period, hash }, now = Date.now()) {
  const counter = new DataView(new ArrayBuffer(8));
  counter.setBigUint64(0, BigInt(Math.floor(now / 1000 / period)));
  const key = await crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash }, false, ['sign']);
  const mac = new DataView(await crypto.subtle.sign('HMAC', key, counter.buffer));
  const at = mac.getUint8(mac.byteLength - 1) & 15;
  return String((mac.getUint32(at) & 0x7fffffff) % 10 ** digits).padStart(digits, '0');
}
