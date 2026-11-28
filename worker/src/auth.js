// Web Crypto API helpers for Cloudflare Workers (no Node.js dependencies)

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// Argentina (Buenos Aires) is permanently UTC-3 (no DST)
const BA_OFFSET_MS = -3 * 60 * 60 * 1000;

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function constantTimeStringEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  return constantTimeEqual(encoder.encode(a), encoder.encode(b));
}

export async function signToken(payload, secret, ttlDays = 7) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret || 'lorien-ceramica-caba-secret-2026'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const body = bytesToBase64Url(
    encoder.encode(
      JSON.stringify({
        ...payload,
        exp: Date.now() + ttlDays * 24 * 60 * 60 * 1000,
      })
    )
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(body));
  return `${body}.${bytesToBase64Url(new Uint8Array(sig))}`;
}

export async function verifyToken(token, secret) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret || 'lorien-ceramica-caba-secret-2026'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const expected = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(body)));
  let provided;
  try {
    provided = base64UrlToBytes(sig);
  } catch {
    return null;
  }
  if (!constantTimeEqual(expected, provided)) return null;
  try {
    const parsed = JSON.parse(decoder.decode(base64UrlToBytes(body)));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(String(password)),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    baseKey,
    256
  );
  return `pbkdf2:${bytesToHex(salt)}:${bytesToHex(new Uint8Array(bits))}`;
}

export async function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.startsWith('pbkdf2:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const salt = hexToBytes(parts[1]);
  const expected = hexToBytes(parts[2]);
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(String(password)),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    baseKey,
    256
  );
  return constantTimeEqual(new Uint8Array(bits), expected);
}

export function getBuenosAiresTodayIso(nowMs = Date.now()) {
  const ba = new Date(nowMs + BA_OFFSET_MS);
  const y = ba.getUTCFullYear();
  const m = String(ba.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ba.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parses a Buenos Aires wall-clock date/time (UTC-3) into UTC epoch ms.
 */
export function parseClassDateTimeMs(isoDate, hhmm) {
  const [y, m, d] = String(isoDate).split('-').map(Number);
  const [hh, mm] = String(hhmm || '00:00').split(':').map(Number);
  // Buenos Aires is UTC-3 -> UTC time is wall-clock + 3 hours
  return Date.UTC(y, (m || 1) - 1, d || 1, (hh || 0) + 3, mm || 0, 0, 0);
}

export function computeHoursUntilClass(isoDate, hhmm, nowMs = Date.now()) {
  const startMs = parseClassDateTimeMs(isoDate, hhmm);
  return (startMs - nowMs) / (1000 * 60 * 60);
}

export function addDaysToIso(isoDate, days) {
  const [y, m, d] = String(isoDate).split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function randomInt(min, maxExclusive) {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return min + (arr[0] % (maxExclusive - min));
}

export function randomHex(byteLen = 6) {
  const arr = new Uint8Array(byteLen);
  crypto.getRandomValues(arr);
  return bytesToHex(arr);
}
