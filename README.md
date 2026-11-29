# GATE INSTA — GATE CSE 2027 Digital Resource Storefront

Formal digital storefront built for the 4 GATE CSE 2027 PDFs in `GATE RESOURCE/`, with Razorpay INR checkout (UPI, Cards, Netbanking), webhook verification, rate limiting, and expiring HMAC-signed PDF delivery.

## 1. Quick Start

### Live / Production Mode (Fail-Closed)
```powershell
npm start
```
In production (`npm start`), checkout stays safely disabled (`503`) unless `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are configured in `.env`.

### Local Preview Mode (Without Razorpay Keys)
```powershell
npm run preview
```
Open `http://localhost:3000` in your browser to inspect all pages and test the checkout → receipt → PDF download flow locally.

## 2. Adjusting Individual PDF Prices (Under ₹99)

Edit `priceInr` for any of the 4 PDFs in [`config/products.json`](config/products.json):

| PDF File | Default Price | Pages | Size |
|---|---:|---:|---:|
| `z-core-cs_final.pdf` | ₹89 | 793 | 74.3 MB |
| `z-Maths_final.pdf` | ₹69 | 163 | 12.8 MB |
| `z-General-Aptitude_final.pdf` | ₹59 | 174 | 16.3 MB |
| `Priority Tables_final.pdf` | ₹29 | 8 | 287 KB |

- All prices are in **Indian Rupees (INR)** and are capped by `MAX_PDF_PRICE_INR` (default `99`).
- Changes saved in `config/products.json` take effect immediately on page reload and server-side order creation.

## 3. Enabling Live Razorpay Payments

1. Copy `.env.example` to `.env` (never commit `.env` — it is listed in `.gitignore`).
2. Fill in your Razorpay credentials and secrets:

```env
PORT=3000
NODE_ENV=production
ALLOW_DEMO_MODE=false
RAZORPAY_KEY_ID=rzp_live_xxxxxxxxxxxxx
RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxxxxxx
RAZORPAY_WEBHOOK_SECRET=your-webhook-secret
DOWNLOAD_SIGNING_SECRET=your-long-random-secret-here
ALLOWED_ORIGIN=https://your-domain.com
TRUST_PROXY=true
MAX_PDF_PRICE_INR=99
```

3. Configure your Razorpay Webhook URL to `https://your-domain.com/api/webhooks/razorpay` for `payment.captured` and `order.paid` events.
4. Place the 4 PDFs inside `GATE RESOURCE/` on your server (they are excluded from the public GitHub repository via `.gitignore` so buyers cannot bypass payment).

## 4. API Security Controls

- **Server-side INR pricing & coupon enforcement** (client prices are never trusted).
- **Fail-closed gateway guard**: demo payments are blocked whenever `NODE_ENV=production` or `ALLOW_DEMO_MODE` is not explicitly enabled.
- **HMAC-SHA256 verification** on `/api/verify`, `/api/webhooks/razorpay` (`X-Razorpay-Signature`), and expiring download links (`token` + `exp`).
- **Dual-factor purchase recovery** on `/api/purchases/lookup` (requires registered email + phone or Order ID).
- **Per-IP sliding-window rate limiting** across `/api/*`, plus CSRF Origin checks, strict `application/json` enforcement, CSP headers, and non-public PDF streaming.

## 5. Verification Tests

```powershell
npm test
```
