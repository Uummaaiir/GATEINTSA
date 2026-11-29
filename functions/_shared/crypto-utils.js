/**
 * Web Crypto API utilities for HMAC-SHA256 operations on Cloudflare Workers runtime.
 * Replaces Node.js `crypto` module usage.
 */

const encoder = new TextEncoder();

/**
 * Computes HMAC-SHA256 and returns raw ArrayBuffer.
 * @param {string|ArrayBuffer} key
 * @param {string} data
 * @returns {Promise<ArrayBuffer>}
 */
export async function hmacSha256(key, data) {
  const keyBytes = typeof key === 'string' ? encoder.encode(key) : key;
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(data));
}

/**
 * Computes HMAC-SHA256 and returns lowercase hex string.
 * @param {string|ArrayBuffer} key
 * @param {string} data
 * @returns {Promise<string>}
 */
export async function hmacSha256Hex(key, data) {
  const buf = await hmacSha256(key, data);
  return bufToHex(buf);
}

/**
 * Computes SHA-256 hash of a string and returns lowercase hex.
 * @param {string} data
 * @returns {Promise<string>}
 */
export async function sha256Hex(data) {
  const buf = await crypto.subtle.digest('SHA-256', encoder.encode(data));
  return bufToHex(buf);
}

/**
 * Converts ArrayBuffer to lowercase hex string.
 * @param {ArrayBuffer} buf
 * @returns {string}
 */
export function bufToHex(buf) {
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Constant-time comparison of two hex signature strings.
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

/**
 * Generates an AWS SigV4 signing key for Backblaze B2 presigned URLs.
 * @param {string} secretAccessKey
 * @param {string} dateStamp  YYYYMMDD
 * @param {string} region     e.g. 'us-west-004'
 * @param {string} service    e.g. 's3'
 * @returns {Promise<ArrayBuffer>}
 */
export async function generateSigningKey(secretAccessKey, dateStamp, region, service) {
  const kDate = await hmacSha256(encoder.encode('AWS4' + secretAccessKey), dateStamp);
  const kRegion = await hmacSha256(kDate, region);
  const kService = await hmacSha256(kRegion, service);
  return hmacSha256(kService, 'aws4_request');
}

/**
 * Generates a cryptographically random hex string.
 * @param {number} bytes
 * @returns {string}
 */
export function randomHex(bytes) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return bufToHex(arr);
}
