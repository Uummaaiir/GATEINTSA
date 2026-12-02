# Gate Saviour — GATE CSE 2027 Digital Resource Store

Professional PDF storefront deployed on **Cloudflare Pages** with **Backblaze B2** file storage and **Razorpay INR** payments.

## Architecture

```
public/              → Static assets (CSS, JS, SVG covers) served by Cloudflare CDN
functions/
  [[path]].js        → Catch-all Pages Function for all dynamic routes
  _shared/           → Shared ES modules (not routed)
    config.js        → Product catalog, site config, coupons
    crypto-utils.js  → Web Crypto API HMAC-SHA256 utilities
    security.js      → CSRF, security headers, JSON body parsing
    razorpay.js      → Razorpay order creation & signature verification
    kv-store.js      → Cloudflare KV order CRUD & download tokens
    b2-presign.js    → Backblaze B2 S3 presigned URL generator
    templates.js     → Server-rendered HTML pages
```

## Setup

### 1. Backblaze B2 (Free PDF Storage)

1. Sign up at [backblaze.com](https://www.backblaze.com/cloud-storage) (free, no card required)
2. Create a **private** B2 bucket (e.g., `gateintsa-pdfs`)
3. Upload all 4 PDF files:
   - `z-core-cs_final.pdf`
   - `z-Maths_final.pdf`
   - `z-General-Aptitude_final.pdf`
   - `Priority_Tables_final.pdf`
4. Note your bucket's **Region** (e.g., `us-west-004`)
5. Go to **App Keys** → Create a new application key (read-only, restricted to your bucket)
6. Save the `keyID` and `applicationKey`

### 2. Cloudflare Pages

1. Go to **Workers & Pages** → your `gateintsa` project
2. **Create KV namespace:** Workers & Pages → KV → Create namespace (e.g., `gateintsa-orders`)
3. **Bind KV:** Project Settings → Functions → KV namespace bindings → Variable: `ORDERS_KV` → Select your namespace
4. **Add Environment Variables** (Settings → Environment Variables → Production):
   - `RAZORPAY_KEY_ID` — from Razorpay Dashboard
   - `RAZORPAY_KEY_SECRET` — from Razorpay Dashboard
   - `RAZORPAY_WEBHOOK_SECRET` — from Razorpay Webhooks settings
   - `SIGNING_SECRET` — any random 32+ character string
   - `ALLOWED_ORIGIN` — `https://gateintsa.pages.dev`
   - `ENVIRONMENT` — `production`
   - `B2_KEY_ID` — from Backblaze App Keys
   - `B2_APP_KEY` — from Backblaze App Keys
   - `B2_BUCKET_NAME` — your bucket name
   - `B2_REGION` — your bucket region (e.g., `us-west-004`)
   - `B2_ENDPOINT` — `s3.{region}.backblazeb2.com`

### 3. Deploy

Push to GitHub — Cloudflare Pages auto-deploys:

```bash
git add .
git commit -m "Deploy Cloudflare Pages + Backblaze B2"
git push origin main
```

### 4. Local Development

```bash
npx wrangler pages dev public --kv ORDERS_KV
```

## Security

- HMAC-SHA256 Razorpay signature verification (Web Crypto API)
- CSRF origin checking on all POST endpoints
- Expiring signed download tokens (24h default)
- Content Security Policy headers
- IDOR protection: purchase lookup requires email + phone/orderId
- Fail-closed: checkout disabled without valid Razorpay keys
- Zero npm dependencies
