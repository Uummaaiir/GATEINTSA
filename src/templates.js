'use strict';

/**
 * Escapes HTML special characters to prevent XSS in server-rendered views.
 * @param {unknown} value
 * @returns {string}
 */
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Formats an integer INR amount cleanly.
 * @param {number} amountInr
 * @returns {string}
 */
function formatInr(amountInr) {
  return `₹${Number(amountInr).toLocaleString('en-IN')}`;
}

/**
 * Renders the shared page shell (sticky dark header, main content, formal footer).
 * @param {{ title: string, description: string, site: object, bodyHtml: string, activeNav?: string, extraHead?: string }} opts
 * @returns {string}
 */
function renderLayout({ title, description, site, bodyHtml, activeNav = '', extraHead = '' }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="stylesheet" href="/styles.css" />
  ${extraHead}
</head>
<body>
  <header class="topbar">
    <div class="container topbar-inner">
      <a href="/" class="brand">
        <span class="brand-mark" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
            <line x1="8" y1="13" x2="16" y2="13"/>
            <line x1="8" y1="17" x2="13" y2="17"/>
          </svg>
        </span>
        <span class="brand-text">
          <strong>${escapeHtml(site.brandName)}</strong>
          <span class="brand-sub">GATE CSE 2027</span>
        </span>
      </a>
      <nav class="topnav" aria-label="Primary navigation">
        <a href="/" class="nav-link ${activeNav === 'catalog' ? 'is-active' : ''}">Catalog</a>
        <a href="/library" class="nav-link ${activeNav === 'library' ? 'is-active' : ''}">My Purchases</a>
        <a href="/contact" class="nav-link ${activeNav === 'contact' ? 'is-active' : ''}">Support</a>
      </nav>
    </div>
  </header>

  <main class="main-shell">
    ${bodyHtml}
  </main>

  <footer class="site-footer">
    <div class="container footer-inner">
      <div class="footer-brand">
        <strong>${escapeHtml(site.brandName)}</strong>
        <p>${escapeHtml(site.sellerName)} · Digital academic study resources in PDF format. Payments processed securely in INR via Razorpay.</p>
      </div>
      <div class="footer-links">
        <a href="/">All PDFs</a>
        <a href="/library">My Purchases</a>
        <a href="/terms">Terms of Use</a>
        <a href="/privacy">Privacy Policy</a>
        <a href="/refund-policy">Refund Policy</a>
        <a href="/contact">Contact</a>
      </div>
    </div>
  </footer>

  <script src="/app.js" defer></script>
</body>
</html>`;
}

/**
 * Renders the Storefront Home page listing all 4 PDFs and a specification comparison table.
 * @param {{ site: object, products: Array<object>, gatewayMode: 'razorpay'|'demo'|'unconfigured' }} data
 * @returns {string}
 */
function renderHomePage({ site, products, gatewayMode }) {
  const totalPages = products.reduce((sum, p) => sum + Number(p.pages || 0), 0);
  const prices = products.map((p) => p.priceInr);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);

  const cardsHtml = products
    .map(
      (p) => `
    <article class="catalog-card">
      <a href="/p/${escapeHtml(p.slug)}" class="catalog-cover-link">
        <img src="${escapeHtml(p.coverImage)}" alt="${escapeHtml(p.title)}" class="catalog-cover" loading="lazy" />
      </a>
      <div class="catalog-body">
        <div class="catalog-meta-top">
          <span class="category-tag">${escapeHtml(p.category)}</span>
          <span class="file-stat">${escapeHtml(p.pages)} pages · ${escapeHtml(p.sizeLabel)}</span>
        </div>
        <h2 class="catalog-title">
          <a href="/p/${escapeHtml(p.slug)}">${escapeHtml(p.title)}</a>
        </h2>
        <p class="catalog-summary">${escapeHtml(p.summary)}</p>
        <div class="catalog-specs">
          <span>Coverage: <strong>${escapeHtml(p.yearRange)}</strong></span>
          <span>Scope: <strong>${escapeHtml(p.questionCount)}</strong></span>
        </div>
        <div class="catalog-footer">
          <div class="price-group">
            <span class="price-value">${formatInr(p.priceInr)}</span>
            <span class="price-note">One-time · PDF</span>
          </div>
          <a href="/p/${escapeHtml(p.slug)}" class="btn btn-dark btn-sm">View &amp; Buy</a>
        </div>
      </div>
    </article>`
    )
    .join('');

  const tableRowsHtml = products
    .map(
      (p) => `
    <tr>
      <td><a href="/p/${escapeHtml(p.slug)}" class="table-title-link">${escapeHtml(p.shortTitle)}</a></td>
      <td>${escapeHtml(p.category)}</td>
      <td class="num">${escapeHtml(p.yearRange)}</td>
      <td class="num">${escapeHtml(p.pages)}</td>
      <td class="num">${escapeHtml(p.sizeLabel)}</td>
      <td>${escapeHtml(p.questionCount)}</td>
      <td class="num price-cell">${formatInr(p.priceInr)}</td>
      <td class="action-cell"><a href="/p/${escapeHtml(p.slug)}" class="text-link">Open →</a></td>
    </tr>`
    )
    .join('');

  let modeBanner = '';
  if (gatewayMode === 'demo') {
    modeBanner = `<div class="notice-bar">
        <span><strong>Preview Mode:</strong> Running with <code>ALLOW_DEMO_MODE=true</code>. You can preview every page and test checkout &amp; PDF downloads locally; add your Razorpay keys in <code>.env</code> for live payments.</span>
      </div>`;
  } else if (gatewayMode === 'unconfigured') {
    modeBanner = `<div class="notice-bar">
        <span><strong>Gateway Setup Pending:</strong> Razorpay keys are not configured in <code>.env</code>. Checkout is safely disabled until <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> are set.</span>
      </div>`;
  }

  const bodyHtml = `
  <section class="store-header-band">
    <div class="container">
      ${modeBanner}
      <div class="store-hero-card">
        <div class="store-hero-main">
          <span class="eyebrow">OFFICIAL IIT MADRAS GATE 2027 SYLLABUS ALIGNED</span>
          <h1>${escapeHtml(site.brandName)} — GATE CSE 2027 Study Resources</h1>
          <p class="store-lead">${escapeHtml(site.storeSubtitle)}. Organized by historical topic yield and modern CBT mark distribution so preparation tracks what is actually tested.</p>
        </div>
        <dl class="store-stats" aria-label="Catalog summary">
          <div class="stat-box">
            <dt>Catalog</dt>
            <dd>${products.length} PDFs</dd>
          </div>
          <div class="stat-box">
            <dt>Total Pages</dt>
            <dd>${totalPages.toLocaleString('en-IN')}</dd>
          </div>
          <div class="stat-box">
            <dt>Pricing (INR)</dt>
            <dd>${formatInr(minPrice)} – ${formatInr(maxPrice)}</dd>
          </div>
          <div class="stat-box">
            <dt>Checkout</dt>
            <dd>Razorpay INR</dd>
          </div>
        </dl>
      </div>
    </div>
  </section>

  <section class="section-block">
    <div class="container">
      <div class="section-head">
        <h2>Available Reference PDFs</h2>
        <span class="section-sub">Select any volume to view full subject coverage, breakdown tables, and instant checkout.</span>
      </div>
      <div class="catalog-grid">
        ${cardsHtml}
      </div>
    </div>
  </section>

  <section class="section-block section-tight-top">
    <div class="container">
      <div class="card">
        <div class="card-head">
          <h2>Volume Specifications &amp; Pricing Comparison</h2>
          <p>Side-by-side summary of all four downloadable PDFs in the catalog.</p>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Resource</th>
                <th>Section</th>
                <th class="num">Years</th>
                <th class="num">Pages</th>
                <th class="num">Size</th>
                <th>Questions / Scope</th>
                <th class="num">Price</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${tableRowsHtml}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </section>`;

  return renderLayout({
    title: site.storeTitle,
    description: site.storeSubtitle,
    site,
    bodyHtml,
    activeNav: 'catalog'
  });
}

/**
 * Renders an individual product page modeled on the PDFCart layout.
 * @param {{ site: object, product: object, related: Array<object>, gatewayMode: 'razorpay'|'demo'|'unconfigured', razorpayKeyId: string }} data
 * @returns {string}
 */
function renderProductPage({ site, product, related, gatewayMode, razorpayKeyId }) {
  const badgesHtml = (product.badges || [])
    .map((b) => `<span class="meta-pill">${escapeHtml(b)}</span>`)
    .join('');

  const howBuiltHtml = (product.howBuilt || [])
    .map((line) => `<li>${escapeHtml(line)}</li>`)
    .join('');

  const whatsInsideHtml = (product.whatsInside || [])
    .map((line) => `<li>${escapeHtml(line)}</li>`)
    .join('');

  const tableHeadersHtml = (product.tableHeaders || [])
    .map((h, i) => `<th class="${i > 0 && i < product.tableHeaders.length ? 'num' : ''}">${escapeHtml(h)}</th>`)
    .join('');

  const tableRowsHtml = (product.tableRows || [])
    .map(
      (row) => `
      <tr>
        ${row
          .map((cell, i) => `<td class="${i > 0 ? 'num' : ''}">${escapeHtml(cell)}</td>`)
          .join('')}
      </tr>`
    )
    .join('');

  const relatedHtml = related
    .map(
      (item) => `
    <a href="/p/${escapeHtml(item.slug)}" class="related-card">
      <div class="related-thumb-wrap">
        <img src="${escapeHtml(item.coverImage)}" alt="${escapeHtml(item.shortTitle)}" class="related-thumb" loading="lazy" />
      </div>
      <div class="related-info">
        <span class="related-seller">${escapeHtml(item.pages)} PAGES · ${escapeHtml(item.sizeLabel)}</span>
        <h3>${escapeHtml(item.title)}</h3>
        <span class="related-price">${formatInr(item.priceInr)}</span>
      </div>
    </a>`
    )
    .join('');

  const razorpayEnabled = gatewayMode === 'razorpay';
  const razorpayScript = razorpayEnabled
    ? '<script src="https://checkout.razorpay.com/v1/checkout.js"></script>'
    : '';

  let modeNoticeHtml = '';
  if (gatewayMode === 'demo') {
    modeNoticeHtml = `<div class="sidebar-mode-note">
        <strong>Test Preview Mode:</strong> Local test checkout is enabled via <code>ALLOW_DEMO_MODE=true</code> so you can verify the complete purchase and PDF download flow.
      </div>`;
  } else if (gatewayMode === 'unconfigured') {
    modeNoticeHtml = `<div class="sidebar-mode-note">
        <strong>Checkout Unavailable:</strong> Razorpay keys are not configured on this server yet. Add <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> to activate live payments.
      </div>`;
  }

  const bodyHtml = `
  <div class="container page-wrap">
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="/">Catalog</a>
      <span aria-hidden="true">/</span>
      <span>${escapeHtml(product.shortTitle)}</span>
    </nav>

    <div class="product-layout">
      <div class="product-main">
        <div class="cover-frame">
          <img src="${escapeHtml(product.coverImage)}" alt="${escapeHtml(product.title)}" class="hero-cover-img" />
        </div>

        <div class="product-title-block">
          <span class="category-tag">${escapeHtml(product.category)}</span>
          <h1>${escapeHtml(product.title)}</h1>
          <div class="pill-row">
            ${badgesHtml}
          </div>
        </div>

        <section class="card content-card">
          <h2>About this PDF</h2>
          <p class="lead-copy">${escapeHtml(product.lead)}</p>

          <h3>How this resource is structured</h3>
          <ul class="clean-list">
            ${howBuiltHtml}
          </ul>

          <h3>What is included inside</h3>
          <ul class="clean-list">
            ${whatsInsideHtml}
          </ul>

          ${
            product.tableRows && product.tableRows.length
              ? `
          <h3>${escapeHtml(product.tableHeading || 'Subject Breakdown')}</h3>
          <div class="table-wrap compact-table-wrap">
            <table class="data-table">
              <thead><tr>${tableHeadersHtml}</tr></thead>
              <tbody>${tableRowsHtml}</tbody>
            </table>
          </div>`
              : ''
          }
        </section>

        <section class="card content-card">
          <h2>What you get</h2>
          <ul class="feature-check-list">
            <li>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
              <span>Instant verified access immediately after payment confirmation</span>
            </li>
            <li>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
              <span>Direct PDF file download to your computer, tablet, or mobile device</span>
            </li>
            <li>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
              <span>Secure INR checkout via Razorpay (UPI, Debit/Credit Card, Netbanking, Wallets)</span>
            </li>
            <li>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
              <span>Re-download anytime using your registered email and phone in My Purchases</span>
            </li>
          </ul>
        </section>

        <section class="card content-card">
          <h2>Included file</h2>
          <div class="file-row">
            <div class="file-icon" aria-hidden="true">PDF</div>
            <div class="file-info">
              <strong>${escapeHtml(product.shortTitle)}</strong>
              <span>${escapeHtml(product.fileName)} · ${escapeHtml(product.pages)} pages</span>
            </div>
            <span class="file-size-badge">${escapeHtml(product.sizeLabel)}</span>
          </div>
        </section>

        <section class="card content-card">
          <h2>Details</h2>
          <dl class="details-list">
            <div class="detail-item"><dt>Format</dt><dd>1 PDF (${escapeHtml(product.pages)} pages)</dd></div>
            <div class="detail-item"><dt>Language</dt><dd>${escapeHtml(site.language)}</dd></div>
            <div class="detail-item"><dt>Size</dt><dd>${escapeHtml(product.sizeLabel)}</dd></div>
            <div class="detail-item"><dt>Coverage</dt><dd>${escapeHtml(product.yearRange)} · ${escapeHtml(product.questionCount)}</dd></div>
            <div class="detail-item"><dt>Delivery</dt><dd>${escapeHtml(site.deliverySummary)}</dd></div>
            <div class="detail-item"><dt>Access</dt><dd>${escapeHtml(site.accessSummary)}</dd></div>
            <div class="detail-item"><dt>Published by</dt><dd>${escapeHtml(site.sellerName)}</dd></div>
            <div class="detail-item"><dt>Updated</dt><dd>${escapeHtml(product.publishedDate || site.publishedDate)}</dd></div>
          </dl>
        </section>
      </div>

      <aside class="product-sidebar">
        <div class="checkout-card" id="checkout-widget"
             data-product-slug="${escapeHtml(product.slug)}"
             data-product-title="${escapeHtml(product.shortTitle)}"
             data-base-price="${escapeHtml(product.priceInr)}"
             data-gateway-mode="${escapeHtml(gatewayMode)}"
             data-razorpay-enabled="${razorpayEnabled ? 'true' : 'false'}"
             data-razorpay-key="${escapeHtml(razorpayKeyId)}">
          <div class="checkout-eyebrow">ONE-TIME PRICE · INSTANT ACCESS</div>
          <div class="checkout-price-row">
            <div class="checkout-price-display">
              <span class="old-price is-hidden" id="old-price-display">${formatInr(product.priceInr)}</span>
              <span class="current-price" id="final-price-display">${formatInr(product.priceInr)}</span>
            </div>
            <span class="downloadable-pill">Downloadable</span>
          </div>

          ${modeNoticeHtml}

          <form id="checkout-form" novalidate>
            <div class="field-group">
              <label for="buyer-email">Email <span class="label-hint">(where your receipt &amp; access link are linked)</span></label>
              <input id="buyer-email" name="email" type="email" autocomplete="email" placeholder="you@email.com" required />
            </div>

            <div class="field-group">
              <label for="buyer-phone">Phone number</label>
              <div class="phone-input-wrap">
                <span class="phone-prefix">+91</span>
                <input id="buyer-phone" name="phone" type="tel" autocomplete="tel" placeholder="98765 43210" maxlength="15" required />
              </div>
            </div>

            <div class="field-group">
              <label for="buyer-name">Name <span class="label-hint">(optional)</span></label>
              <input id="buyer-name" name="name" type="text" autocomplete="name" placeholder="Your full name" maxlength="80" />
            </div>

            <div class="coupon-section">
              <button type="button" id="toggle-coupon-btn" class="coupon-toggle">Have a coupon code?</button>
              <div id="coupon-box" class="coupon-box is-hidden">
                <div class="coupon-input-row">
                  <input id="coupon-code" type="text" placeholder="Enter code" maxlength="24" />
                  <button type="button" id="apply-coupon-btn" class="btn btn-outline btn-sm">Apply</button>
                </div>
                <p id="coupon-feedback" class="coupon-feedback" role="status"></p>
              </div>
            </div>

            <p id="checkout-error" class="form-error is-hidden" role="alert"></p>

            <button type="submit" id="buy-now-btn" class="btn btn-dark btn-full">
              Buy now · <span id="btn-price-text">${formatInr(product.priceInr)}</span>
            </button>
          </form>

          <p class="checkout-security-note">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            <span>Secure UPI / Card / Netbanking via Razorpay · Instant access</span>
          </p>

          <div class="already-bought-row">
            Already bought this? <a href="/library" class="text-link">Open My purchases</a>
          </div>
        </div>
      </aside>
    </div>

    <section class="more-section">
      <div class="section-head">
        <h2>More from ${escapeHtml(site.brandName)}</h2>
        <a href="/" class="text-link">View all 4 resources →</a>
      </div>
      <div class="related-grid">
        ${relatedHtml}
      </div>
    </section>
  </div>

  <div id="demo-checkout-modal" class="modal-backdrop is-hidden" role="dialog" aria-modal="true" aria-labelledby="demo-modal-title">
    <div class="modal-dialog">
      <div class="modal-header">
        <div>
          <span class="modal-tag">RAZORPAY TEST CHECKOUT PREVIEW</span>
          <h3 id="demo-modal-title">${escapeHtml(site.brandName)} · INR Checkout</h3>
        </div>
        <button type="button" id="demo-modal-close" class="modal-close" aria-label="Close checkout dialog">&times;</button>
      </div>
      <div class="modal-body">
        <div class="modal-summary-row">
          <span>Item</span>
          <strong id="demo-item-name">${escapeHtml(product.shortTitle)}</strong>
        </div>
        <div class="modal-summary-row">
          <span>Order Reference</span>
          <code id="demo-order-id"></code>
        </div>
        <div class="modal-summary-row">
          <span>Buyer</span>
          <span id="demo-buyer-info"></span>
        </div>
        <div class="modal-summary-row modal-total-row">
          <span>Payable Amount</span>
          <strong id="demo-amount-display"></strong>
        </div>
        <div class="demo-methods">
          <span class="demo-methods-label">Select payment method (simulated for local preview):</span>
          <label class="method-option"><input type="radio" name="demoMethod" value="UPI" checked /> UPI (GPay / PhonePe / Paytm)</label>
          <label class="method-option"><input type="radio" name="demoMethod" value="Card" /> Debit / Credit Card</label>
          <label class="method-option"><input type="radio" name="demoMethod" value="Netbanking" /> Netbanking</label>
        </div>
        <p class="modal-disclaimer">No real money is charged in Preview Mode. Add <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> to <code>.env</code> to activate live Razorpay Checkout.</p>
      </div>
      <div class="modal-actions">
        <button type="button" id="demo-cancel-btn" class="btn btn-outline">Cancel</button>
        <button type="button" id="demo-pay-btn" class="btn btn-dark">Simulate Successful Payment</button>
      </div>
    </div>
  </div>`;

  return renderLayout({
    title: `${product.shortTitle} · ${site.brandName}`,
    description: product.summary,
    site,
    bodyHtml,
    activeNav: 'catalog',
    extraHead: razorpayScript
  });
}

/**
 * Renders the Order Receipt and Instant Download page after verified payment.
 * @param {{ site: object, order: object, product: object, downloadUrl: string }} data
 * @returns {string}
 */
function renderOrderReceiptPage({ site, order, product, downloadUrl }) {
  const paidDate = order.paidAt
    ? new Date(order.paidAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
    : 'Confirmed';

  const bodyHtml = `
  <div class="container narrow-wrap">
    <div class="card receipt-card" data-save-purchase="true"
         data-order-id="${escapeHtml(order.id)}"
         data-product-title="${escapeHtml(product.title)}"
         data-amount-inr="${escapeHtml(order.amountInr)}"
         data-download-url="${escapeHtml(downloadUrl)}">
      <div class="receipt-status-bar">
        <span class="status-badge">Payment Verified</span>
        <span class="receipt-id">Order ${escapeHtml(order.id)}</span>
      </div>
      <h1>Your PDF is ready to download</h1>
      <p class="lead-copy">Thank you for purchasing <strong>${escapeHtml(product.title)}</strong>. Save the PDF file to your device below, or access it later anytime from <a href="/library" class="text-link">My Purchases</a>.</p>

      <div class="download-box">
        <div class="file-info">
          <strong>${escapeHtml(product.fileName)}</strong>
          <span>${escapeHtml(product.pages)} pages · ${escapeHtml(product.sizeLabel)} · PDF</span>
        </div>
        <a href="${escapeHtml(downloadUrl)}" class="btn btn-dark">Download PDF (${escapeHtml(product.sizeLabel)})</a>
      </div>

      <dl class="details-list">
        <div class="detail-item"><dt>Order ID</dt><dd><code>${escapeHtml(order.id)}</code></dd></div>
        <div class="detail-item"><dt>Payment Reference</dt><dd><code>${escapeHtml(order.paymentId || 'N/A')}</code></dd></div>
        <div class="detail-item"><dt>Payment Gateway</dt><dd>${escapeHtml(order.paymentMode === 'razorpay' ? 'Razorpay (INR)' : 'Local Test Preview')}</dd></div>
        <div class="detail-item"><dt>Amount Paid</dt><dd><strong>${formatInr(order.amountInr)}</strong>${order.couponCode ? ` (Coupon: ${escapeHtml(order.couponCode)})` : ''}</dd></div>
        <div class="detail-item"><dt>Registered Email</dt><dd>${escapeHtml(order.buyerEmail)}</dd></div>
        <div class="detail-item"><dt>Registered Phone</dt><dd>+91 ${escapeHtml(order.buyerPhone)}</dd></div>
        <div class="detail-item"><dt>Timestamp (IST)</dt><dd>${escapeHtml(paidDate)}</dd></div>
      </dl>

      <div class="receipt-actions">
        <a href="/library" class="btn btn-outline">Open My Purchases</a>
        <a href="/" class="text-link">Browse all 4 PDFs →</a>
      </div>
    </div>
  </div>`;

  return renderLayout({
    title: `Order ${order.id} · ${site.brandName}`,
    description: 'Verified purchase receipt and instant PDF download.',
    site,
    bodyHtml,
    activeNav: 'library'
  });
}

/**
 * Renders the My Purchases lookup & download recovery page (/library).
 * @param {{ site: object }} data
 * @returns {string}
 */
function renderLibraryPage({ site }) {
  const bodyHtml = `
  <div class="container narrow-wrap">
    <div class="card content-card">
      <span class="eyebrow">PURCHASE RECOVERY &amp; DOWNLOADS</span>
      <h1>My Purchases</h1>
      <p class="lead-copy">Enter your registered email address together with either your 10-digit mobile number or your Order ID to retrieve fresh download links.</p>

      <form id="library-lookup-form" class="lookup-form">
        <div class="field-group">
          <label for="lookup-email">Registered email address</label>
          <input id="lookup-email" type="email" placeholder="you@email.com" required />
        </div>
        <div class="lookup-grid">
          <div class="field-group">
            <label for="lookup-phone">Mobile number</label>
            <input id="lookup-phone" type="tel" placeholder="9876543210" maxlength="15" />
          </div>
          <div class="field-group">
            <label for="lookup-order-id">Or Order ID</label>
            <input id="lookup-order-id" type="text" placeholder="e.g. ord_..." />
          </div>
        </div>
        <p id="lookup-error" class="form-error is-hidden" role="alert"></p>
        <button type="submit" class="btn btn-dark">Find My Purchases</button>
      </form>

      <div id="lookup-results" class="lookup-results"></div>
    </div>

    <div class="card content-card is-hidden" id="recent-browser-purchases">
      <h2>Recent Purchases on This Device</h2>
      <div id="recent-purchases-list" class="lookup-results"></div>
    </div>
  </div>`;

  return renderLayout({
    title: `My Purchases · ${site.brandName}`,
    description: 'Access and download your purchased GATE CSE 2027 PDFs.',
    site,
    bodyHtml,
    activeNav: 'library'
  });
}

/**
 * Renders formal legal/support pages needed for Razorpay compliance.
 * @param {{ site: object, pageKey: 'terms'|'privacy'|'refund'|'contact' }} data
 * @returns {string}
 */
function renderPolicyPage({ site, pageKey }) {
  const pages = {
    terms: {
      title: 'Terms of Use',
      nav: '',
      content: `
        <p>By purchasing and downloading digital PDFs from <strong>${escapeHtml(site.brandName)}</strong> (${escapeHtml(site.sellerName)}), you agree to the following terms:</p>
        <h3>1. Single-User Academic License</h3>
        <p>Each PDF purchase grants a non-transferable, personal, non-commercial license for your individual GATE preparation. Redistribution, public hosting, resale, or commercial sharing of the files is prohibited.</p>
        <h3>2. Digital Delivery</h3>
        <p>Products are delivered solely as downloadable PDF files immediately upon payment verification. No physical printed books are shipped.</p>
        <h3>3. Pricing &amp; Taxes</h3>
        <p>All prices are listed in Indian Rupees (INR / ₹) and reflect the exact payable amount shown at checkout.</p>`
    },
    privacy: {
      title: 'Privacy Policy',
      nav: '',
      content: `
        <p><strong>${escapeHtml(site.brandName)}</strong> collects only the minimum buyer information required to verify orders and provide re-download access.</p>
        <h3>1. Information Collected</h3>
        <p>We record your email address, 10-digit mobile number, optional name, and Razorpay payment/order identifiers strictly for issuing receipts and recovering purchased downloads under <a href="/library" class="text-link">My Purchases</a>.</p>
        <h3>2. Payment Security</h3>
        <p>Card, UPI, and netbanking details are processed directly through Razorpay's encrypted checkout interface. We never store raw card numbers, CVVs, or UPI PINs on our server.</p>
        <h3>3. Support Contact</h3>
        <p>For data removal or receipt assistance, write to <a href="mailto:${escapeHtml(site.supportEmail)}" class="text-link">${escapeHtml(site.supportEmail)}</a>.</p>`
    },
    refund: {
      title: 'Cancellation & Refund Policy',
      nav: '',
      content: `
        <p>Because our products are instant-access downloadable digital PDFs, all completed sales are generally final once the download link is issued.</p>
        <h3>Eligible Refund Cases</h3>
        <ul class="clean-list">
          <li><strong>Duplicate payment:</strong> If your account was charged twice for the same PDF order, the duplicate charge will be refunded in full.</li>
          <li><strong>Payment debited without access:</strong> If UPI/card/netbanking debited funds but the order failed to unlock, contact support with your Razorpay Payment ID for immediate manual verification or refund within 5–7 business days.</li>
          <li><strong>Corrupted file:</strong> If a file fails to open properly, we will provide a verified replacement download promptly.</li>
        </ul>`
    },
    contact: {
      title: 'Support & Contact',
      nav: 'contact',
      content: `
        <p>Need help locating an order, verifying a UPI payment, or opening a downloaded PDF?</p>
        <dl class="details-list">
          <div class="detail-item"><dt>Publisher</dt><dd>${escapeHtml(site.sellerName)}</dd></div>
          <div class="detail-item"><dt>Support Email</dt><dd><a href="mailto:${escapeHtml(site.supportEmail)}" class="text-link">${escapeHtml(site.supportEmail)}</a></dd></div>
          <div class="detail-item"><dt>Order Lookup</dt><dd><a href="/library" class="text-link">Open My Purchases</a></dd></div>
          <div class="detail-item"><dt>Response Window</dt><dd>Within 24 business hours (Mon–Sat, IST)</dd></div>
        </dl>`
    }
  };

  const doc = pages[pageKey] || pages.contact;
  const bodyHtml = `
  <div class="container narrow-wrap">
    <div class="card content-card">
      <span class="eyebrow">${escapeHtml(site.brandName)} · POLICIES &amp; SUPPORT</span>
      <h1>${escapeHtml(doc.title)}</h1>
      <div class="policy-prose">
        ${doc.content}
      </div>
    </div>
  </div>`;

  return renderLayout({
    title: `${doc.title} · ${site.brandName}`,
    description: `${doc.title} for ${site.brandName}.`,
    site,
    bodyHtml,
    activeNav: doc.nav
  });
}

/**
 * Renders a clean 404 Not Found page.
 * @param {{ site: object, message?: string }} data
 * @returns {string}
 */
function renderNotFoundPage({ site, message = 'The requested page or resource could not be found.' }) {
  const bodyHtml = `
  <div class="container narrow-wrap">
    <div class="card content-card">
      <span class="eyebrow">HTTP 404</span>
      <h1>Page not found</h1>
      <p class="lead-copy">${escapeHtml(message)}</p>
      <a href="/" class="btn btn-dark">Return to Catalog</a>
    </div>
  </div>`;

  return renderLayout({
    title: `Not Found · ${site.brandName}`,
    description: message,
    site,
    bodyHtml
  });
}

module.exports = {
  renderHomePage,
  renderProductPage,
  renderOrderReceiptPage,
  renderLibraryPage,
  renderPolicyPage,
  renderNotFoundPage,
  formatInr
};
