/**
 * Cloudflare Pages catch-all function for GATE INSTA.
 * Handles all dynamic routes — static files in public/ are served automatically by Pages CDN.
 *
 * Environment bindings required:
 *   ORDERS_KV              - KV namespace for order storage
 *   RAZORPAY_KEY_ID        - Razorpay Key ID (optional for demo mode)
 *   RAZORPAY_KEY_SECRET    - Razorpay Key Secret (optional for demo mode)
 *   RAZORPAY_WEBHOOK_SECRET - Razorpay webhook secret
 *   SIGNING_SECRET         - HMAC signing secret for download tokens
 *   ALLOWED_ORIGIN         - Allowed origin for CSRF (e.g. https://gateintsa.pages.dev)
 *   ALLOW_DEMO_MODE        - Set to 'true' for local testing
 *   ENVIRONMENT            - Set to 'production' in prod
 *   B2_KEY_ID              - Backblaze B2 key ID
 *   B2_APP_KEY             - Backblaze B2 application key
 *   B2_BUCKET_NAME         - Backblaze B2 bucket name
 *   B2_REGION              - Backblaze B2 region (e.g. us-west-004)
 *   B2_ENDPOINT            - Backblaze B2 S3 endpoint
 */

import { site, products, coupons, resolveGatewayMode, findProductBySlug, findProductById } from './_shared/config.js';
import { htmlResponse, jsonResponse, isAllowedRequestOrigin, readJsonBody } from './_shared/security.js';
import { renderHomePage, renderProductPage, renderOrderReceiptPage, renderLibraryPage, renderPolicyPage, renderNotFoundPage, formatInr } from './_shared/templates.js';
import { createRazorpayOrder, verifyRazorpaySignature, verifyRazorpayWebhookSignature } from './_shared/razorpay.js';
import { createOrder, findById, markPaid, findPaidPurchases, createSignedDownloadParams, verifyDownloadToken, normalizePhone } from './_shared/kv-store.js';
import { randomHex } from './_shared/crypto-utils.js';
import { createPresignedDownloadUrl, getB2Config } from './_shared/b2-presign.js';

function isValidEmail(email) {
  return email.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function applyCouponPricing(product, rawCouponCode) {
  const code = String(rawCouponCode || '').trim().toUpperCase();
  if (!code) return { finalInr: product.priceInr, discountInr: 0, couponApplied: null, couponError: null };

  const match = coupons.find(c => c.active === true && String(c.code || '').toUpperCase() === code);
  if (!match) return { finalInr: product.priceInr, discountInr: 0, couponApplied: null, couponError: 'Invalid or expired coupon code.' };

  const percent = Number(match.discountPercent || 0);
  const rawDiscount = Math.floor((product.priceInr * percent) / 100);
  const finalInr = Math.max(1, product.priceInr - rawDiscount);
  return { finalInr, discountInr: product.priceInr - finalInr, couponApplied: code, couponError: null };
}

async function buildSignedUrls(signingSecret, orderId, productSlug) {
  const { token, exp } = await createSignedDownloadParams(signingSecret, orderId, productSlug);
  const qs = `token=${encodeURIComponent(token)}&exp=${encodeURIComponent(exp)}`;
  return {
    receiptUrl: `/order/${encodeURIComponent(orderId)}?${qs}`,
    downloadUrl: `/api/download/${encodeURIComponent(orderId)}/${encodeURIComponent(productSlug)}?${qs}`
  };
}

export async function onRequest(context) {
  const { request, env, params } = context;
  const url = new URL(request.url);
  const pathname = decodeURIComponent(url.pathname);
  const method = request.method.toUpperCase();

  // Reject oversized URLs
  if (request.url.length > 2048) {
    return jsonResponse({ error: 'Request URI too long.' }, 414);
  }

  // Only allow GET, POST, HEAD
  if (method !== 'GET' && method !== 'POST' && method !== 'HEAD') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  const gatewayMode = resolveGatewayMode(env);
  const signingSecret = env.SIGNING_SECRET || 'dev-signing-secret-change-me';
  const kv = env.ORDERS_KV;

  try {
    // CSRF protection for POST endpoints (except webhooks)
    if (method === 'POST' && pathname.startsWith('/api/') && pathname !== '/api/webhooks/razorpay') {
      if (!isAllowedRequestOrigin(request, env.ALLOWED_ORIGIN)) {
        return jsonResponse({ error: 'Cross-origin request rejected.' }, 403);
      }
    }

    // ─── Page Routes ───
    if (method === 'GET' && pathname === '/') {
      return htmlResponse(renderHomePage({ site, products, gatewayMode }));
    }

    if (method === 'GET' && pathname.startsWith('/p/')) {
      const slug = pathname.slice(3).replace(/\/+$/, '');
      const product = findProductBySlug(slug);
      if (!product) {
        return htmlResponse(renderNotFoundPage({ site, message: 'Requested PDF resource was not found.' }), 404);
      }
      const related = products.filter(p => p.slug !== slug);
      return htmlResponse(renderProductPage({
        site, product, related, gatewayMode,
        razorpayKeyId: env.RAZORPAY_KEY_ID || ''
      }));
    }

    if (method === 'GET' && pathname === '/library') {
      return htmlResponse(renderLibraryPage({ site }));
    }

    if (method === 'GET' && pathname.startsWith('/order/')) {
      const orderId = pathname.slice('/order/'.length).replace(/\/+$/, '');
      const token = url.searchParams.get('token') || '';
      const exp = url.searchParams.get('exp') || '';
      const order = await findById(kv, orderId);
      if (!order || order.status !== 'paid') {
        return htmlResponse(renderNotFoundPage({ site, message: 'Paid order receipt not found.' }), 404);
      }
      const product = findProductById(order.productId);
      if (!product || !(await verifyDownloadToken(signingSecret, order.id, product.slug, token, exp))) {
        return htmlResponse(renderNotFoundPage({
          site, message: 'Access token invalid or expired. Please generate a fresh link from My Purchases.'
        }), 403);
      }
      const { downloadUrl } = await buildSignedUrls(signingSecret, order.id, product.slug);
      return htmlResponse(renderOrderReceiptPage({ site, order, product, downloadUrl }));
    }

    const policyRoutes = { '/terms': 'terms', '/privacy': 'privacy', '/refund-policy': 'refund', '/contact': 'contact' };
    if (method === 'GET' && policyRoutes[pathname]) {
      return htmlResponse(renderPolicyPage({ site, pageKey: policyRoutes[pathname] }));
    }

    // ─── API Routes ───
    if (method === 'GET' && pathname === '/api/health') {
      return jsonResponse({ ok: true, mode: gatewayMode, productsCount: products.length, maxPriceInr: site.maxPriceInr });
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
      const pricing = applyCouponPricing(product, body.couponCode);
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

      const body = await readJsonBody(request);
      const product = findProductBySlug(body.productSlug);
      if (!product) return jsonResponse({ error: 'Selected PDF product does not exist.' }, 404);

      // Check B2 is configured (replaces fileExists check)
      const b2Config = getB2Config(env);
      if (!b2Config && gatewayMode === 'razorpay') {
        return jsonResponse({ error: 'File storage is not configured on this server.' }, 503);
      }

      const buyerEmail = String(body.email || '').trim().toLowerCase();
      const buyerPhone = normalizePhone(body.phone);
      const buyerName = String(body.name || '').trim().slice(0, 80);

      if (!isValidEmail(buyerEmail)) return jsonResponse({ error: 'Please enter a valid email address.' }, 400);
      if (!/^\d{10}$/.test(buyerPhone)) return jsonResponse({ error: 'Please enter a valid 10-digit Indian mobile number.' }, 400);

      const pricing = applyCouponPricing(product, body.couponCode);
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
          status: 'created', mode: 'razorpay', createdAt: new Date().toISOString()
        });

        return jsonResponse({
          mode: 'razorpay', keyId: env.RAZORPAY_KEY_ID,
          orderId: localOrderId, razorpayOrderId: rzpOrder.id,
          amountPaise, amountInr: pricing.finalInr, currency: 'INR',
          productTitle: product.shortTitle,
          buyer: { email: buyerEmail, phone: buyerPhone, name: buyerName }
        }, 201);
      }

      // Demo mode
      await createOrder(kv, {
        id: localOrderId, razorpayOrderId: null,
        productId: product.id, productSlug: product.slug, productTitle: product.title,
        amountInr: pricing.finalInr, amountPaise, currency: 'INR',
        couponCode: pricing.couponApplied,
        buyerEmail, buyerPhone, buyerName,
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

      const body = await readJsonBody(request);
      const rzpOrderId = String(body.razorpay_order_id || '').trim();
      const rzpPaymentId = String(body.razorpay_payment_id || '').trim();
      const rzpSignature = String(body.razorpay_signature || '').trim();

      const order = await findById(kv, rzpOrderId);
      if (!order || order.mode !== 'razorpay') {
        return jsonResponse({ error: 'Matching Razorpay order record not found.' }, 404);
      }

      const valid = await verifyRazorpaySignature(env.RAZORPAY_KEY_SECRET, rzpOrderId, rzpPaymentId, rzpSignature);
      if (!valid) return jsonResponse({ error: 'Razorpay payment signature verification failed.' }, 400);

      if (order.status === 'paid') {
        if (order.paymentId && order.paymentId !== rzpPaymentId) {
          return jsonResponse({ error: 'Order already paid with a different payment reference.' }, 409);
        }
        const { receiptUrl } = await buildSignedUrls(signingSecret, order.id, order.productSlug);
        return jsonResponse({ verified: true, orderId: order.id, redirectUrl: receiptUrl });
      }

      const paid = await markPaid(kv, order.id, { paymentId: rzpPaymentId, signature: rzpSignature, mode: 'razorpay' });
      const { receiptUrl } = await buildSignedUrls(signingSecret, paid.id, paid.productSlug);
      return jsonResponse({ verified: true, orderId: paid.id, redirectUrl: receiptUrl });
    }

    if (method === 'POST' && pathname === '/api/webhooks/razorpay') {
      if (!env.RAZORPAY_WEBHOOK_SECRET) {
        return jsonResponse({ error: 'Razorpay webhook secret not configured.' }, 503);
      }
      const sig = request.headers.get('x-razorpay-signature') || '';
      const rawBody = await request.text();

      if (!(await verifyRazorpayWebhookSignature(env.RAZORPAY_WEBHOOK_SECRET, rawBody, sig))) {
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
          if (order && order.mode === 'razorpay' && order.status !== 'paid' &&
              paymentEntity.currency === 'INR' &&
              Number(paymentEntity.amount) === order.amountPaise &&
              (paymentEntity.status === 'captured' || paymentEntity.captured === true)) {
            await markPaid(kv, order.id, { paymentId: paymentEntity.id, signature: sig, mode: 'razorpay' });
          }
        }
      }

      return jsonResponse({ received: true });
    }

    if (method === 'POST' && pathname === '/api/demo-complete') {
      if (gatewayMode !== 'demo') {
        return jsonResponse({ error: 'Demo completion is disabled.' }, 403);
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
      const { receiptUrl } = await buildSignedUrls(signingSecret, paid.id, paid.productSlug);
      return jsonResponse({ verified: true, orderId: paid.id, redirectUrl: receiptUrl });
    }

    if (method === 'POST' && pathname === '/api/purchases/lookup') {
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
      const purchases = [];
      for (const ord of matches) {
        const product = findProductById(ord.productId);
        if (!product) continue;
        const { receiptUrl, downloadUrl } = await buildSignedUrls(signingSecret, ord.id, product.slug);
        purchases.push({
          orderId: ord.id, paymentId: ord.paymentId,
          productTitle: product.title, fileName: product.fileName,
          pages: product.pages, sizeLabel: product.sizeLabel,
          amountInr: ord.amountInr, paidAt: ord.paidAt,
          receiptUrl, downloadUrl
        });
      }

      return jsonResponse({ purchases });
    }

    if (method === 'GET' && pathname.startsWith('/api/download/')) {
      const parts = pathname.slice('/api/download/'.length).split('/').filter(Boolean);
      if (parts.length !== 2) return jsonResponse({ error: 'Invalid download path.' }, 400);

      const [orderId, slug] = parts;
      const token = url.searchParams.get('token') || '';
      const exp = url.searchParams.get('exp') || '';

      const order = await findById(kv, orderId);
      const product = findProductBySlug(slug);

      if (!order || !product || order.productId !== product.id || order.status !== 'paid') {
        return jsonResponse({ error: 'Paid purchase verification required to download this PDF.' }, 403);
      }
      if (!(await verifyDownloadToken(signingSecret, order.id, product.slug, token, exp))) {
        return jsonResponse({ error: 'Invalid or expired download token.' }, 403);
      }

      // Generate B2 presigned URL and redirect
      const b2Config = getB2Config(env);
      if (!b2Config) {
        return jsonResponse({ error: 'PDF file storage is not configured.' }, 503);
      }

      const presignedUrl = await createPresignedDownloadUrl(
        b2Config,
        product.b2ObjectKey,
        3600 // 1 hour validity
      );

      return new Response(null, {
        status: 302,
        headers: {
          'Location': presignedUrl,
          'Cache-Control': 'no-store',
          'Content-Disposition': `attachment; filename="${product.fileName.replace(/["\\r\\n]/g, '')}"`
        }
      });
    }

    // 404 fallback
    return htmlResponse(renderNotFoundPage({ site }), 404);

  } catch (err) {
    if (err.status) {
      return jsonResponse({ error: err.message }, err.status);
    }
    console.error('Unhandled error:', err);
    return jsonResponse({ error: 'Internal server error.' }, 500);
  }
}
