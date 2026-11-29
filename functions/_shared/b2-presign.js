/**
 * Backblaze B2 S3-compatible presigned URL generator.
 * Uses AWS Signature V4 via Web Crypto API.
 */

import { sha256Hex, generateSigningKey, bufToHex, hmacSha256 } from './crypto-utils.js';

/**
 * RFC 3986 percent-encoding required by AWS Signature V4.
 * Encodes ! ' ( ) * in addition to encodeURIComponent.
 * @param {string} str
 * @returns {string}
 */
function rfc3986Encode(str) {
  return encodeURIComponent(str).replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/**
 * Generates a presigned GET or HEAD URL for a Backblaze B2 object.
 * @param {object} b2Config
 * @param {string} b2Config.keyId       - B2 Application Key ID (access key)
 * @param {string} b2Config.appKey      - B2 Application Key (secret key)
 * @param {string} b2Config.bucketName  - B2 bucket name
 * @param {string} b2Config.region      - B2 region (e.g., 'us-west-004')
 * @param {string} b2Config.endpoint    - B2 S3 endpoint (e.g., 's3.us-west-004.backblazeb2.com')
 * @param {string} objectKey            - Object key (filename) in the bucket
 * @param {number} [expiresInSeconds=3600] - URL validity in seconds (max 604800 = 7 days)
 * @param {string} [method='GET']       - HTTP method ('GET' or 'HEAD')
 * @param {string} [downloadFileName]   - Optional filename for response-content-disposition
 * @returns {Promise<string>} - Presigned URL
 */
export async function createPresignedDownloadUrl(
  b2Config,
  objectKey,
  expiresInSeconds = 3600,
  method = 'GET',
  downloadFileName = ''
) {
  const { keyId, appKey, bucketName, region, endpoint } = b2Config;
  const service = 's3';
  const httpMethod = method.toUpperCase();
  const host = `${bucketName}.${endpoint}`;
  const encodedKey = objectKey.split('/').map(rfc3986Encode).join('/');
  const canonicalUri = `/${encodedKey}`;

  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10).replace(/-/g, '');
  const amzDate = dateStamp + 'T' + now.toISOString().slice(11, 19).replace(/:/g, '') + 'Z';
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const credential = `${keyId}/${credentialScope}`;

  const paramEntries = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', credential],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expiresInSeconds)],
    ['X-Amz-SignedHeaders', 'host']
  ];

  if (httpMethod === 'GET' && downloadFileName) {
    const cleanName = downloadFileName.replace(/["\r\n]/g, '');
    paramEntries.push(['response-content-disposition', `attachment; filename="${cleanName}"`]);
  }

  // AWS SigV4 requires sorting strictly by UTF-8 byte order (code point order), NOT localeCompare
  paramEntries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

  const canonicalQueryString = paramEntries
    .map(([k, v]) => `${rfc3986Encode(k)}=${rfc3986Encode(v)}`)
    .join('&');

  const canonicalHeaders = `host:${host}\n`;
  const signedHeaders = 'host';
  const payloadHash = 'UNSIGNED-PAYLOAD';

  const canonicalRequest = [
    httpMethod,
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    payloadHash
  ].join('\n');

  const canonicalRequestHash = await sha256Hex(canonicalRequest);
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    canonicalRequestHash
  ].join('\n');

  const signingKey = await generateSigningKey(appKey, dateStamp, region, service);
  const signatureBuffer = await hmacSha256(signingKey, stringToSign);
  const signature = bufToHex(signatureBuffer);

  return `https://${host}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
}

/**
 * Builds normalized B2 config from Cloudflare env variables.
 * Tolerates accidental https:// prefix, trailing slashes, or whitespace.
 * @param {object} env
 * @returns {object|null} - Returns null if B2 is not configured
 */
export function getB2Config(env) {
  const keyId = String(env.B2_KEY_ID || '').trim();
  const appKey = String(env.B2_APP_KEY || '').trim();
  const bucketName = String(env.B2_BUCKET_NAME || '').trim();
  if (!keyId || !appKey || !bucketName) return null;

  let endpoint = String(env.B2_ENDPOINT || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');

  // If user accidentally included bucket prefix (e.g. mybucket.s3.us-east-005.backblazeb2.com), strip it
  const bucketPrefix = `${bucketName}.`;
  if (endpoint.toLowerCase().startsWith(bucketPrefix.toLowerCase())) {
    endpoint = endpoint.slice(bucketPrefix.length);
  }

  let region = String(env.B2_REGION || '').trim();
  if (!region && endpoint) {
    const match = endpoint.match(/^s3\.([a-z0-9-]+)\.backblazeb2\.com$/i);
    if (match) region = match[1];
  }
  if (!region) region = 'us-west-004';
  if (!endpoint) endpoint = `s3.${region}.backblazeb2.com`;

  return { keyId, appKey, bucketName, region, endpoint };
}
