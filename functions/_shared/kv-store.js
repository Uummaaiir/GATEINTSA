/**
 * Cloudflare KV-based order store.
 * Replaces the file-based OrderStore from the Node.js version.
 *
 * KV key patterns:
 *   order:{orderId}           → order JSON object
 *   rzp:{razorpayOrderId}     → orderId (lookup alias)
 *   lookup:{email}:{phone}    → JSON array of order IDs
 */

import { hmacSha256Hex, timingSafeEqual, randomHex } from './crypto-utils.js';

/**
 * Extracts trailing 10 digits for Indian mobile number comparisons.
 * @param {string} phone
 * @returns {string}
 */
export function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

/**
 * Creates a new order in KV.
 * @param {KVNamespace} kv
 * @param {object} orderData
 * @returns {Promise<object>}
 */
export async function createOrder(kv, orderData) {
  // Store the order
  await kv.put(`order:${orderData.id}`, JSON.stringify(orderData));

  // Create Razorpay order ID alias if present
  if (orderData.razorpayOrderId) {
    await kv.put(`rzp:${orderData.razorpayOrderId}`, orderData.id);
  }

  // Update email+phone lookup index
  const email = String(orderData.buyerEmail || '').toLowerCase();
  const phone = normalizePhone(orderData.buyerPhone);
  if (email && phone) {
    const lookupKey = `lookup:${email}:${phone}`;
    const existing = await kv.get(lookupKey, 'json');
    const ids = Array.isArray(existing) ? existing : [];
    if (!ids.includes(orderData.id)) {
      ids.push(orderData.id);
      await kv.put(lookupKey, JSON.stringify(ids));
    }
  }

  return orderData;
}

/**
 * Finds an order by its local ID or Razorpay order ID.
 * @param {KVNamespace} kv
 * @param {string} orderId
 * @returns {Promise<object|null>}
 */
export async function findById(kv, orderId) {
  const clean = String(orderId || '').trim();
  if (!clean) return null;

  // Try direct lookup
  let order = await kv.get(`order:${clean}`, 'json');
  if (order) return order;

  // Try Razorpay order ID alias
  const localId = await kv.get(`rzp:${clean}`, 'text');
  if (localId) {
    order = await kv.get(`order:${localId}`, 'json');
    if (order) return order;
  }

  return null;
}

/**
 * Marks an order as paid and records payment info.
 * @param {KVNamespace} kv
 * @param {string} orderId
 * @param {{ paymentId: string, signature?: string, mode: string }} paymentInfo
 * @returns {Promise<object|null>}
 */
export async function markPaid(kv, orderId, paymentInfo) {
  const order = await findById(kv, orderId);
  if (!order) return null;

  const updated = {
    ...order,
    status: 'paid',
    paymentId: paymentInfo.paymentId,
    paymentSignature: paymentInfo.signature || null,
    paymentMode: paymentInfo.mode,
    paidAt: order.paidAt || new Date().toISOString()
  };

  await kv.put(`order:${order.id}`, JSON.stringify(updated));
  return updated;
}

/**
 * Finds paid orders by email + phone or email + orderId (IDOR protection).
 * @param {KVNamespace} kv
 * @param {{ email: string, phone?: string, orderId?: string }} query
 * @param {object[]} productsCatalog - products array for enrichment
 * @returns {Promise<object[]>}
 */
export async function findPaidPurchases(kv, query, productsCatalog) {
  const email = String(query.email || '').trim().toLowerCase();
  const phone = normalizePhone(query.phone);
  const qOrderId = String(query.orderId || '').trim();

  if (!email || (!phone && !qOrderId)) return [];

  // If searching by orderId, do a direct lookup
  if (qOrderId) {
    const order = await findById(kv, qOrderId);
    if (!order) return [];
    if (order.status !== 'paid') return [];
    if (String(order.buyerEmail || '').toLowerCase() !== email) return [];
    return [order];
  }

  // Search by email + phone via lookup index
  const lookupKey = `lookup:${email}:${phone}`;
  const ids = await kv.get(lookupKey, 'json');
  if (!Array.isArray(ids) || ids.length === 0) return [];

  const results = [];
  for (const id of ids) {
    const order = await kv.get(`order:${id}`, 'json');
    if (order && order.status === 'paid') {
      results.push(order);
    }
  }

  return results.sort((a, b) => String(b.paidAt || '').localeCompare(String(a.paidAt || '')));
}

/**
 * Creates an expiring HMAC-signed download token.
 * @param {string} signingSecret
 * @param {string} orderId
 * @param {string} productSlug
 * @param {number} [ttlMs=86400000] - Token TTL in milliseconds (default 24h)
 * @returns {Promise<{ token: string, exp: number }>}
 */
export async function createSignedDownloadParams(signingSecret, orderId, productSlug, ttlMs = 24 * 60 * 60 * 1000) {
  const exp = Date.now() + ttlMs;
  const token = await hmacSha256Hex(signingSecret, `${orderId}:${productSlug}:${exp}`);
  return { token, exp };
}

/**
 * Verifies an expiring download token (constant-time).
 * @param {string} signingSecret
 * @param {string} orderId
 * @param {string} productSlug
 * @param {string} token
 * @param {string|number} expRaw
 * @returns {Promise<boolean>}
 */
export async function verifyDownloadToken(signingSecret, orderId, productSlug, token, expRaw) {
  const exp = Number(expRaw);
  if (!orderId || !productSlug || !token || !Number.isFinite(exp)) return false;
  if (exp < Date.now()) return false;

  const expected = await hmacSha256Hex(signingSecret, `${orderId}:${productSlug}:${exp}`);
  return timingSafeEqual(expected, String(token).trim());
}
