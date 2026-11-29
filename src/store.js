'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

/**
 * Manages persisted orders and expiring signed PDF download tokens in data/orders.json.
 */
class OrderStore {
  /**
   * @param {string} dataDir
   * @param {string} signingSecret
   * @param {number} [tokenTtlMs]
   */
  constructor(dataDir, signingSecret, tokenTtlMs = 24 * 60 * 60 * 1000) {
    this.dataDir = dataDir;
    this.ordersFile = path.join(dataDir, 'orders.json');
    this.signingSecret = signingSecret;
    this.tokenTtlMs = tokenTtlMs;
    fs.mkdirSync(dataDir, { recursive: true });
    if (!fs.existsSync(this.ordersFile)) {
      this.#writeAll([]);
    }
  }

  /**
   * @returns {Array<object>}
   */
  #readAll() {
    try {
      const raw = fs.readFileSync(this.ordersFile, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  /**
   * Atomic write using temporary file + rename.
   * @param {Array<object>} orders
   */
  #writeAll(orders) {
    const tmp = `${this.ordersFile}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(orders, null, 2), 'utf8');
    fs.renameSync(tmp, this.ordersFile);
  }

  /**
   * Creates a new pending order record.
   * @param {object} orderData
   * @returns {object}
   */
  createOrder(orderData) {
    const orders = this.#readAll();
    orders.push(orderData);
    this.#writeAll(orders);
    return orderData;
  }

  /**
   * Finds an order by internal id or Razorpay order id.
   * @param {string} orderId
   * @returns {object|null}
   */
  findById(orderId) {
    const clean = String(orderId || '').trim();
    if (!clean) return null;
    const orders = this.#readAll();
    return orders.find((o) => o.id === clean || o.razorpayOrderId === clean) || null;
  }

  /**
   * Marks an order paid and records Razorpay/demo payment identifiers.
   * @param {string} orderId
   * @param {{ paymentId: string, signature?: string, mode: string }} paymentInfo
   * @returns {object|null}
   */
  markPaid(orderId, paymentInfo) {
    const orders = this.#readAll();
    const index = orders.findIndex(
      (o) => o.id === orderId || o.razorpayOrderId === orderId
    );
    if (index === -1) return null;
    orders[index] = {
      ...orders[index],
      status: 'paid',
      paymentId: paymentInfo.paymentId,
      paymentSignature: paymentInfo.signature || null,
      paymentMode: paymentInfo.mode,
      paidAt: orders[index].paidAt || new Date().toISOString()
    };
    this.#writeAll(orders);
    return orders[index];
  }

  /**
   * Looks up paid orders requiring registered email plus either matching phone or order ID.
   * @param {{ email: string, phone?: string, orderId?: string }} query
   * @returns {Array<object>}
   */
  findPaidPurchases(query) {
    const email = String(query.email || '').trim().toLowerCase();
    const phone = normalizePhone(query.phone);
    const orderId = String(query.orderId || '').trim();
    if (!email || (!phone && !orderId)) return [];

    const orders = this.#readAll().filter(
      (o) =>
        o.status === 'paid' &&
        String(o.buyerEmail || '').toLowerCase() === email
    );

    if (orderId) {
      return orders.filter(
        (o) => o.id === orderId || o.razorpayOrderId === orderId
      );
    }

    return orders
      .filter((o) => normalizePhone(o.buyerPhone) === phone)
      .sort((a, b) => String(b.paidAt).localeCompare(String(a.paidAt)));
  }

  /**
   * Creates an expiring HMAC-SHA256 signed download token (`exp` query param + `token` hex).
   * @param {string} orderId
   * @param {string} productSlug
   * @param {number} [nowMs]
   * @returns {{ token: string, exp: number }}
   */
  createSignedDownloadParams(orderId, productSlug, nowMs = Date.now()) {
    const exp = nowMs + this.tokenTtlMs;
    const token = crypto
      .createHmac('sha256', this.signingSecret)
      .update(`${orderId}:${productSlug}:${exp}`)
      .digest('hex');
    return { token, exp };
  }

  /**
   * Verifies an expiring download token in constant time.
   * @param {string} orderId
   * @param {string} productSlug
   * @param {string} token
   * @param {string|number} expRaw
   * @param {number} [nowMs]
   * @returns {boolean}
   */
  verifyDownloadToken(orderId, productSlug, token, expRaw, nowMs = Date.now()) {
    const exp = Number(expRaw);
    if (!orderId || !productSlug || !token || !Number.isFinite(exp)) return false;
    if (exp < nowMs) return false;

    const expected = crypto
      .createHmac('sha256', this.signingSecret)
      .update(`${orderId}:${productSlug}:${exp}`)
      .digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(String(token).trim(), 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
}

/**
 * Extracts trailing 10 digits for Indian mobile number comparisons.
 * @param {string} phone
 * @returns {string}
 */
function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

module.exports = {
  OrderStore,
  normalizePhone
};
