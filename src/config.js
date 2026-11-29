'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');

/**
 * Loads key=value pairs from a local .env file without overriding existing process.env vars.
 * @param {string} envPath
 */
function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadDotEnv(path.join(ROOT_DIR, '.env'));

/**
 * Ensures a stable signing secret exists across restarts when not provided via env.
 * In production, DOWNLOAD_SIGNING_SECRET should be set explicitly via environment variables.
 * @returns {string}
 */
function resolveSigningSecret() {
  if (
    process.env.DOWNLOAD_SIGNING_SECRET &&
    process.env.DOWNLOAD_SIGNING_SECRET !== 'replace-with-a-long-random-secret'
  ) {
    return process.env.DOWNLOAD_SIGNING_SECRET;
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const secretFile = path.join(DATA_DIR, '.runtime-secret');
  if (fs.existsSync(secretFile)) {
    return fs.readFileSync(secretFile, 'utf8').trim();
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(secretFile, generated, { mode: 0o600 });
  return generated;
}

/**
 * Formats byte size into human-readable MB or KB strings.
 * @param {number} bytes
 * @returns {string}
 */
function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.round(bytes / 1024)} KB`;
}

/**
 * Loads site configuration, validates the 4 PDF products, and resolves resource paths.
 * Reads JSON dynamically so price updates in config/products.json take effect immediately.
 */
function loadAppConfig() {
  const site = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'config', 'site.json'), 'utf8')
  );
  const rawProducts = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'config', 'products.json'), 'utf8')
  );
  const couponDoc = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'config', 'coupons.json'), 'utf8')
  );

  const maxPriceInr = Number(process.env.MAX_PDF_PRICE_INR || site.maxPriceInr || 99);
  const resourceDir = path.resolve(ROOT_DIR, process.env.RESOURCE_DIR || 'GATE RESOURCE');
  const isProduction = String(process.env.NODE_ENV || '').toLowerCase() === 'production';
  const allowDemoMode =
    !isProduction && String(process.env.ALLOW_DEMO_MODE || '').toLowerCase() === 'true';
  const downloadTokenTtlMs = Math.max(
    60000,
    Number(process.env.DOWNLOAD_TOKEN_TTL_SECONDS || 86400) * 1000
  );

  const products = rawProducts.map((item) => {
    const priceInr = Number(item.priceInr);
    if (!Number.isInteger(priceInr) || priceInr < 1 || priceInr > maxPriceInr) {
      throw new Error(
        `Invalid priceInr (${item.priceInr}) for "${item.id}". Must be an integer between 1 and ${maxPriceInr}.`
      );
    }
    const safeFileName = path.basename(item.fileName);
    const filePath = path.join(resourceDir, safeFileName);
    const fileExists = fs.existsSync(filePath);
    const fileBytes = fileExists ? fs.statSync(filePath).size : 0;
    return {
      ...item,
      priceInr,
      pricePaise: priceInr * 100,
      fileName: safeFileName,
      filePath,
      fileExists,
      fileBytes,
      sizeLabel: item.sizeLabel || (fileBytes ? formatBytes(fileBytes) : 'PDF')
    };
  });

  return {
    rootDir: ROOT_DIR,
    dataDir: DATA_DIR,
    resourceDir,
    port: Number(process.env.PORT || 3000),
    isProduction,
    allowDemoMode,
    downloadTokenTtlMs,
    trustProxy: String(process.env.TRUST_PROXY || '').toLowerCase() === 'true',
    allowedOrigin: (process.env.ALLOWED_ORIGIN || '').trim(),
    maxPriceInr,
    signingSecret: resolveSigningSecret(),
    razorpayKeyId: (process.env.RAZORPAY_KEY_ID || '').trim(),
    razorpayKeySecret: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
    razorpayWebhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
    site,
    products,
    coupons: Array.isArray(couponDoc.coupons) ? couponDoc.coupons : []
  };
}

module.exports = {
  ROOT_DIR,
  DATA_DIR,
  loadAppConfig,
  formatBytes
};
