'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { loadAppConfig } = require('./src/config');
const { OrderStore, normalizePhone } = require('./src/store');
const {
  isRazorpayConfigured,
  createRazorpayOrder,
  verifyRazorpaySignature,
  verifyRazorpayWebhookSignature
} = require('./src/razorpay');
const {
  ClientError,
  RateLimiter,
  getClientIp,
  applySecurityHeaders,
  isAllowedRequestOrigin
} = require('./src/security');
const {
  renderHomePage,
  renderProductPage,
  renderOrderReceiptPage,
  renderLibraryPage,
  renderPolicyPage,
  renderNotFoundPage
} = require('./src/templates');

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8'
};

const MAX_BODY_BYTES = 32 * 1024;
const MAX_WEBHOOK_BYTES = 64 * 1024;
const MAX_URL_LENGTH = 2048;

/**
 * Resolves effective checkout gateway mode. Fails closed when Razorpay keys are absent unless demo mode is explicitly allowed outside production.
 * @param {object} cfg
 * @param {boolean|undefined} overrideAllowDemo
 * @returns {'razorpay'|'demo'|'unconfigured'}
 */
function resolveGatewayMode(cfg, overrideAllowDemo) {
  if (isRazorpayConfigured(cfg)) return 'razorpay';
  const demoFlag = overrideAllowDemo !== undefined ? overrideAllowDemo : cfg.allowDemoMode;
  if (demoFlag && !cfg.isProduction) return 'demo';
  return 'unconfigured';
}

/**
 * Sends an HTML response with security headers.
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @param {number} statusCode
 * @param {string} html
 * @param {{ trustProxy?: boolean }} opts
 */
function sendHtml(req, res, statusCode, html, opts) {
  applySecurityHeaders(req, res, opts);
  res.writeHead(statusCode, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

/**
 * Sends a non-cacheable JSON response with security headers.
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @param {number} statusCode
 * @param {unknown} payload
 * @param {{ trustProxy?: boolean }} opts
 */
function sendJson(req, res, statusCode, payload, opts) {
  applySecurityHeaders(req, res, opts);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

/**
 * Reads bounded raw request body bytes.
 * @param {http.IncomingMessage} req
 * @param {number} maxBytes
 * @returns {Promise<Buffer>}
 */
function readRawBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    let bytes = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > maxBytes) {
        req.destroy();
        reject(new ClientError(413, 'Request payload too large.'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/**
 * Parses a bounded JSON request body, enforcing application/json Content-Type.
 * @param {http.IncomingMessage} req
 * @returns {Promise<Record<string, any>>}
 */
async function readJsonBody(req) {
  const ct = String(req.headers['content-type'] || '').toLowerCase();
  if (!ct.includes('application/json')) {
    throw new ClientError(415, 'Content-Type must be application/json.');
  }
  const buf = await readRawBody(req, MAX_BODY_BYTES);
  const raw = buf.toString('utf8').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new ClientError(400, 'JSON body must be an object.');
    }
    return parsed;
  } catch (err) {
    if (err instanceof ClientError) throw err;
    throw new ClientError(400, 'Malformed JSON payload.');
  }
}

/**
 * Validates email format cleanly.
 * @param {string} email
 * @returns {boolean}
 */
function isValidEmail(email) {
  return email.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

/**
 * Computes discounted INR amount on the server, preserving minimum ₹1 payable.
 * @param {object} product
 * @param {Array<object>} coupons
 * @param {string} rawCouponCode
 * @returns {{ finalInr: number, discountInr: number, couponApplied: string|null, couponError: string|null }}
 */
function applyCouponPricing(product, coupons, rawCouponCode) {
  const code = String(rawCouponCode || '').trim().toUpperCase();
  if (!code) {
    return {
      finalInr: product.priceInr,
      discountInr: 0,
      couponApplied: null,
      couponError: null
    };
  }
  const match = coupons.find(
    (c) => c.active === true && String(c.code || '').toUpperCase() === code
  );
  if (!match) {
    return {
      finalInr: product.priceInr,
      discountInr: 0,
      couponApplied: null,
      couponError: 'Invalid or expired coupon code.'
    };
  }
  const percent = Number(match.discountPercent || 0);
  const rawDiscount = Math.floor((product.priceInr * percent) / 100);
  const finalInr = Math.max(1, product.priceInr - rawDiscount);
  return {
    finalInr,
    discountInr: product.priceInr - finalInr,
    couponApplied: code,
    couponError: null
  };
}

/**
 * Serves static assets strictly inside public/, blocking directory traversal and dotfiles.
 * @param {http.IncomingMessage} req
 * @param {string} publicDir
 * @param {string} pathname
 * @param {http.ServerResponse} res
 * @param {{ trustProxy?: boolean }} opts
 * @returns {boolean}
 */
function tryServeStatic(req, publicDir, pathname, res, opts) {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.some((seg) => seg.startsWith('.'))) {
    return false;
  }
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.resolve(publicDir, `.${safePath}`);
  if (!fullPath.startsWith(publicDir + path.sep)) {
    return false;
  }
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    return false;
  }
  const ext = path.extname(fullPath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  applySecurityHeaders(req, res, opts);
  res.writeHead(200, {
    'Content-Type': mime,
    'Cache-Control': 'public, max-age=3600'
  });
  const stream = fs.createReadStream(fullPath);
  req.on('close', () => stream.destroy());
  stream.on('error', () => {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
  stream.pipe(res);
  return true;
}

/**
 * Builds expiring signed receipt & download URLs for a paid order.
 * @param {OrderStore} store
 * @param {string} orderId
 * @param {string} productSlug
 * @returns {{ receiptUrl: string, downloadUrl: string }}
 */
function buildSignedUrls(store, orderId, productSlug) {
  const { token, exp } = store.createSignedDownloadParams(orderId, productSlug);
  const qs = `token=${encodeURIComponent(token)}&exp=${encodeURIComponent(exp)}`;
  return {
    receiptUrl: `/order/${encodeURIComponent(orderId)}?${qs}`,
    downloadUrl: `/api/download/${encodeURIComponent(orderId)}/${encodeURIComponent(productSlug)}?${qs}`
  };
}

/**
 * Creates the hardened HTTP server instance configured for GATE INSTA.
 * @param {{ dataDir?: string, allowDemoMode?: boolean, apiRateLimitMax?: number, sensitiveRateLimitMax?: number }} [options]
 * @returns {{ server: http.Server, getConfig: () => object, store: OrderStore }}
 */
function createAppServer(options = {}) {
  const initialConfig = loadAppConfig();
  const publicDir = path.join(initialConfig.rootDir, 'public');
  const store = new OrderStore(
    options.dataDir || initialConfig.dataDir,
    initialConfig.signingSecret,
    initialConfig.downloadTokenTtlMs
  );
  const limiter = new RateLimiter();
  const apiRateLimitMax = options.apiRateLimitMax || 60;
  const sensitiveRateLimitMax = options.sensitiveRateLimitMax || 12;

  const server = http.createServer(async (req, res) => {
    const cfg = loadAppConfig();
    const secOpts = { trustProxy: cfg.trustProxy };

    try {
      if ((req.url || '').length > MAX_URL_LENGTH) {
        sendJson(req, res, 414, { error: 'Request URI too long.' }, secOpts);
        return;
      }

      const gatewayMode = resolveGatewayMode(cfg, options.allowDemoMode);
      const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = decodeURIComponent(urlObj.pathname);
      const method = (req.method || 'GET').toUpperCase();

      if (method !== 'GET' && method !== 'POST' && method !== 'HEAD') {
        sendJson(req, res, 405, { error: 'Method not allowed.' }, secOpts);
        return;
      }

      // Per-IP Rate Limiting for API and protected download routes
      if (pathname.startsWith('/api/')) {
        const ip = getClientIp(req, cfg.trustProxy);
        const isWebhook = pathname === '/api/webhooks/razorpay';
        const isSensitive =
          pathname === '/api/orders' ||
          pathname === '/api/verify' ||
          pathname === '/api/demo-complete' ||
          pathname === '/api/purchases/lookup' ||
          pathname === '/api/coupons/validate' ||
          pathname.startsWith('/api/download/');

        const limit = isWebhook ? 120 : isSensitive ? sensitiveRateLimitMax : apiRateLimitMax;
        const bucket = isWebhook ? `wh:${ip}` : isSensitive ? `sens:${ip}:${pathname}` : `api:${ip}`;
        const rate = limiter.check(bucket, limit, 60 * 1000);
        res.setHeader('X-RateLimit-Remaining', String(rate.remaining));
        if (!rate.allowed) {
          res.setHeader('Retry-After', String(rate.retryAfterSeconds));
          sendJson(
            req,
            res,
            429,
            { error: 'Too many requests. Please wait a moment and try again.' },
            secOpts
          );
          return;
        }
      }

      // CSRF / Origin protection on browser-facing POST endpoints
      if (method === 'POST' && pathname.startsWith('/api/') && pathname !== '/api/webhooks/razorpay') {
        if (!isAllowedRequestOrigin(req, cfg.allowedOrigin)) {
          sendJson(req, res, 403, { error: 'Cross-origin request rejected.' }, secOpts);
          return;
        }
      }

      if ((method === 'GET' || method === 'HEAD') && pathname !== '/' && tryServeStatic(req, publicDir, pathname, res, secOpts)) {
        return;
      }

      if (method === 'GET' && pathname === '/') {
        sendHtml(
          req,
          res,
          200,
          renderHomePage({
            site: cfg.site,
            products: cfg.products,
            gatewayMode
          }),
          secOpts
        );
        return;
      }

      if (method === 'GET' && pathname.startsWith('/p/')) {
        const slug = pathname.slice(3).replace(/\/+$/, '');
        const product = cfg.products.find((p) => p.slug === slug);
        if (!product) {
          sendHtml(
            req,
            res,
            404,
            renderNotFoundPage({ site: cfg.site, message: 'Requested PDF resource was not found.' }),
            secOpts
          );
          return;
        }
        const related = cfg.products.filter((p) => p.slug !== slug);
        sendHtml(
          req,
          res,
          200,
          renderProductPage({
            site: cfg.site,
            product,
            related,
            gatewayMode,
            razorpayKeyId: cfg.razorpayKeyId
          }),
          secOpts
        );
        return;
      }

      if (method === 'GET' && pathname === '/library') {
        sendHtml(req, res, 200, renderLibraryPage({ site: cfg.site }), secOpts);
        return;
      }

      if (method === 'GET' && pathname.startsWith('/order/')) {
        const orderId = pathname.slice('/order/'.length).replace(/\/+$/, '');
        const token = urlObj.searchParams.get('token') || '';
        const exp = urlObj.searchParams.get('exp') || '';
        const order = store.findById(orderId);
        if (!order || order.status !== 'paid') {
          sendHtml(
            req,
            res,
            404,
            renderNotFoundPage({ site: cfg.site, message: 'Paid order receipt not found.' }),
            secOpts
          );
          return;
        }
        const product = cfg.products.find((p) => p.id === order.productId);
        if (!product || !store.verifyDownloadToken(order.id, product.slug, token, exp)) {
          sendHtml(
            req,
            res,
            403,
            renderNotFoundPage({
              site: cfg.site,
              message: 'Access token invalid or expired. Please generate a fresh link from My Purchases.'
            }),
            secOpts
          );
          return;
        }
        const { downloadUrl } = buildSignedUrls(store, order.id, product.slug);
        sendHtml(
          req,
          res,
          200,
          renderOrderReceiptPage({ site: cfg.site, order, product, downloadUrl }),
          secOpts
        );
        return;
      }

      const policyRoutes = {
        '/terms': 'terms',
        '/privacy': 'privacy',
        '/refund-policy': 'refund',
        '/contact': 'contact'
      };
      if (method === 'GET' && policyRoutes[pathname]) {
        sendHtml(
          req,
          res,
          200,
          renderPolicyPage({ site: cfg.site, pageKey: policyRoutes[pathname] }),
          secOpts
        );
        return;
      }

      if (method === 'GET' && pathname === '/api/health') {
        sendJson(
          req,
          res,
          200,
          {
            ok: true,
            mode: gatewayMode,
            productsCount: cfg.products.length,
            maxPriceInr: cfg.maxPriceInr
          },
          secOpts
        );
        return;
      }

      if (method === 'GET' && pathname === '/api/products') {
        sendJson(
          req,
          res,
          200,
          {
            currency: 'INR',
            products: cfg.products.map((p) => ({
              id: p.id,
              slug: p.slug,
              title: p.title,
              shortTitle: p.shortTitle,
              category: p.category,
              priceInr: p.priceInr,
              pages: p.pages,
              sizeLabel: p.sizeLabel,
              yearRange: p.yearRange,
              questionCount: p.questionCount
            }))
          },
          secOpts
        );
        return;
      }

      if (method === 'POST' && pathname === '/api/coupons/validate') {
        const body = await readJsonBody(req);
        const product = cfg.products.find((p) => p.slug === body.productSlug);
        if (!product) {
          sendJson(req, res, 404, { error: 'Product not found.' }, secOpts);
          return;
        }
        const pricing = applyCouponPricing(product, cfg.coupons, body.couponCode);
        if (pricing.couponError) {
          sendJson(req, res, 400, { error: pricing.couponError }, secOpts);
          return;
        }
        sendJson(
          req,
          res,
          200,
          {
            valid: true,
            code: pricing.couponApplied,
            originalInr: product.priceInr,
            discountInr: pricing.discountInr,
            finalInr: pricing.finalInr
          },
          secOpts
        );
        return;
      }

      if (method === 'POST' && pathname === '/api/orders') {
        if (gatewayMode === 'unconfigured') {
          sendJson(
            req,
            res,
            503,
            { error: 'Payment gateway is not configured on this server yet.' },
            secOpts
          );
          return;
        }

        const body = await readJsonBody(req);
        const product = cfg.products.find((p) => p.slug === body.productSlug);
        if (!product) {
          sendJson(req, res, 404, { error: 'Selected PDF product does not exist.' }, secOpts);
          return;
        }
        if (!product.fileExists) {
          sendJson(
            req,
            res,
            503,
            { error: 'This PDF file is not currently available on the server.' },
            secOpts
          );
          return;
        }

        const buyerEmail = String(body.email || '').trim().toLowerCase();
        const buyerPhone = normalizePhone(body.phone);
        const buyerName = String(body.name || '').trim().slice(0, 80);

        if (!isValidEmail(buyerEmail)) {
          sendJson(req, res, 400, { error: 'Please enter a valid email address.' }, secOpts);
          return;
        }
        if (!/^\d{10}$/.test(buyerPhone)) {
          sendJson(req, res, 400, { error: 'Please enter a valid 10-digit Indian mobile number.' }, secOpts);
          return;
        }

        const pricing = applyCouponPricing(product, cfg.coupons, body.couponCode);
        if (pricing.couponError) {
          sendJson(req, res, 400, { error: pricing.couponError }, secOpts);
          return;
        }

        const localOrderId = `ord_${crypto.randomBytes(12).toString('hex')}`;
        const amountPaise = pricing.finalInr * 100;

        if (gatewayMode === 'razorpay') {
          const rzpOrder = await createRazorpayOrder(cfg, {
            amountPaise,
            currency: 'INR',
            receipt: localOrderId,
            notes: {
              productId: product.id,
              productSlug: product.slug,
              buyerEmail,
              buyerPhone
            }
          });

          const saved = store.createOrder({
            id: localOrderId,
            razorpayOrderId: rzpOrder.id,
            productId: product.id,
            productSlug: product.slug,
            productTitle: product.title,
            amountInr: pricing.finalInr,
            amountPaise,
            currency: 'INR',
            couponCode: pricing.couponApplied,
            buyerEmail,
            buyerPhone,
            buyerName,
            status: 'created',
            mode: 'razorpay',
            createdAt: new Date().toISOString()
          });

          sendJson(
            req,
            res,
            201,
            {
              mode: 'razorpay',
              keyId: cfg.razorpayKeyId,
              orderId: saved.id,
              razorpayOrderId: rzpOrder.id,
              amountPaise: saved.amountPaise,
              amountInr: saved.amountInr,
              currency: 'INR',
              productTitle: product.shortTitle,
              buyer: {
                email: buyerEmail,
                phone: buyerPhone,
                name: buyerName
              }
            },
            secOpts
          );
          return;
        }

        const demoOrder = store.createOrder({
          id: localOrderId,
          razorpayOrderId: null,
          productId: product.id,
          productSlug: product.slug,
          productTitle: product.title,
          amountInr: pricing.finalInr,
          amountPaise,
          currency: 'INR',
          couponCode: pricing.couponApplied,
          buyerEmail,
          buyerPhone,
          buyerName,
          status: 'created',
          mode: 'demo',
          createdAt: new Date().toISOString()
        });

        sendJson(
          req,
          res,
          201,
          {
            mode: 'demo',
            orderId: demoOrder.id,
            amountPaise: demoOrder.amountPaise,
            amountInr: demoOrder.amountInr,
            currency: 'INR',
            productTitle: product.shortTitle,
            buyer: {
              email: buyerEmail,
              phone: buyerPhone,
              name: buyerName
            }
          },
          secOpts
        );
        return;
      }

      if (method === 'POST' && pathname === '/api/verify') {
        if (gatewayMode !== 'razorpay') {
          sendJson(
            req,
            res,
            400,
            { error: 'Razorpay credentials are not active on this server.' },
            secOpts
          );
          return;
        }

        const body = await readJsonBody(req);
        const rzpOrderId = String(body.razorpay_order_id || '').trim();
        const rzpPaymentId = String(body.razorpay_payment_id || '').trim();
        const rzpSignature = String(body.razorpay_signature || '').trim();

        const order = store.findById(rzpOrderId);
        if (!order || order.mode !== 'razorpay') {
          sendJson(req, res, 404, { error: 'Matching Razorpay order record not found.' }, secOpts);
          return;
        }

        const valid = verifyRazorpaySignature(
          cfg.razorpayKeySecret,
          rzpOrderId,
          rzpPaymentId,
          rzpSignature
        );
        if (!valid) {
          sendJson(req, res, 400, { error: 'Razorpay payment signature verification failed.' }, secOpts);
          return;
        }

        if (order.status === 'paid') {
          if (order.paymentId && order.paymentId !== rzpPaymentId) {
            sendJson(req, res, 409, { error: 'Order already paid with a different payment reference.' }, secOpts);
            return;
          }
          const { receiptUrl } = buildSignedUrls(store, order.id, order.productSlug);
          sendJson(req, res, 200, { verified: true, orderId: order.id, redirectUrl: receiptUrl }, secOpts);
          return;
        }

        const paid = store.markPaid(order.id, {
          paymentId: rzpPaymentId,
          signature: rzpSignature,
          mode: 'razorpay'
        });
        const { receiptUrl } = buildSignedUrls(store, paid.id, paid.productSlug);
        sendJson(
          req,
          res,
          200,
          { verified: true, orderId: paid.id, redirectUrl: receiptUrl },
          secOpts
        );
        return;
      }

      if (method === 'POST' && pathname === '/api/webhooks/razorpay') {
        if (!cfg.razorpayWebhookSecret) {
          sendJson(req, res, 503, { error: 'Razorpay webhook secret not configured.' }, secOpts);
          return;
        }
        const sig = String(req.headers['x-razorpay-signature'] || '');
        const rawBody = await readRawBody(req, MAX_WEBHOOK_BYTES);
        if (!verifyRazorpayWebhookSignature(cfg.razorpayWebhookSecret, rawBody, sig)) {
          sendJson(req, res, 400, { error: 'Invalid webhook signature.' }, secOpts);
          return;
        }

        let event;
        try {
          event = JSON.parse(rawBody.toString('utf8'));
        } catch {
          sendJson(req, res, 400, { error: 'Invalid JSON webhook payload.' }, secOpts);
          return;
        }

        if (event && (event.event === 'payment.captured' || event.event === 'order.paid')) {
          const paymentEntity =
            event.payload && event.payload.payment && event.payload.payment.entity;
          if (paymentEntity && paymentEntity.order_id) {
            const order = store.findById(paymentEntity.order_id);
            if (
              order &&
              order.mode === 'razorpay' &&
              order.status !== 'paid' &&
              paymentEntity.currency === 'INR' &&
              Number(paymentEntity.amount) === order.amountPaise &&
              (paymentEntity.status === 'captured' || paymentEntity.captured === true)
            ) {
              store.markPaid(order.id, {
                paymentId: paymentEntity.id,
                signature: sig,
                mode: 'razorpay'
              });
            }
          }
        }

        sendJson(req, res, 200, { received: true }, secOpts);
        return;
      }

      if (method === 'POST' && pathname === '/api/demo-complete') {
        if (gatewayMode !== 'demo') {
          sendJson(
            req,
            res,
            403,
            { error: 'Demo completion is disabled.' },
            secOpts
          );
          return;
        }
        const body = await readJsonBody(req);
        const order = store.findById(body.orderId);
        if (!order || order.mode !== 'demo') {
          sendJson(req, res, 404, { error: 'Test order not found.' }, secOpts);
          return;
        }
        const methodLabel = String(body.method || 'UPI')
          .replace(/[^a-zA-Z]/g, '')
          .slice(0, 12) || 'UPI';
        const paid = store.markPaid(order.id, {
          paymentId: `pay_demo_${methodLabel.toLowerCase()}_${crypto.randomBytes(6).toString('hex')}`,
          mode: 'demo'
        });
        const { receiptUrl } = buildSignedUrls(store, paid.id, paid.productSlug);
        sendJson(
          req,
          res,
          200,
          { verified: true, orderId: paid.id, redirectUrl: receiptUrl },
          secOpts
        );
        return;
      }

      if (method === 'POST' && pathname === '/api/purchases/lookup') {
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const phone = normalizePhone(body.phone);
        const orderId = String(body.orderId || '').trim();

        if (!isValidEmail(email) || (!/^\d{10}$/.test(phone) && !orderId)) {
          sendJson(
            req,
            res,
            400,
            { error: 'Provide your registered email along with either your 10-digit mobile number or Order ID.' },
            secOpts
          );
          return;
        }

        const matches = store.findPaidPurchases({ email, phone, orderId });
        const purchases = matches
          .map((ord) => {
            const product = cfg.products.find((p) => p.id === ord.productId);
            if (!product) return null;
            const { receiptUrl, downloadUrl } = buildSignedUrls(store, ord.id, product.slug);
            return {
              orderId: ord.id,
              paymentId: ord.paymentId,
              productTitle: product.title,
              fileName: product.fileName,
              pages: product.pages,
              sizeLabel: product.sizeLabel,
              amountInr: ord.amountInr,
              paidAt: ord.paidAt,
              receiptUrl,
              downloadUrl
            };
          })
          .filter(Boolean);

        sendJson(req, res, 200, { purchases }, secOpts);
        return;
      }

      if (method === 'GET' && pathname.startsWith('/api/download/')) {
        const parts = pathname.slice('/api/download/'.length).split('/').filter(Boolean);
        if (parts.length !== 2) {
          sendJson(req, res, 400, { error: 'Invalid download path.' }, secOpts);
          return;
        }
        const [orderId, slug] = parts;
        const token = urlObj.searchParams.get('token') || '';
        const exp = urlObj.searchParams.get('exp') || '';
        const order = store.findById(orderId);
        const product = cfg.products.find((p) => p.slug === slug);

        if (!order || !product || order.productId !== product.id || order.status !== 'paid') {
          sendJson(
            req,
            res,
            403,
            { error: 'Paid purchase verification required to download this PDF.' },
            secOpts
          );
          return;
        }
        if (!store.verifyDownloadToken(order.id, product.slug, token, exp)) {
          sendJson(req, res, 403, { error: 'Invalid or expired download token.' }, secOpts);
          return;
        }
        if (!product.fileExists) {
          sendJson(req, res, 503, { error: 'PDF resource file is currently unavailable.' }, secOpts);
          return;
        }

        applySecurityHeaders(req, res, secOpts);
        res.writeHead(200, {
          'Content-Type': 'application/pdf',
          'Content-Length': product.fileBytes,
          'Content-Disposition': `attachment; filename="${product.fileName.replace(/["\r\n]/g, '')}"`,
          'Cache-Control': 'no-store'
        });
        const stream = fs.createReadStream(product.filePath);
        req.on('close', () => stream.destroy());
        stream.on('error', () => {
          if (!res.headersSent) res.writeHead(500);
          res.end();
        });
        stream.pipe(res);
        return;
      }

      sendHtml(req, res, 404, renderNotFoundPage({ site: cfg.site }), secOpts);
    } catch (err) {
      if (!res.headersSent) {
        if (err instanceof ClientError) {
          sendJson(req, res, err.statusCode, { error: err.message }, secOpts);
        } else {
          console.error('Unhandled server error:', err);
          sendJson(req, res, 500, { error: 'Internal server error.' }, secOpts);
        }
      }
    }
  });

  return {
    server,
    getConfig: loadAppConfig,
    store
  };
}

if (require.main === module) {
  const { server, getConfig } = createAppServer();
  const cfg = getConfig();
  const mode = resolveGatewayMode(cfg);
  server.listen(cfg.port, () => {
    console.log(`${cfg.site.brandName} running at http://localhost:${cfg.port}`);
    console.log(`Payment mode: ${mode}`);
    console.log(`Loaded ${cfg.products.length} PDF definitions (${cfg.products.filter((p) => p.fileExists).length} files present)`);
  });
}

module.exports = { createAppServer, resolveGatewayMode };
