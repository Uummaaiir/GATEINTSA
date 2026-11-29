'use strict';

const https = require('node:https');
const crypto = require('node:crypto');

/**
 * Checks whether live/test Razorpay credentials are configured.
 * @param {{ razorpayKeyId: string, razorpayKeySecret: string }} cfg
 * @returns {boolean}
 */
function isRazorpayConfigured(cfg) {
  return Boolean(cfg.razorpayKeyId && cfg.razorpayKeySecret);
}

/**
 * Calls the Razorpay Orders API to create a server-side INR order.
 * @param {{ razorpayKeyId: string, razorpayKeySecret: string }} cfg
 * @param {{ amountPaise: number, currency: string, receipt: string, notes: Record<string, string> }} payload
 * @returns {Promise<object>}
 */
function createRazorpayOrder(cfg, payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      amount: payload.amountPaise,
      currency: payload.currency || 'INR',
      receipt: payload.receipt,
      notes: payload.notes || {}
    });

    const auth = Buffer.from(`${cfg.razorpayKeyId}:${cfg.razorpayKeySecret}`).toString('base64');
    const req = https.request(
      {
        hostname: 'api.razorpay.com',
        path: '/v1/orders',
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body)
        },
        timeout: 15000
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(raw || '{}');
            if (res.statusCode >= 200 && res.statusCode < 300) {
              resolve(parsed);
            } else {
              const msg =
                (parsed.error && parsed.error.description) ||
                `Razorpay API returned HTTP ${res.statusCode}`;
              reject(new Error(msg));
            }
          } catch (err) {
            reject(new Error(`Invalid JSON from Razorpay: ${err.message}`));
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Razorpay API request timed out'));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

/**
 * Timing-safe verification of Razorpay Checkout HMAC-SHA256 signature.
 * @param {string} keySecret
 * @param {string} orderId
 * @param {string} paymentId
 * @param {string} signature
 * @returns {boolean}
 */
function verifyRazorpaySignature(keySecret, orderId, paymentId, signature) {
  if (!keySecret || !orderId || !paymentId || !signature) return false;
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  return timingSafeHexEqual(expected, String(signature).trim());
}

/**
 * Timing-safe verification of X-Razorpay-Signature webhook header against raw JSON payload.
 * @param {string} webhookSecret
 * @param {string|Buffer} rawBody
 * @param {string} signature
 * @returns {boolean}
 */
function verifyRazorpayWebhookSignature(webhookSecret, rawBody, signature) {
  if (!webhookSecret || !rawBody || !signature) return false;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  return timingSafeHexEqual(expected, String(signature).trim());
}

/**
 * Constant-time comparison of two UTF-8 hex signature strings.
 * @param {string} expectedHex
 * @param {string} providedHex
 * @returns {boolean}
 */
function timingSafeHexEqual(expectedHex, providedHex) {
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const providedBuf = Buffer.from(providedHex, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

module.exports = {
  isRazorpayConfigured,
  createRazorpayOrder,
  verifyRazorpaySignature,
  verifyRazorpayWebhookSignature
};
