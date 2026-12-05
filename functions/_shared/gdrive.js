/**
 * Google Drive API v3 permission helper for Cloudflare Workers runtime.
 * Signs service-account RS256 JWTs using Web Crypto API (no Node modules).
 */

const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';
const DEFAULT_DRIVE_FOLDER_ID = '1g7Tzcx9FejF4wJIy4joYOFkRNDyQR6M1';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';

function toBase64Url(input) {
  const bytes = typeof input === 'string'
    ? new TextEncoder().encode(input)
    : new Uint8Array(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function pemToArrayBuffer(pem) {
  const cleaned = String(pem || '')
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Resolves Google Drive service account configuration from Cloudflare env bindings.
 * Supports GOOGLE_SERVICE_ACCOUNT_JSON or split GOOGLE_CLIENT_EMAIL / GOOGLE_PRIVATE_KEY.
 * @param {object} env
 * @returns {{ configured: boolean, folderId: string, clientEmail: string, privateKey: string, tokenUri: string }}
 */
export function resolveDriveConfig(env) {
  const folderId = String((env && env.GOOGLE_DRIVE_FOLDER_ID) || DEFAULT_DRIVE_FOLDER_ID).trim();
  let clientEmail = String((env && env.GOOGLE_CLIENT_EMAIL) || '').trim();
  let privateKey = String((env && env.GOOGLE_PRIVATE_KEY) || '').trim();
  let tokenUri = String((env && env.GOOGLE_TOKEN_URI) || DEFAULT_TOKEN_URI).trim();

  const rawJson = String((env && env.GOOGLE_SERVICE_ACCOUNT_JSON) || '').trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      clientEmail = String(parsed.client_email || clientEmail).trim();
      privateKey = String(parsed.private_key || privateKey).trim();
      tokenUri = String(parsed.token_uri || tokenUri || DEFAULT_TOKEN_URI).trim();
    } catch {
      return { configured: false, folderId, clientEmail: '', privateKey: '', tokenUri: DEFAULT_TOKEN_URI };
    }
  }

  return {
    configured: Boolean(folderId && clientEmail && privateKey),
    folderId,
    clientEmail,
    privateKey,
    tokenUri: tokenUri || DEFAULT_TOKEN_URI
  };
}

/**
 * Generates an RS256 Google OAuth2 access token using Web Crypto.
 * @param {{ clientEmail: string, privateKey: string, tokenUri: string }} config
 * @returns {Promise<string>}
 */
export async function getGoogleAccessToken(config) {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = toBase64Url(JSON.stringify({
    iss: config.clientEmail,
    scope: DRIVE_SCOPE,
    aud: config.tokenUri,
    iat: nowSec,
    exp: nowSec + 3600
  }));

  const signingInput = `${header}.${claimSet}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(config.privateKey),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(signingInput)
  );
  const assertion = `${signingInput}.${toBase64Url(sigBuf)}`;

  const res = await fetch(config.tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${encodeURIComponent(assertion)}`
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || `Google OAuth token error (${res.status})`);
  }
  return data.access_token;
}

/**
 * Read-only check verifying folder access and sharing capability for diagnostics.
 * @param {object} env
 * @param {string} [folderIdOverride]
 * @returns {Promise<object>}
 */
export async function verifyDriveFolderMetadata(env, folderIdOverride = '') {
  const config = resolveDriveConfig(env);
  if (!config.configured) {
    return { ok: false, configured: false, reason: 'Missing Google Drive credentials' };
  }
  const folderId = folderIdOverride || config.folderId;
  const accessToken = await getGoogleAccessToken(config);
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?fields=id,name,mimeType,capabilities&supportsAllDrives=true`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const data = await res.json().catch(() => ({}));
  return {
    ok: res.ok,
    status: res.status,
    configured: true,
    clientEmail: config.clientEmail,
    folderId,
    data
  };
}

/**
 * Grants read access on the bonus Google Drive folder to the buyer's email.
 * Never throws; returns structured grant status for receipt & KV persistence.
 * @param {{ env: object, email: string, folderId?: string, orderId?: string }} params
 * @returns {Promise<object>}
 */
export async function grantDriveFolderReaderAccess({ env, email, folderId = '', orderId = '', productTitle = '' }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const checkedAt = new Date().toISOString();
  const config = resolveDriveConfig(env);
  const targetFolderId = String(folderId || config.folderId || DEFAULT_DRIVE_FOLDER_ID).trim();

  if (!cleanEmail) {
    return { granted: false, email: '', folderId: targetFolderId, checkedAt, error: 'Missing buyer email.' };
  }
  if (!config.configured) {
    return {
      granted: false,
      skipped: true,
      email: cleanEmail,
      folderId: targetFolderId,
      checkedAt,
      error: 'Google Drive credentials not configured on server.'
    };
  }

  try {
    const accessToken = await getGoogleAccessToken(config);
    const endpoint = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(targetFolderId)}/permissions?supportsAllDrives=true&sendNotificationEmail=true`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        type: 'user',
        role: 'reader',
        emailAddress: cleanEmail,
        emailMessage: `Thank you for your purchase (${productTitle || 'Gate Saviour'}, Order ${orderId || 'Verified Order'})! You now have reader access to our continuously updated General Aptitude Notes folder on Google Drive.`
      })
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.id) {
      return {
        granted: true,
        notificationSent: true,
        permissionId: data.id,
        email: cleanEmail,
        folderId: targetFolderId,
        checkedAt
      };
    }

    // Retry without notification email if domain/account blocks email notification
    if (res.status === 400) {
      const silentEndpoint = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(targetFolderId)}/permissions?supportsAllDrives=true&sendNotificationEmail=false`;
      const retryRes = await fetch(silentEndpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          type: 'user',
          role: 'reader',
          emailAddress: cleanEmail
        })
      });
      const retryData = await retryRes.json().catch(() => ({}));
      if (retryRes.ok && retryData.id) {
        return {
          granted: true,
          notificationSent: false,
          permissionId: retryData.id,
          email: cleanEmail,
          folderId: targetFolderId,
          checkedAt
        };
      }
      return {
        granted: false,
        email: cleanEmail,
        folderId: targetFolderId,
        checkedAt,
        error: retryData?.error?.message || data?.error?.message || `Google Drive API returned ${retryRes.status}`
      };
    }

    return {
      granted: false,
      email: cleanEmail,
      folderId: targetFolderId,
      checkedAt,
      error: data?.error?.message || `Google Drive API returned ${res.status}`
    };
  } catch (err) {
    return {
      granted: false,
      email: cleanEmail,
      folderId: targetFolderId,
      checkedAt,
      error: err instanceof Error ? err.message : 'Google Drive share failed.'
    };
  }
}
