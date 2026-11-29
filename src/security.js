'use strict';

/**
 * Custom error class for safe client-facing 4xx errors.
 */
class ClientError extends Error {
  /**
   * @param {number} statusCode
   * @param {string} message
   */
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

/**
 * Sliding-window in-memory rate limiter keyed by client IP and route bucket.
 */
class RateLimiter {
  constructor() {
    this.buckets = new Map();
    this.lastSweep = Date.now();
  }

  /**
   * Checks whether a request is within rate limits.
   * @param {string} key
   * @param {number} limit
   * @param {number} windowMs
   * @returns {{ allowed: boolean, remaining: number, retryAfterSeconds: number }}
   */
  check(key, limit, windowMs) {
    const now = Date.now();
    if (now - this.lastSweep > 60000) {
      this.#sweep(now);
    }

    const cutoff = now - windowMs;
    const entry = this.buckets.get(key) || { timestamps: [], maxWindowMs: windowMs };
    entry.maxWindowMs = Math.max(entry.maxWindowMs, windowMs);
    entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

    if (entry.timestamps.length >= limit) {
      const oldest = entry.timestamps[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      this.buckets.set(key, entry);
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    entry.timestamps.push(now);
    this.buckets.set(key, entry);
    return {
      allowed: true,
      remaining: Math.max(0, limit - entry.timestamps.length),
      retryAfterSeconds: 0
    };
  }

  /**
   * Removes expired entries to keep memory bounded.
   * @param {number} now
   */
  #sweep(now) {
    this.lastSweep = now;
    for (const [key, entry] of this.buckets.entries()) {
      const cutoff = now - entry.maxWindowMs;
      entry.timestamps = entry.timestamps.filter((t) => t > cutoff);
      if (entry.timestamps.length === 0) {
        this.buckets.delete(key);
      }
    }
  }
}

/**
 * Extracts client IP safely, respecting X-Forwarded-For only when trustProxy is true.
 * @param {import('node:http').IncomingMessage} req
 * @param {boolean} trustProxy
 * @returns {string}
 */
function getClientIp(req, trustProxy) {
  if (trustProxy) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
      return forwarded.split(',')[0].trim();
    }
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

/**
 * Applies defensive HTTP security headers including CSP and optional HSTS.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {{ trustProxy?: boolean }} [opts]
 */
function applySecurityHeaders(req, res, opts = {}) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' https://checkout.razorpay.com",
      "frame-src https://api.razorpay.com https://checkout.razorpay.com",
      "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com",
      "img-src 'self' data:",
      "style-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'"
    ].join('; ')
  );

  const isHttps =
    (req.socket && req.socket.encrypted) ||
    (opts.trustProxy && String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https');
  if (isHttps) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
}

/**
 * Verifies same-origin / allowed-origin for browser POST API requests (CSRF mitigation).
 * @param {import('node:http').IncomingMessage} req
 * @param {string} allowedOrigin
 * @returns {boolean}
 */
function isAllowedRequestOrigin(req, allowedOrigin) {
  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;
  const candidate = originHeader || refererHeader;
  if (!candidate) {
    // Non-browser API clients (curl/tests) omit Origin and Referer.
    return true;
  }

  let parsedCandidate;
  try {
    parsedCandidate = new URL(candidate);
  } catch {
    return false;
  }

  if (allowedOrigin) {
    try {
      const configured = new URL(allowedOrigin);
      if (parsedCandidate.origin === configured.origin) return true;
    } catch {
      return false;
    }
  }

  const host = String(req.headers.host || '').toLowerCase();
  if (!host) return false;
  return parsedCandidate.host.toLowerCase() === host;
}

module.exports = {
  ClientError,
  RateLimiter,
  getClientIp,
  applySecurityHeaders,
  isAllowedRequestOrigin
};
