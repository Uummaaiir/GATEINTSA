/**
 * Security utilities for Cloudflare Pages Functions.
 * CSRF origin checking and HTTP security headers.
 */

/**
 * Returns security headers object for Cloudflare Workers Response.
 * @returns {Record<string, string>}
 */
export function getSecurityHeaders() {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self' https://checkout.razorpay.com https://*.razorpay.com",
      "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://*.razorpay.com",
      "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com https://*.razorpay.com",
      "img-src 'self' https://cdn.razorpay.com https://*.razorpay.com data:",
      "style-src 'self' 'unsafe-inline' https://*.razorpay.com",
      "font-src 'self' https://*.razorpay.com data:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'"
    ].join('; ')
  };
}

/**
 * Creates an HTML Response with security headers.
 * @param {string} html
 * @param {number} status
 * @returns {Response}
 */
export function htmlResponse(html, status = 200) {
  return new Response(html, {
    status,
    headers: {
      ...getSecurityHeaders(),
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store'
    }
  });
}

/**
 * Creates a JSON Response with security headers and no-cache.
 * @param {unknown} payload
 * @param {number} status
 * @returns {Response}
 */
export function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...getSecurityHeaders(),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

/**
 * Verifies same-origin / allowed-origin for browser POST requests (CSRF mitigation).
 * @param {Request} request
 * @param {string} [allowedOrigin]
 * @returns {boolean}
 */
export function isAllowedRequestOrigin(request, allowedOrigin) {
  const originHeader = request.headers.get('origin');
  const refererHeader = request.headers.get('referer');
  const candidate = originHeader || refererHeader;

  if (!candidate) {
    // Non-browser API clients (webhooks) omit Origin and Referer
    return true;
  }

  let parsedCandidate;
  try {
    parsedCandidate = new URL(candidate);
  } catch {
    return false;
  }

  const cleanAllowed = String(allowedOrigin || '').trim();
  if (cleanAllowed) {
    for (const entry of cleanAllowed.split(',')) {
      const raw = entry.trim();
      if (!raw) continue;
      const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      try {
        const configured = new URL(normalized);
        if (parsedCandidate.origin === configured.origin) return true;
      } catch {
        // Ignore malformed entry and continue checking request host
      }
    }
  }

  const reqHost = request.headers.get('host') || new URL(request.url).host;
  if (!reqHost) return false;
  return parsedCandidate.host.toLowerCase() === reqHost.toLowerCase();
}

/**
 * Reads and parses a bounded JSON request body, enforcing application/json Content-Type.
 * @param {Request} request
 * @param {number} [maxBytes=32768]
 * @returns {Promise<Record<string, any>>}
 */
export async function readJsonBody(request, maxBytes = 32768) {
  const ct = (request.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('application/json')) {
    throw { status: 415, message: 'Content-Type must be application/json.' };
  }

  const body = await request.text();
  if (body.length > maxBytes) {
    throw { status: 413, message: 'Request payload too large.' };
  }

  if (!body.trim()) return {};
  try {
    const parsed = JSON.parse(body);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw { status: 400, message: 'JSON body must be an object.' };
    }
    return parsed;
  } catch (err) {
    if (err.status) throw err;
    throw { status: 400, message: 'Malformed JSON payload.' };
  }
}
