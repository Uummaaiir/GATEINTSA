/**
 * Optional Google OAuth 2.0 + HMAC-signed HttpOnly session helpers for Cloudflare Workers.
 */

import { hmacSha256Hex, timingSafeEqual } from './crypto-utils.js';

export const SESSION_COOKIE_NAME = 'gs_session';
export const OAUTH_STATE_COOKIE_NAME = 'gs_oauth_state';
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

function toBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded) {
  const padded = String(encoded || '').replace(/-/g, '+').replace(/_/g, '/') +
    '==='.slice((String(encoded || '').length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Resolves Google OAuth Client credentials from environment bindings.
 * @param {object} env
 * @returns {{ configured: boolean, clientId: string, clientSecret: string }}
 */
export function resolveGoogleOAuthConfig(env) {
  const clientId = String((env && env.GOOGLE_OAUTH_CLIENT_ID) || '').trim();
  const clientSecret = String((env && env.GOOGLE_OAUTH_CLIENT_SECRET) || '').trim();
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret
  };
}

/**
 * Validates that a post-auth redirect target stays strictly relative to this site.
 * @param {string|null|undefined} rawPath
 * @param {string} [fallback='/library']
 * @returns {string}
 */
export function sanitizeRedirectPath(rawPath, fallback = '/library') {
  const val = String(rawPath || '').trim();
  if (!val || !val.startsWith('/') || val.startsWith('//') || val.startsWith('/\\')) {
    return fallback;
  }
  return val;
}

/**
 * Parses Cookie request header into a key/value map.
 * @param {Request} request
 * @returns {Map<string, string>}
 */
export function parseCookies(request) {
  const map = new Map();
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        map.set(key, decodeURIComponent(val));
      } catch {
        map.set(key, val);
      }
    }
  }
  return map;
}

/**
 * Builds a cookie header string with secure defaults.
 * @param {string} name
 * @param {string} value
 * @param {{ maxAge?: number, secure?: boolean }} [opts]
 * @returns {string}
 */
export function serializeCookie(name, value, opts = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (typeof opts.maxAge === 'number') {
    parts.push(`Max-Age=${Math.max(0, Math.floor(opts.maxAge))}`);
  }
  if (opts.secure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

/**
 * Creates an HMAC-SHA256 signed JSON token.
 * @param {string} secret
 * @param {object} payload
 * @returns {Promise<string>}
 */
export async function createSignedToken(secret, payload) {
  const body = toBase64Url(JSON.stringify(payload));
  const sig = await hmacSha256Hex(secret, body);
  return `${body}.${sig}`;
}

/**
 * Verifies an HMAC-SHA256 signed JSON token and returns parsed payload.
 * @param {string} secret
 * @param {string} token
 * @returns {Promise<object|null>}
 */
export async function verifySignedToken(secret, token) {
  if (!secret || !token || typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!body || !sig) return null;

  const expected = await hmacSha256Hex(secret, body);
  if (!timingSafeEqual(expected, sig)) return null;

  try {
    const parsed = JSON.parse(fromBase64Url(body));
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.exp && Number(parsed.exp) < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Reads and verifies the current optional signed-in user session from cookies.
 * Returns null cleanly if unauthenticated or invalid.
 * @param {Request} request
 * @param {string} signingSecret
 * @returns {Promise<{ sub: string, email: string, name: string, initial: string }|null>}
 */
export async function readSessionUser(request, signingSecret) {
  if (!signingSecret) return null;
  const cookies = parseCookies(request);
  const raw = cookies.get(SESSION_COOKIE_NAME);
  if (!raw) return null;

  const data = await verifySignedToken(signingSecret, raw);
  if (!data || data.type !== 'session' || !data.email || data.emailVerified !== true) {
    return null;
  }
  const email = String(data.email).trim().toLowerCase();
  const name = String(data.name || email.split('@')[0] || 'Student').trim();
  const initial = (name[0] || email[0] || 'G').toUpperCase();
  return {
    sub: String(data.sub || ''),
    email,
    name,
    initial
  };
}

/**
 * Builds signed OAuth state cookie token.
 * @param {string} signingSecret
 * @param {string} nonce
 * @param {string} nextPath
 * @returns {Promise<string>}
 */
export function createOAuthStateToken(signingSecret, nonce, nextPath) {
  return createSignedToken(signingSecret, {
    type: 'oauth_state',
    nonce,
    next: sanitizeRedirectPath(nextPath, '/library'),
    exp: Date.now() + OAUTH_STATE_TTL_MS
  });
}

/**
 * Builds signed user session cookie token.
 * @param {string} signingSecret
 * @param {{ sub: string, email: string, name: string }} user
 * @returns {Promise<string>}
 */
export function createSessionToken(signingSecret, user) {
  return createSignedToken(signingSecret, {
    type: 'session',
    sub: String(user.sub || ''),
    email: String(user.email || '').trim().toLowerCase(),
    emailVerified: true,
    name: String(user.name || '').trim(),
    iat: Date.now(),
    exp: Date.now() + SESSION_TTL_MS
  });
}

/**
 * Exchanges Google OAuth authorization code for verified user profile.
 * @param {{ clientId: string, clientSecret: string, code: string, redirectUri: string }} params
 * @returns {Promise<{ sub: string, email: string, name: string }>}
 */
export async function exchangeGoogleCodeForUser({ clientId, clientSecret, code, redirectUri }) {
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code'
    }).toString()
  });

  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(tokenData.error_description || tokenData.error || 'Failed to complete Google sign-in.');
  }

  const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` }
  });
  const profile = await profileRes.json().catch(() => ({}));
  if (!profileRes.ok || !profile.email || profile.email_verified !== true) {
    throw new Error('Could not verify your Google email address.');
  }

  return {
    sub: String(profile.sub || ''),
    email: String(profile.email).trim().toLowerCase(),
    name: String(profile.name || profile.given_name || profile.email.split('@')[0] || 'Student').trim()
  };
}
