/**
 * Cloudflare Pages catch-all function for Gate Saviour.
 * Handles dynamic routes and falls back cleanly for static assets in public/
 * even if Cloudflare Pages Build Output Directory is set to repo root instead of `public`.
 *
 * Environment bindings required:
 *   ORDERS_KV               - KV namespace for order storage
 *   RAZORPAY_KEY_ID         - Razorpay Key ID (optional for demo mode)
 *   RAZORPAY_KEY_SECRET     - Razorpay Key Secret (optional for demo mode)
 *   RAZORPAY_WEBHOOK_SECRET - Razorpay webhook secret
 *   SIGNING_SECRET          - HMAC signing secret for download tokens
 *   ALLOWED_ORIGIN          - Allowed origin for CSRF (e.g. https://gateintsa.pages.dev)
 *   ALLOW_DEMO_MODE         - Set to 'true' for local testing
 *   ENVIRONMENT             - Set to 'production' in prod
 *   B2_KEY_ID               - Backblaze B2 key ID
 *   B2_APP_KEY              - Backblaze B2 application key
 *   B2_BUCKET_NAME          - Backblaze B2 bucket name
 *   B2_REGION               - Backblaze B2 region (e.g. us-west-004)
 *   B2_ENDPOINT             - Backblaze B2 S3 endpoint
 */

import {
  site, products, getFeaturedCoupon, calculateCouponDiscount, resolveCouponByCode,
  resolveGatewayMode, resolveRazorpayCredentials, findProductBySlug, findProductById,
  resolveDownloadableProducts, isOrderEntitledToProduct
} from './_shared/config.js';
import { getSecurityHeaders, htmlResponse, jsonResponse, isAllowedRequestOrigin, readJsonBody } from './_shared/security.js';
import { renderHomePage, renderProductPage, renderOrderReceiptPage, renderLibraryPage, renderPolicyPage, renderNotFoundPage } from './_shared/templates.js';
import { createRazorpayOrder, verifyRazorpaySignature, verifyRazorpayWebhookSignature } from './_shared/razorpay.js';
import { createOrder, findById, markPaid, setOrderDriveAccess, findPaidPurchases, findPaidPurchasesByAccountEmail, clearAccountPurchasesForEmail, createSignedDownloadParams, verifyDownloadToken, normalizePhone } from './_shared/kv-store.js';
import { resolveDriveConfig, grantDriveFolderReaderAccess } from './_shared/gdrive.js';
import {
  SESSION_COOKIE_NAME, OAUTH_STATE_COOKIE_NAME,
  resolveGoogleOAuthConfig, sanitizeRedirectPath, parseCookies, serializeCookie,
  readSessionUser, createOAuthStateToken, verifySignedToken, createSessionToken, exchangeGoogleCodeForUser
} from './_shared/auth.js';
import { randomHex } from './_shared/crypto-utils.js';
import { createPresignedDownloadUrl, getB2Config } from './_shared/b2-presign.js';

const PREVIEW_BOOKS = ['general-aptitude', 'engineering-maths', 'core-cs'];

const STATIC_MIME_MAP = new Map([
  ['/styles.css', 'text/css; charset=utf-8'],
  ['/app.js', 'application/javascript; charset=utf-8'],
  ['/theme-init.js', 'application/javascript; charset=utf-8'],
  ['/covers/core-cs.jpg', 'image/jpeg'],
  ['/covers/engineering-maths.jpg', 'image/jpeg'],
  ['/covers/general-aptitude.jpg', 'image/jpeg'],
  ['/covers/priority-tables.jpg', 'image/jpeg'],
  ['/covers/complete-masterbook.jpg', 'image/jpeg'],
  ['/covers/core-cs.svg', 'image/svg+xml'],
  ['/covers/engineering-maths.svg', 'image/svg+xml'],
  ['/covers/general-aptitude.svg', 'image/svg+xml'],
  ['/covers/priority-tables.svg', 'image/svg+xml'],
  ['/covers/aptitude-notes.svg', 'image/svg+xml'],
  ...PREVIEW_BOOKS.flatMap(book =>
    [1, 2, 3, 4].map(n => [`/previews/${book}/page-${n}.jpg`, 'image/jpeg'])
  )
]);

function isValidEmail(email) {
  return email.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

async function applyCouponPricing(product, rawCouponCode) {
  const code = String(rawCouponCode || '').trim().toUpperCase();
  if (!code) return { finalInr: product.priceInr, discountInr: 0, couponApplied: null, couponError: null };

  const match = await resolveCouponByCode(code);
  if (!match) return { finalInr: product.priceInr, discountInr: 0, couponApplied: null, couponError: 'Invalid or expired coupon code.' };

  const { finalInr, discountInr } = calculateCouponDiscount(product.priceInr, match);
  return { finalInr, discountInr, couponApplied: code, couponError: null };
}

async function maybeGrantBonusDriveAccess(env, kv, order) {
  if (!order || order.status !== 'paid') return order;
  const product = findProductById(order.productId);
  if (!product || !product.bonusDriveAccess) return order;
  if (order.driveAccess && order.driveAccess.granted === true) return order;

  const driveResult = await grantDriveFolderReaderAccess({
    env,
    email: order.buyerEmail,
    folderId: product.bonusDriveFolderId,
    orderId: order.id,
    productTitle: product.shortTitle
  });
  const updated = await setOrderDriveAccess(kv, order.id, driveResult);
  return updated || { ...order, driveAccess: driveResult };
}

function resolveSigningSecret(env) {
  const secret = String(env.SIGNING_SECRET || '').trim();
  if (secret) return secret;
  if (String(env.ENVIRONMENT || '').trim() === 'production') return '';
  return 'dev-signing-secret-local-only';
}

async function buildSignedUrls(signingSecret, orderId, productSlug) {
  const { token, exp } = await createSignedDownloadParams(signingSecret, orderId, productSlug);
  const qs = `token=${encodeURIComponent(token)}&exp=${encodeURIComponent(exp)}`;
  return {
    receiptUrl: `/order/${encodeURIComponent(orderId)}?${qs}`,
    downloadUrl: `/api/download/${encodeURIComponent(orderId)}/${encodeURIComponent(productSlug)}?${qs}`
  };
}

async function buildDownloadEntries(signingSecret, orderId, product) {
  const downloadable = resolveDownloadableProducts(product);
  const items = [];
  for (const item of downloadable) {
    const { downloadUrl } = await buildSignedUrls(signingSecret, orderId, item.slug);
    items.push({
      id: item.id,
      slug: item.slug,
      shortTitle: item.shortTitle,
      fileName: item.fileName,
      pages: item.pages,
      sizeLabel: item.sizeLabel,
      downloadUrl
    });
  }
  return items;
}

async function enrichPaidOrders(signingSecret, orders) {
  const purchases = [];
  for (const ord of (orders || [])) {
    const product = findProductById(ord.productId);
    if (!product) continue;
    const { receiptUrl } = await buildSignedUrls(signingSecret, ord.id, product.slug);
    const downloadItems = await buildDownloadEntries(signingSecret, ord.id, product);
    purchases.push({
      orderId: ord.id,
      paymentId: ord.paymentId,
      productTitle: product.title,
      fileName: product.fileName,
      pages: product.pages,
      sizeLabel: product.sizeLabel,
      amountInr: ord.amountInr,
      paidAt: ord.paidAt,
      receiptUrl,
      downloadUrl: downloadItems[0]?.downloadUrl || '',
      downloads: downloadItems,
      isDriveOnly: Boolean(product.driveOnly),
      bonusDriveUrl: product.bonusDriveAccess ? product.bonusDriveUrl : '',
      driveAccess: product.bonusDriveAccess ? (ord.driveAccess || null) : null
    });
  }
  return purchases;
}

/**
 * Serves allowlisted static assets from Cloudflare Pages ASSETS binding, checking both
 * root paths (when Build Output Directory = `public`) and `/public/...` paths
 * (when Build Output Directory = repo root).
 */
async function tryServeStaticAsset(request, env, pathname, method) {
  if (!env.ASSETS || !STATIC_MIME_MAP.has(pathname)) return null;

  const candidates = [pathname, `/public${pathname}`];
  for (const candidatePath of candidates) {
    const targetUrl = new URL(candidatePath, request.url);
    const assetRes = await env.ASSETS.fetch(new Request(targetUrl.toString(), { method }));
    const rawCt = (assetRes?.headers?.get('Content-Type') || '').toLowerCase();
    if (assetRes && assetRes.status >= 200 && assetRes.status < 300 && !rawCt.includes('text/html')) {
      const headers = new Headers(assetRes.headers);
      const secHeaders = getSecurityHeaders();
      for (const [k, v] of Object.entries(secHeaders)) {
        headers.set(k, v);
      }
      if (!headers.get('Content-Type')) {
        headers.set('Content-Type', STATIC_MIME_MAP.get(pathname));
      }
      headers.set('Cache-Control', 'public, max-age=3600');
      return new Response(assetRes.body, { status: assetRes.status, headers });
    }
  }
  return null;
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const pathname = decodeURIComponent(url.pathname);
  const method = request.method.toUpperCase();

  if (request.url.length > 2048) {
    return jsonResponse({ error: 'Request URI too long.' }, 414);
  }

  if (method !== 'GET' && method !== 'POST' && method !== 'HEAD') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  // Serve static CSS/JS/SVG assets cleanly even if Pages Build Output Directory is `/`
  if (method === 'GET' || method === 'HEAD') {
    const staticRes = await tryServeStaticAsset(request, env, pathname, method);
    if (staticRes) return staticRes;
  }

  const gatewayMode = resolveGatewayMode(env);
  const signingSecret = resolveSigningSecret(env);
  const { keyId: razorpayKeyId, keySecret: razorpayKeySecret } = resolveRazorpayCredentials(env);
  const razorpayWebhookSecret = String(env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const kv = env.ORDERS_KV;
  const oauthConfig = resolveGoogleOAuthConfig(env);
  const currentUser = await readSessionUser(request, signingSecret);
  const currentPath = `${pathname}${url.search || ''}`;
  const isSecureReq = url.protocol === 'https:';
  const authCtx = {
    currentUser,
    googleAuthEnabled: oauthConfig.configured,
    currentPath
  };

  try {
    if (method === 'POST' && pathname.startsWith('/api/') && pathname !== '/api/webhooks/razorpay') {
      if (!isAllowedRequestOrigin(request, env.ALLOWED_ORIGIN)) {
        return jsonResponse({ error: 'Cross-origin request rejected.' }, 403);
      }
    }

    // ─── Optional Google Sign-In Routes ───
    if (method === 'GET' && pathname === '/api/auth/google/start') {
      const nextPath = sanitizeRedirectPath(url.searchParams.get('next'), '/library');
      if (!oauthConfig.configured || !signingSecret) {
        return new Response(null, {
          status: 302,
          headers: { 'Location': nextPath, 'Cache-Control': 'no-store' }
        });
      }
      const nonce = randomHex(16);
      const stateToken = await createOAuthStateToken(signingSecret, nonce, nextPath);
      const redirectUri = `${url.origin}/api/auth/google/callback`;
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('client_id', oauthConfig.clientId);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', 'openid email profile');
      authUrl.searchParams.set('state', nonce);
      authUrl.searchParams.set('prompt', 'select_account');

      const headers = new Headers({
        'Location': authUrl.toString(),
        'Cache-Control': 'no-store'
      });
      headers.append('Set-Cookie', serializeCookie(OAUTH_STATE_COOKIE_NAME, stateToken, {
        maxAge: 600,
        secure: isSecureReq
      }));
      return new Response(null, { status: 302, headers });
    }

    if (method === 'GET' && pathname === '/api/auth/google/callback') {
      const cookies = parseCookies(request);
      const statePayload = await verifySignedToken(signingSecret, cookies.get(OAUTH_STATE_COOKIE_NAME) || '');
      const clearStateCookie = serializeCookie(OAUTH_STATE_COOKIE_NAME, '', { maxAge: 0, secure: isSecureReq });
      const nextPath = sanitizeRedirectPath(statePayload?.next, '/library');

      if (url.searchParams.get('error')) {
        const headers = new Headers({ 'Location': nextPath, 'Cache-Control': 'no-store' });
        headers.append('Set-Cookie', clearStateCookie);
        return new Response(null, { status: 302, headers });
      }

      const queryState = String(url.searchParams.get('state') || '');
      const code = String(url.searchParams.get('code') || '');
      if (!oauthConfig.configured || !signingSecret || !statePayload ||
          statePayload.type !== 'oauth_state' || !queryState ||
          queryState !== statePayload.nonce || !code) {
        const headers = new Headers({
          ...getSecurityHeaders(),
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store'
        });
        headers.append('Set-Cookie', clearStateCookie);
        return new Response(
          renderNotFoundPage({ site, message: 'Google sign-in verification expired or was invalid. Please try again cleanly.', ...authCtx }),
          { status: 400, headers }
        );
      }

      const redirectUri = `${url.origin}/api/auth/google/callback`;
      const googleUser = await exchangeGoogleCodeForUser({
        clientId: oauthConfig.clientId,
        clientSecret: oauthConfig.clientSecret,
        code,
        redirectUri
      });
      const sessionToken = await createSessionToken(signingSecret, googleUser);
      const headers = new Headers({
        'Location': nextPath,
        'Cache-Control': 'no-store'
      });
      headers.append('Set-Cookie', clearStateCookie);
      headers.append('Set-Cookie', serializeCookie(SESSION_COOKIE_NAME, sessionToken, {
        maxAge: 14 * 24 * 60 * 60,
        secure: isSecureReq
      }));
      return new Response(null, { status: 302, headers });
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      const headers = new Headers({
        ...getSecurityHeaders(),
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      headers.append('Set-Cookie', serializeCookie(SESSION_COOKIE_NAME, '', { maxAge: 0, secure: isSecureReq }));
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
    }

    // ─── Page Routes ───
    const featuredCoupon = getFeaturedCoupon();

    if (method === 'GET' && pathname === '/') {
      return htmlResponse(renderHomePage({ site, products, gatewayMode, featuredCoupon, ...authCtx }));
    }

    if (method === 'GET' && pathname.startsWith('/p/')) {
      const slug = pathname.slice(3).replace(/\/+$/, '');
      const product = findProductBySlug(slug);
      if (!product) {
        return htmlResponse(renderNotFoundPage({ site, message: 'Requested PDF resource was not found.', ...authCtx }), 404);
      }
      const related = products.filter(p => p.slug !== slug);
      return htmlResponse(renderProductPage({
        site, product, related, gatewayMode, razorpayKeyId, featuredCoupon, ...authCtx
      }));
    }

    if (method === 'GET' && pathname === '/library') {
      let accountPurchases = [];
      if (currentUser && kv && signingSecret) {
        const orders = await findPaidPurchasesByAccountEmail(kv, currentUser.email);
        accountPurchases = await enrichPaidOrders(signingSecret, orders);
      }
      return htmlResponse(renderLibraryPage({ site, accountPurchases, ...authCtx }));
    }

    if (method === 'GET' && pathname.startsWith('/order/')) {
      if (!kv || !signingSecret) {
        return htmlResponse(renderNotFoundPage({
          site, message: 'Order lookup is temporarily unavailable while server bindings are being configured.', ...authCtx
        }), 503);
      }
      const orderId = pathname.slice('/order/'.length).replace(/\/+$/, '');
      const token = url.searchParams.get('token') || '';
      const exp = url.searchParams.get('exp') || '';
      const order = await findById(kv, orderId);
      if (!order || order.status !== 'paid') {
        return htmlResponse(renderNotFoundPage({ site, message: 'Paid order receipt not found.', ...authCtx }), 404);
      }
      const product = findProductById(order.productId);
      if (!product || !(await verifyDownloadToken(signingSecret, order.id, product.slug, token, exp))) {
        return htmlResponse(renderNotFoundPage({
          site, message: 'Access token invalid or expired. Please generate a fresh link from My Purchases.', ...authCtx
        }), 403);
      }
      const downloadItems = await buildDownloadEntries(signingSecret, order.id, product);
      return htmlResponse(renderOrderReceiptPage({
        site, order, product,
        downloadUrl: downloadItems[0]?.downloadUrl || '',
        downloadItems,
        ...authCtx
      }));
    }

    const policyRoutes = { '/terms': 'terms', '/privacy': 'privacy', '/refund-policy': 'refund', '/contact': 'contact' };
    if (method === 'GET' && policyRoutes[pathname]) {
      return htmlResponse(renderPolicyPage({ site, pageKey: policyRoutes[pathname], ...authCtx }));
    }

    // ─── API Routes ───
    if (method === 'GET' && pathname === '/api/health') {
      const b2Configured = Boolean(getB2Config(env));
      const kvBound = Boolean(kv);
      const signingConfigured = Boolean(signingSecret);
      const credentialNames = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'LIVE_API_KEY', 'LIVE_KEY_SECRET', 'RAZORPAY_API_KEY', 'RAZORPAY_API_SECRET'];
      const envPresent = {};
      for (const name of credentialNames) {
        envPresent[name] = Boolean(String(env[name] || '').trim());
      }
      return jsonResponse({
        ok: true,
        codeVersion: '2026-11-30T2045',
        mode: gatewayMode,
        resolvedKeyId: razorpayKeyId ? razorpayKeyId.slice(0, 8) + '...' : '',
        ready: gatewayMode === 'razorpay' && kvBound && b2Configured && signingConfigured,
        checks: {
          razorpayConfigured: gatewayMode === 'razorpay',
          kvBound,
          b2Configured,
          signingSecretConfigured: Boolean(String(env.SIGNING_SECRET || '').trim()),
          driveConfigured: resolveDriveConfig(env).configured
        },
        envPresent,
        productsCount: products.length,
        maxPriceInr: site.maxPriceInr
      });
    }

    if (method === 'GET' && pathname === '/api/products') {
      return jsonResponse({
        currency: 'INR',
        products: products.map(p => ({
          id: p.id, slug: p.slug, title: p.title, shortTitle: p.shortTitle,
          category: p.category, priceInr: p.priceInr, pages: p.pages,
          sizeLabel: p.sizeLabel, yearRange: p.yearRange, questionCount: p.questionCount
        }))
      });
    }

    if (method === 'POST' && pathname === '/api/coupons/validate') {
      const body = await readJsonBody(request);
      const product = findProductBySlug(body.productSlug);
      if (!product) return jsonResponse({ error: 'Product not found.' }, 404);
      const pricing = await applyCouponPricing(product, body.couponCode);
      if (pricing.couponError) return jsonResponse({ error: pricing.couponError }, 400);
      return jsonResponse({
        valid: true, code: pricing.couponApplied,
        originalInr: product.priceInr, discountInr: pricing.discountInr, finalInr: pricing.finalInr
      });
    }

    if (method === 'POST' && pathname === '/api/orders') {
      if (gatewayMode === 'unconfigured') {
        return jsonResponse({ error: 'Payment gateway is not configured on this server yet.' }, 503);
      }
      if (!kv) {
        return jsonResponse({ error: 'Order storage (ORDERS_KV) is not bound in Cloudflare Pages settings.' }, 503);
      }
      if (!signingSecret) {
        return jsonResponse({ error: 'SIGNING_SECRET is not configured in Cloudflare Pages Environment Variables.' }, 503);
      }

      const body = await readJsonBody(request);
      const product = findProductBySlug(body.productSlug);
      if (!product) return jsonResponse({ error: 'Selected PDF product does not exist.' }, 404);

      const b2Config = getB2Config(env);
      if (!b2Config && gatewayMode === 'razorpay') {
        return jsonResponse({ error: 'File storage (Backblaze B2) is not configured on this server.' }, 503);
      }

      const buyerEmail = String(body.email || '').trim().toLowerCase();
      const buyerPhone = normalizePhone(body.phone);
      const buyerName = String(body.name || '').trim().slice(0, 80);

      if (!isValidEmail(buyerEmail)) return jsonResponse({ error: 'Please enter a valid email address.' }, 400);
      if (!/^\d{10}$/.test(buyerPhone)) return jsonResponse({ error: 'Please enter a valid 10-digit Indian mobile number.' }, 400);

      const pricing = await applyCouponPricing(product, body.couponCode);
      if (pricing.couponError) return jsonResponse({ error: pricing.couponError }, 400);

      const localOrderId = `ord_${randomHex(12)}`;
      const amountPaise = pricing.finalInr * 100;

      if (gatewayMode === 'razorpay') {
        const rzpOrder = await createRazorpayOrder(env, {
          amountPaise, currency: 'INR', receipt: localOrderId,
          notes: { productId: product.id, productSlug: product.slug, buyerEmail, buyerPhone }
        });

        await createOrder(kv, {
          id: localOrderId, razorpayOrderId: rzpOrder.id,
          productId: product.id, productSlug: product.slug, productTitle: product.title,
          amountInr: pricing.finalInr, amountPaise, currency: 'INR',
          couponCode: pricing.couponApplied,
          buyerEmail, buyerPhone, buyerName,
          accountEmail: currentUser ? currentUser.email : null,
          status: 'created', mode: 'razorpay', createdAt: new Date().toISOString()
        });

        return jsonResponse({
          mode: 'razorpay', keyId: razorpayKeyId,
          orderId: localOrderId, razorpayOrderId: rzpOrder.id,
          amountPaise, amountInr: pricing.finalInr, currency: 'INR',
          productTitle: product.shortTitle,
          buyer: { email: buyerEmail, phone: buyerPhone, name: buyerName }
        }, 201);
      }

      await createOrder(kv, {
        id: localOrderId, razorpayOrderId: null,
        productId: product.id, productSlug: product.slug, productTitle: product.title,
        amountInr: pricing.finalInr, amountPaise, currency: 'INR',
        couponCode: pricing.couponApplied,
        buyerEmail, buyerPhone, buyerName,
        accountEmail: currentUser ? currentUser.email : null,
        status: 'created', mode: 'demo', createdAt: new Date().toISOString()
      });

      return jsonResponse({
        mode: 'demo', orderId: localOrderId,
        amountPaise, amountInr: pricing.finalInr, currency: 'INR',
        productTitle: product.shortTitle,
        buyer: { email: buyerEmail, phone: buyerPhone, name: buyerName }
      }, 201);
    }

    if (method === 'POST' && pathname === '/api/verify') {
      if (gatewayMode !== 'razorpay') {
        return jsonResponse({ error: 'Razorpay credentials are not active on this server.' }, 400);
      }
      if (!kv || !signingSecret) {
        return jsonResponse({ error: 'Server storage or signing secret is not configured.' }, 503);
      }

      const body = await readJsonBody(request);
      const rzpOrderId = String(body.razorpay_order_id || '').trim();
      const rzpPaymentId = String(body.razorpay_payment_id || '').trim();
      const rzpSignature = String(body.razorpay_signature || '').trim();

      const order = await findById(kv, rzpOrderId);
      if (!order || order.mode !== 'razorpay') {
        return jsonResponse({ error: 'Matching Razorpay order record not found.' }, 404);
      }

      const valid = await verifyRazorpaySignature(razorpayKeySecret, rzpOrderId, rzpPaymentId, rzpSignature);
      if (!valid) return jsonResponse({ error: 'Razorpay payment signature verification failed.' }, 400);

      if (order.status === 'paid') {
        if (order.paymentId && order.paymentId !== rzpPaymentId) {
          return jsonResponse({ error: 'Order already paid with a different payment reference.' }, 409);
        }
        const paidWithDrive = await maybeGrantBonusDriveAccess(env, kv, order);
        const { receiptUrl } = await buildSignedUrls(signingSecret, paidWithDrive.id, paidWithDrive.productSlug);
        return jsonResponse({ verified: true, orderId: paidWithDrive.id, redirectUrl: receiptUrl });
      }

      const paid = await markPaid(kv, order.id, { paymentId: rzpPaymentId, signature: rzpSignature, mode: 'razorpay' });
      const paidWithDrive = await maybeGrantBonusDriveAccess(env, kv, paid);
      const { receiptUrl } = await buildSignedUrls(signingSecret, paidWithDrive.id, paidWithDrive.productSlug);
      return jsonResponse({ verified: true, orderId: paidWithDrive.id, redirectUrl: receiptUrl });
    }

    if (method === 'POST' && pathname === '/api/webhooks/razorpay') {
      if (!razorpayWebhookSecret) {
        return jsonResponse({ error: 'Razorpay webhook secret not configured.' }, 503);
      }
      if (!kv) {
        return jsonResponse({ error: 'Order storage (ORDERS_KV) is not bound.' }, 503);
      }
      const sig = request.headers.get('x-razorpay-signature') || '';
      const rawBody = await request.text();

      if (!(await verifyRazorpayWebhookSignature(razorpayWebhookSecret, rawBody, sig))) {
        return jsonResponse({ error: 'Invalid webhook signature.' }, 400);
      }

      let event;
      try { event = JSON.parse(rawBody); } catch {
        return jsonResponse({ error: 'Invalid JSON webhook payload.' }, 400);
      }

      if (event && (event.event === 'payment.captured' || event.event === 'order.paid')) {
        const paymentEntity = event.payload && event.payload.payment && event.payload.payment.entity;
        if (paymentEntity && paymentEntity.order_id) {
          const order = await findById(kv, paymentEntity.order_id);
          if (order && order.mode === 'razorpay' &&
              paymentEntity.currency === 'INR' &&
              Number(paymentEntity.amount) === order.amountPaise &&
              (paymentEntity.status === 'captured' || paymentEntity.captured === true)) {
            const paidOrder = order.status === 'paid'
              ? order
              : await markPaid(kv, order.id, { paymentId: paymentEntity.id, signature: sig, mode: 'razorpay' });
            await maybeGrantBonusDriveAccess(env, kv, paidOrder);
          }
        }
      }

      return jsonResponse({ received: true });
    }

    if (method === 'POST' && pathname === '/api/demo-complete') {
      if (gatewayMode !== 'demo') {
        return jsonResponse({ error: 'Demo completion is disabled.' }, 403);
      }
      if (!kv || !signingSecret) {
        return jsonResponse({ error: 'Order storage or signing secret is not configured.' }, 503);
      }
      const body = await readJsonBody(request);
      const order = await findById(kv, body.orderId);
      if (!order || order.mode !== 'demo') {
        return jsonResponse({ error: 'Test order not found.' }, 404);
      }
      const methodLabel = String(body.method || 'UPI').replace(/[^a-zA-Z]/g, '').slice(0, 12) || 'UPI';
      const paid = await markPaid(kv, order.id, {
        paymentId: `pay_demo_${methodLabel.toLowerCase()}_${randomHex(6)}`,
        mode: 'demo'
      });
      const paidWithDrive = await maybeGrantBonusDriveAccess(env, kv, paid);
      const { receiptUrl } = await buildSignedUrls(signingSecret, paidWithDrive.id, paidWithDrive.productSlug);
      return jsonResponse({ verified: true, orderId: paidWithDrive.id, redirectUrl: receiptUrl });
    }

    if (method === 'POST' && pathname === '/api/purchases/lookup') {
      if (!kv || !signingSecret) {
        return jsonResponse({ error: 'Purchase lookup service is not configured yet.' }, 503);
      }
      const body = await readJsonBody(request);
      const email = String(body.email || '').trim().toLowerCase();
      const phone = normalizePhone(body.phone);
      const orderId = String(body.orderId || '').trim();

      if (!isValidEmail(email) || (!/^\d{10}$/.test(phone) && !orderId)) {
        return jsonResponse({
          error: 'Provide your registered email along with either your 10-digit mobile number or Order ID.'
        }, 400);
      }

      const matches = await findPaidPurchases(kv, { email, phone, orderId }, products);
      const purchases = await enrichPaidOrders(signingSecret, matches);

      return jsonResponse({ purchases });
    }

    if (method === 'POST' && pathname === '/api/purchases/clear-account') {
      if (!currentUser) {
        return jsonResponse({ error: 'Sign in required.' }, 401);
      }
      if (!kv) {
        return jsonResponse({ error: 'Purchase storage is not configured.' }, 503);
      }
      const result = await clearAccountPurchasesForEmail(kv, currentUser.email);
      return jsonResponse({ ok: true, clearedCount: result.clearedCount });
    }

    if (method === 'GET' && pathname.startsWith('/api/download/')) {
      if (!kv || !signingSecret) {
        return jsonResponse({ error: 'Download verification service is not configured.' }, 503);
      }
      const parts = pathname.slice('/api/download/'.length).split('/').filter(Boolean);
      if (parts.length !== 2) return jsonResponse({ error: 'Invalid download path.' }, 400);

      const [orderId, slug] = parts;
      const token = url.searchParams.get('token') || '';
      const exp = url.searchParams.get('exp') || '';

      const order = await findById(kv, orderId);
      const product = findProductBySlug(slug);

      if (!isOrderEntitledToProduct(order, product)) {
        return jsonResponse({ error: 'Paid purchase verification required to download this PDF.' }, 403);
      }
      if (!(await verifyDownloadToken(signingSecret, order.id, product.slug, token, exp))) {
        return jsonResponse({ error: 'Invalid or expired download token.' }, 403);
      }

      const b2Config = getB2Config(env);
      if (!b2Config) {
        return jsonResponse({ error: 'PDF file storage is not configured.' }, 503);
      }

      const presignedUrl = await createPresignedDownloadUrl(
        b2Config,
        product.b2ObjectKey,
        3600,
        'GET',
        product.fileName
      );

      return new Response(null, {
        status: 302,
        headers: {
          'Location': presignedUrl,
          'Cache-Control': 'no-store'
        }
      });
    }

    return htmlResponse(renderNotFoundPage({ site, ...authCtx }), 404);

  } catch (err) {
    if (err.status) {
      return jsonResponse({ error: err.message }, err.status);
    }
    console.error('Unhandled error:', err);
    return jsonResponse({ error: 'Internal server error.' }, 500);
  }
}
