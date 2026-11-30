/**
 * Razorpay integration for Cloudflare Workers runtime.
 * Uses fetch() and Web Crypto API instead of Node.js http/crypto.
 */

import { hmacSha256Hex, timingSafeEqual } from './crypto-utils.js';
import { resolveRazorpayCredentials } from './config.js';

/**
 * Creates a Razorpay order via their REST API.
 * @param {object} env - Cloudflare env with Razorpay credentials
 * @param {{ amountPaise: number, currency: string, receipt: string, notes?: Record<string,string> }} payload
 * @returns {Promise<object>}
 */
export async function createRazorpayOrder(env, payload) {
  const { keyId, keySecret } = resolveRazorpayCredentials(env);
  const auth = btoa(`${keyId}:${keySecret}`);
  const body = JSON.stringify({
    amount: payload.amountPaise,
    currency: payload.currency || 'INR',
    receipt: payload.receipt,
    notes: payload.notes || {}
  });

  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${auth}`,
      'Content-Type': 'application/json'
    },
    body
  });

  const data = await res.json();
  if (!res.ok) {
    const msg = (data.error && data.error.description) || `Razorpay API returned HTTP ${res.status}`;
    const err = new Error(msg);
    err.status = res.status >= 400 && res.status < 500 ? 400 : 502;
    throw err;
  }
  return data;
}

/**
 * Verifies Razorpay Checkout HMAC-SHA256 signature (constant-time).
 * @param {string} keySecret
 * @param {string} orderId
 * @param {string} paymentId
 * @param {string} signature
 * @returns {Promise<boolean>}
 */
export async function verifyRazorpaySignature(keySecret, orderId, paymentId, signature) {
  if (!keySecret || !orderId || !paymentId || !signature) return false;
  const expected = await hmacSha256Hex(keySecret, `${orderId}|${paymentId}`);
  return timingSafeEqual(expected, String(signature).trim());
}

/**
 * Verifies Razorpay webhook X-Razorpay-Signature header (constant-time).
 * @param {string} webhookSecret
 * @param {string} rawBody
 * @param {string} signature
 * @returns {Promise<boolean>}
 */
export async function verifyRazorpayWebhookSignature(webhookSecret, rawBody, signature) {
  if (!webhookSecret || !rawBody || !signature) return false;
  const expected = await hmacSha256Hex(webhookSecret, rawBody);
  return timingSafeEqual(expected, String(signature).trim());
}
