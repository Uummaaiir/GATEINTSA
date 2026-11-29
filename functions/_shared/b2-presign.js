/**
 * Backblaze B2 S3-compatible presigned URL generator.
 * Uses AWS Signature V4 via Web Crypto API.
 */

import { sha256Hex, generateSigningKey, bufToHex, hmacSha256 } from './crypto-utils.js';

/**
 * Generates a presigned GET URL for a Backblaze B2 object.
 * @param {object} b2Config
 * @param {string} b2Config.keyId       - B2 Application Key ID (access key)
 * @param {string} b2Config.appKey      - B2 Application Key (secret key)
 * @param {string} b2Config.bucketName  - B2 bucket name
 * @param {string} b2Config.region      - B2 region (e.g., 'us-west-004')
 * @param {string} b2Config.endpoint    - B2 S3 endpoint (e.g., 's3.us-west-004.backblazeb2.com')
 * @param {string} objectKey            - Object key (filename) in the bucket
 * @param {number} [expiresInSeconds=3600] - URL validity in seconds (max 604800 = 7 days)
 * @returns {Promise<string>} - Presigned URL
 */
export async function createPresignedDownloadUrl(b2Config, objectKey, expiresInSeconds = 3600) {
  const { keyId, appKey, bucketName, region, endpoint } = b2Config;
  const service = 's3';
  const method = 'GET';
  const host = `${bucketName}.${endpoint}`;
  const encodedKey = objectKey.split('/').map(encodeURIComponent).join('/');
  const canonicalUri = `/${encodedKey}`;

  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10).replace(/-/g, '');
  const amzDate = dateStamp + 'T' + now.toISOString().slice(11, 19).replace(/:/g, '') + 'Z';
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const credential = `${keyId}/${credentialScope}`;

  // Canonical query string (alphabetically sorted)
  const queryParams = new URLSearchParams();
  queryParams.set('X-Amz-Algorithm', 'AWS4-HMAC-SHA256');
  queryParams.set('X-Amz-Credential', credential);
  queryParams.set('X-Amz-Date', amzDate);
  queryParams.set('X-Amz-Expires', String(expiresInSeconds));
  queryParams.set('X-Amz-SignedHeaders', 'host');

  // Sort query params alphabetically for canonical query string
  const sortedParams = [...queryParams.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const canonicalQueryString = sortedParams
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

  // Canonical headers
  const canonicalHeaders = `host:${host}\n`;
  const signedHeaders = 'host';

  // For presigned URLs, payload hash is UNSIGNED-PAYLOAD
  const payloadHash = 'UNSIGNED-PAYLOAD';

  // Canonical request
  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    payloadHash
  ].join('\n');

  // String to sign
  const canonicalRequestHash = await sha256Hex(canonicalRequest);
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    canonicalRequestHash
  ].join('\n');

  // Signing key
  const signingKey = await generateSigningKey(appKey, dateStamp, region, service);

  // Signature
  const signatureBuffer = await hmacSha256(signingKey, stringToSign);
  const signature = bufToHex(signatureBuffer);

  // Construct final URL
  return `https://${host}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
}

/**
 * Builds B2 config from Cloudflare env variables.
 * @param {object} env
 * @returns {object|null} - Returns null if B2 is not configured
 */
export function getB2Config(env) {
  if (!env.B2_KEY_ID || !env.B2_APP_KEY || !env.B2_BUCKET_NAME) return null;
  return {
    keyId: env.B2_KEY_ID,
    appKey: env.B2_APP_KEY,
    bucketName: env.B2_BUCKET_NAME,
    region: env.B2_REGION || 'us-west-004',
    endpoint: env.B2_ENDPOINT || `s3.${env.B2_REGION || 'us-west-004'}.backblazeb2.com`
  };
}
