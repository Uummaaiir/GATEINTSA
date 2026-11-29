'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createAppServer } = require('../server');
const { verifyRazorpaySignature, verifyRazorpayWebhookSignature } = require('../src/razorpay');

async function testDemoStorefrontAndSecurity() {
  const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-insta-test-'));
  const { server, getConfig, store } = createAppServer({
    dataDir: tempDataDir,
    allowDemoMode: true,
    sensitiveRateLimitMax: 25
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const cfg = getConfig();
    assert.equal(cfg.products.length, 4, 'Expected exactly 4 PDFs configured');
    for (const p of cfg.products) {
      assert.ok(p.priceInr >= 1 && p.priceInr <= 99, `${p.id} price must be 1..99 INR`);
      assert.ok(fs.existsSync(p.filePath), `Missing PDF file: ${p.filePath}`);
    }

    // 1. Storefront home, security headers & static assets
    const homeRes = await fetch(`${baseUrl}/`);
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(homeRes.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.ok((homeRes.headers.get('content-security-policy') || '').includes("default-src 'self'"));

    const homeHtml = await homeRes.text();
    for (const p of cfg.products) {
      const escapedTitle = p.shortTitle.replace(/&/g, '&amp;');
      assert.ok(homeHtml.includes(escapedTitle), `Home page missing ${p.shortTitle}`);
      assert.ok(homeHtml.includes(`₹${p.priceInr}`), `Home page missing ₹${p.priceInr}`);

      const prodRes = await fetch(`${baseUrl}/p/${p.slug}`);
      assert.equal(prodRes.status, 200);

      const coverRes = await fetch(`${baseUrl}${p.coverImage}`);
      assert.equal(coverRes.status, 200);
      assert.ok((coverRes.headers.get('content-type') || '').includes('image/svg+xml'));
    }

    for (const route of ['/library', '/terms', '/privacy', '/refund-policy', '/contact', '/styles.css', '/app.js']) {
      const r = await fetch(`${baseUrl}${route}`);
      assert.equal(r.status, 200, `Expected 200 for ${route}`);
    }

    // 2. Static isolation & dotfile blocking
    const leakRes = await fetch(`${baseUrl}/GATE%20RESOURCE/Priority%20Tables_final.pdf`);
    assert.equal(leakRes.status, 404);
    const dotfileRes = await fetch(`${baseUrl}/.env`);
    assert.equal(dotfileRes.status, 404);

    // 3. CSRF origin check & Content-Type enforcement
    const targetProduct = cfg.products.find((p) => p.id === 'priority-tables-blueprint');
    const csrfRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil-attacker.example'
      },
      body: JSON.stringify({ productSlug: targetProduct.slug })
    });
    assert.equal(csrfRes.status, 403);

    const wrongCtRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'not json'
    });
    assert.equal(wrongCtRes.status, 415);

    // 4. Coupon validation
    const badCouponRes = await fetch(`${baseUrl}/api/coupons/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productSlug: targetProduct.slug, couponCode: 'INVALID99' })
    });
    assert.equal(badCouponRes.status, 400);

    const goodCouponRes = await fetch(`${baseUrl}/api/coupons/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productSlug: targetProduct.slug, couponCode: 'GATE2027' })
    });
    assert.equal(goodCouponRes.status, 200);
    const couponData = await goodCouponRes.json();
    assert.ok(couponData.finalInr < targetProduct.priceInr);

    // 5. Create order -> blocked download -> complete test payment -> receipt -> PDF download
    const orderRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productSlug: targetProduct.slug,
        email: 'aspirant@example.com',
        phone: '9876543210',
        name: 'Aarav Sharma',
        couponCode: 'GATE2027'
      })
    });
    assert.equal(orderRes.status, 201);
    const orderPayload = await orderRes.json();
    assert.equal(orderPayload.mode, 'demo');
    assert.equal(orderPayload.amountInr, couponData.finalInr);
    assert.ok(orderPayload.orderId.length >= 24, 'Order ID must use high-entropy randomness');

    const blockedDl = await fetch(
      `${baseUrl}/api/download/${orderPayload.orderId}/${targetProduct.slug}?token=bad&exp=${Date.now() + 60000}`
    );
    assert.equal(blockedDl.status, 403);

    const completeRes = await fetch(`${baseUrl}/api/demo-complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: orderPayload.orderId, method: 'UPI' })
    });
    assert.equal(completeRes.status, 200);
    const completeData = await completeRes.json();
    assert.ok(completeData.redirectUrl.includes('&exp='));

    const receiptRes = await fetch(`${baseUrl}${completeData.redirectUrl}`);
    assert.equal(receiptRes.status, 200);
    const receiptHtml = await receiptRes.text();
    assert.ok(receiptHtml.includes('Payment Verified'));

    // 6. Token expiration check
    const expiredSig = store.createSignedDownloadParams(
      orderPayload.orderId,
      targetProduct.slug,
      Date.now() - 48 * 60 * 60 * 1000
    );
    const expiredRes = await fetch(
      `${baseUrl}/api/download/${orderPayload.orderId}/${targetProduct.slug}?token=${expiredSig.token}&exp=${expiredSig.exp}`
    );
    assert.equal(expiredRes.status, 403);

    // 7. Purchase lookup IDOR protection (orderId alone without email must fail 400; wrong email returns 0)
    const idOnlyLookup = await fetch(`${baseUrl}/api/purchases/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: orderPayload.orderId })
    });
    assert.equal(idOnlyLookup.status, 400);

    const wrongEmailLookup = await fetch(`${baseUrl}/api/purchases/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'other@example.com', orderId: orderPayload.orderId })
    });
    assert.equal(wrongEmailLookup.status, 200);
    assert.equal((await wrongEmailLookup.json()).purchases.length, 0);

    const lookupRes = await fetch(`${baseUrl}/api/purchases/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'aspirant@example.com', phone: '9876543210' })
    });
    assert.equal(lookupRes.status, 200);
    const lookupData = await lookupRes.json();
    assert.equal(lookupData.purchases.length, 1);

    const dlUrl = lookupData.purchases[0].downloadUrl;
    const dlRes = await fetch(`${baseUrl}${dlUrl}`);
    assert.equal(dlRes.status, 200);
    assert.equal(dlRes.headers.get('content-type'), 'application/pdf');
    const pdfBuf = Buffer.from(await dlRes.arrayBuffer());
    assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');
    assert.equal(pdfBuf.length, targetProduct.fileBytes);

    // 8. Razorpay HMAC + Webhook signature verification checks
    const testSecret = 'rzp_test_secret_123';
    const testOrder = 'order_Test123';
    const testPay = 'pay_Test456';
    const validSig = crypto
      .createHmac('sha256', testSecret)
      .update(`${testOrder}|${testPay}`)
      .digest('hex');
    assert.equal(verifyRazorpaySignature(testSecret, testOrder, testPay, validSig), true);
    assert.equal(verifyRazorpaySignature(testSecret, testOrder, testPay, '0'.repeat(64)), false);

    const webhookBody = JSON.stringify({ event: 'payment.captured' });
    const whSig = crypto.createHmac('sha256', 'wh_secret').update(webhookBody).digest('hex');
    assert.equal(verifyRazorpayWebhookSignature('wh_secret', webhookBody, whSig), true);
    assert.equal(verifyRazorpayWebhookSignature('wh_secret', webhookBody, 'bad'), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDataDir, { recursive: true, force: true });
  }
}

async function testFailClosedAndRateLimit() {
  const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-insta-strict-'));
  const { server, getConfig } = createAppServer({
    dataDir: tempDataDir,
    allowDemoMode: false,
    sensitiveRateLimitMax: 2
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const slug = getConfig().products[0].slug;
    const health = await (await fetch(`${baseUrl}/api/health`)).json();
    assert.equal(health.mode, 'unconfigured');

    // Without keys and allowDemoMode=false, orders & demo-complete must fail closed
    const orderBlocked = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productSlug: slug, email: 'a@b.com', phone: '9876543210' })
    });
    assert.equal(orderBlocked.status, 503);

    const demoBlocked = await fetch(`${baseUrl}/api/demo-complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: 'ord_anything' })
    });
    assert.equal(demoBlocked.status, 403);

    // Rate limiter test (limit=2 on /api/coupons/validate)
    for (let i = 0; i < 2; i++) {
      const ok = await fetch(`${baseUrl}/api/coupons/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productSlug: slug, couponCode: 'GATE2027' })
      });
      assert.equal(ok.status, 200);
    }
    const throttled = await fetch(`${baseUrl}/api/coupons/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productSlug: slug, couponCode: 'GATE2027' })
    });
    assert.equal(throttled.status, 429);
    assert.ok(Number(throttled.headers.get('retry-after')) >= 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDataDir, { recursive: true, force: true });
  }
}

async function runTests() {
  await testDemoStorefrontAndSecurity();
  await testFailClosedAndRateLimit();
  console.log(
    'ALL SECURITY & STOREFRONT CHECKS PASSED: fail-closed mode, CSRF/origin, rate limits, expiring tokens, IDOR guard, Razorpay HMAC/webhook, and PDF streaming.'
  );
}

runTests().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
