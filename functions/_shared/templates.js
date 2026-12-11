/**
 * HTML template rendering for Cloudflare Pages Functions.
 */

import { drawerProducts, getFeaturedCoupon, calculateCouponDiscount, resolveDownloadableProducts } from './config.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInr(amountInr) {
  return `₹${Number(amountInr).toLocaleString('en-IN')}`;
}

function renderPromoBanner(featuredCoupon) {
  if (!featuredCoupon || !featuredCoupon.active) return '';
  const code = escapeHtml(featuredCoupon.code);
  const pct = Number(featuredCoupon.discountPercent || 0);
  return `
    <div class="promo-strip" role="region" aria-label="Promotional discount offer">
      <div class="promo-strip-copy">
        <span class="promo-badge">${pct}% OFF</span>
        <span>Limited Offer: Use coupon <strong class="promo-code-inline">${code}</strong> at checkout for ${pct}% off any PDF textbook</span>
      </div>
      <button type="button" class="promo-copy-btn" data-copy-coupon="${code}" aria-label="Copy coupon code ${code}">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
        </svg>
        <span class="promo-copy-label">Copy ${code}</span>
      </button>
    </div>`;
}

function orderStorefrontProducts(products) {
  const sorted = [...products].sort((a, b) => a.priceInr - b.priceInr);
  const bundleBook = sorted.find(p => p.isBundle);
  const starterBook = sorted.find(p => p.id === 'priority-tables-blueprint');
  const topPair = [bundleBook, starterBook].filter(Boolean);
  const topPairIds = new Set(topPair.map(p => p.id));
  const remainingBooks = sorted.filter(p => !topPairIds.has(p.id));
  return { sorted, topPair, remainingBooks, orderedAll: [...topPair, ...remainingBooks] };
}

const GOOGLE_G_ICON = `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
  <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.58-5.15 3.58-8.84z"/>
  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.87-3.01c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.11A12 12 0 0 0 12 24z"/>
  <path fill="#FBBC05" d="M5.27 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.37-2.28V6.61H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.39l4-3.11z"/>
  <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4 3.11C6.22 6.87 8.87 4.76 12 4.76z"/>
</svg>`;

function renderLayout({
  title, description, site, bodyHtml, activeNav = '', extraHead = '',
  currentUser = null, googleAuthEnabled = false, currentPath = '/'
}) {
  const featuredCoupon = getFeaturedCoupon();
  const nextEncoded = encodeURIComponent(currentPath || '/');
  const loginHref = `/api/auth/google/start?next=${nextEncoded}`;
  const desktopAuthHtml = currentUser ? `
        <div class="nav-user-chip desktop-only">
          <a href="/library" class="nav-user-link" title="Signed in as ${escapeHtml(currentUser.email)}">
            <span class="user-avatar-sm">${escapeHtml(currentUser.initial)}</span>
            <span class="nav-user-name">${escapeHtml(currentUser.name)}</span>
          </a>
          <button type="button" class="nav-logout-btn js-logout-btn">Sign out</button>
        </div>` : (googleAuthEnabled ? `
        <a href="${loginHref}" class="btn-google-nav desktop-only" aria-label="Sign in with Google (Optional)">
          ${GOOGLE_G_ICON}
          <span>Sign in</span>
        </a>` : '');

  const drawerAuthHtml = currentUser ? `
        <div class="drawer-auth-card is-signed-in">
          <div class="drawer-user-row">
            <span class="user-avatar-sm">${escapeHtml(currentUser.initial)}</span>
            <div class="drawer-user-meta">
              <strong>${escapeHtml(currentUser.name)}</strong>
              <span>${escapeHtml(currentUser.email)}</span>
            </div>
          </div>
          <div class="drawer-auth-actions">
            <a href="/library" class="btn btn-primary btn-sm">My Purchases</a>
            <button type="button" class="btn btn-outline btn-sm js-logout-btn">Sign out</button>
          </div>
        </div>` : (googleAuthEnabled ? `
        <div class="drawer-auth-card">
          <div class="drawer-auth-copy">
            <strong>Access across devices (Optional)</strong>
            <span>Sign in to access your paid books from any phone or laptop.</span>
          </div>
          <a href="${loginHref}" class="btn-google btn-google-full">
            ${GOOGLE_G_ICON}
            <span>Continue with Google</span>
          </a>
        </div>` : '');

  function renderDrawerProductLink(item) {
    const deal = featuredCoupon ? calculateCouponDiscount(item.priceInr, featuredCoupon) : null;
    const href = featuredCoupon
      ? `/p/${escapeHtml(item.slug)}?coupon=${encodeURIComponent(featuredCoupon.code)}`
      : `/p/${escapeHtml(item.slug)}`;
    const priceDisplay = deal ? formatInr(deal.finalInr) : formatInr(item.priceInr);
    return `
      <a href="${href}" class="drawer-book-link">
        <span class="drawer-book-meta">
          <span class="drawer-book-name">${escapeHtml(item.shortTitle)}</span>
          ${item.driveOnly ? `<span class="drawer-book-sub">Updating Period · 3 Topics Live</span>` : ''}
        </span>
        <span class="drawer-book-price">${priceDisplay}</span>
      </a>`;
  }

  const desktopDriveLinksHtml = drawerProducts.map(item => {
    const href = featuredCoupon
      ? `/p/${escapeHtml(item.slug)}?coupon=${encodeURIComponent(featuredCoupon.code)}`
      : `/p/${escapeHtml(item.slug)}`;
    const isActive = activeNav === 'drive-notes' && currentPath.startsWith(`/p/${item.slug}`);
    return `<a href="${href}" class="nav-link ${isActive ? 'is-active' : ''}">${escapeHtml(item.navLabel || item.shortTitle)}</a>`;
  }).join('');

  const drawerNotesHtml = drawerProducts.map(renderDrawerProductLink).join('');

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <script src="/theme-init.js?v=1"></script>
  <link rel="stylesheet" href="/styles.css?v=27" />
  ${extraHead}
</head>
<body>
  <header class="topbar">
    <div class="container topbar-inner">
      <a href="/" class="brand">
        <span class="brand-mark" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
          </svg>
        </span>
        <span class="brand-text">
          <strong>${escapeHtml(site.brandName)}</strong>
          <span class="brand-sub desktop-only">GATE CSE 2027</span>
        </span>
      </a>
      <div class="topbar-actions">
        <nav class="topnav desktop-only" aria-label="Primary navigation">
          <a href="/" class="nav-link ${activeNav === 'catalog' ? 'is-active' : ''}">Catalog</a>
          ${desktopDriveLinksHtml}
          <a href="/library" class="nav-link ${activeNav === 'library' ? 'is-active' : ''}">My Purchases</a>
          <a href="/contact" class="nav-link ${activeNav === 'contact' ? 'is-active' : ''}">Support</a>
        </nav>
        <a href="/library" class="nav-pill-link mobile-only ${activeNav === 'library' ? 'is-active' : ''}">My Purchases</a>
        ${desktopAuthHtml}
        <button type="button" id="theme-toggle-btn" class="theme-toggle" aria-label="Switch to light mode" title="Toggle dark or light mode">
          <svg class="icon-sun" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="12" cy="12" r="5"/>
            <line x1="12" y1="1" x2="12" y2="3"/>
            <line x1="12" y1="21" x2="12" y2="23"/>
            <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
            <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
            <line x1="1" y1="12" x2="3" y2="12"/>
            <line x1="21" y1="12" x2="23" y2="12"/>
            <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
            <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
          </svg>
          <svg class="icon-moon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
          </svg>
          <span class="theme-label-light">Light</span>
          <span class="theme-label-dark">Dark</span>
        </button>
        <button type="button" id="drawer-open-btn" class="icon-btn drawer-trigger" aria-label="Open menu drawer" aria-expanded="false" aria-controls="nav-drawer" title="Menu &amp; Topic Notes">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <line x1="4" y1="7" x2="20" y2="7"/>
            <line x1="4" y1="12" x2="20" y2="12"/>
            <line x1="4" y1="17" x2="20" y2="17"/>
          </svg>
        </button>
      </div>
    </div>
  </header>

  <div id="nav-drawer" class="drawer-backdrop is-hidden" role="dialog" aria-modal="true" aria-label="Site navigation drawer">
    <aside class="drawer-panel">
      <div class="drawer-head">
        <a href="/" class="brand">
          <span class="brand-mark" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
            </svg>
          </span>
          <span class="brand-text">
            <strong>${escapeHtml(site.brandName)}</strong>
          </span>
        </a>
        <button type="button" id="drawer-close-btn" class="icon-btn" aria-label="Close menu">&times;</button>
      </div>

      <div class="drawer-body">
        ${drawerAuthHtml ? `
        <div class="drawer-group">
          <span class="drawer-label">Account</span>
          ${drawerAuthHtml}
        </div>` : ''}
        <div class="drawer-group">
          <span class="drawer-label">Navigate</span>
          <a href="/" class="drawer-link ${activeNav === 'catalog' ? 'is-active' : ''}">Catalog (All Textbooks)</a>
          <a href="/library" class="drawer-link ${activeNav === 'library' ? 'is-active' : ''}">My Purchases &amp; Downloads</a>
          <a href="/contact" class="drawer-link ${activeNav === 'contact' ? 'is-active' : ''}">Support &amp; Help</a>
        </div>

        ${drawerNotesHtml ? `
        <div class="drawer-group">
          <span class="drawer-label">Topic Notes · Google Drive</span>
          ${drawerNotesHtml}
        </div>` : ''}

        <div class="drawer-group">
          <span class="drawer-label">Policies</span>
          <a href="/terms" class="drawer-link drawer-link-sm">Terms of Use</a>
          <a href="/privacy" class="drawer-link drawer-link-sm">Privacy Policy</a>
          <a href="/refund-policy" class="drawer-link drawer-link-sm">Cancellation &amp; Refund Policy</a>
        </div>
      </div>

      <div class="drawer-foot">
        <span>Support: <a href="mailto:${escapeHtml(site.supportEmail)}" class="text-link">${escapeHtml(site.supportEmail)}</a></span>
      </div>
    </aside>
  </div>

  <main class="main-shell">
    ${bodyHtml}
  </main>

  <footer class="site-footer">
    <div class="container">
      <div class="footer-inner">
        <div class="footer-brand">
          <strong>${escapeHtml(site.brandName)}</strong>
          <p>${escapeHtml(site.sellerName)} · Digital study textbooks in PDF format. Secure INR payments via Razorpay.</p>
          <p class="footer-support">Support: <a href="mailto:${escapeHtml(site.supportEmail)}" class="text-link">${escapeHtml(site.supportEmail)}</a></p>
        </div>
        <div class="footer-links desktop-only">
          <a href="/">All PDFs</a>
          <a href="/library">My Purchases</a>
          <a href="/terms">Terms of Use</a>
          <a href="/privacy">Privacy Policy</a>
          <a href="/refund-policy">Refund Policy</a>
          <a href="/contact">Contact</a>
        </div>
        <div class="footer-cols mobile-only">
          <div class="footer-col">
            <span class="footer-col-title">Browse</span>
            <a href="/">All PDFs</a>
            <a href="/p/gate-cse-2027-complete-master-book${featuredCoupon ? `?coupon=${encodeURIComponent(featuredCoupon.code)}` : ''}">Complete Bundle</a>
            <a href="/p/gate-cse-2027-priority-tables-master-blueprint${featuredCoupon ? `?coupon=${encodeURIComponent(featuredCoupon.code)}` : ''}">Priority Matrix</a>
            <a href="/library">My Purchases</a>
          </div>
          <div class="footer-col">
            <span class="footer-col-title">Help &amp; Policies</span>
            <a href="/contact">Support</a>
            <a href="/terms">Terms of Use</a>
            <a href="/privacy">Privacy Policy</a>
            <a href="/refund-policy">Refund Policy</a>
          </div>
        </div>
      </div>
      <div class="footer-bottom mobile-only">
        <span>© 2026 ${escapeHtml(site.brandName)}</span>
        <span>Instant PDF Delivery · Razorpay Secure</span>
      </div>
    </div>
  </footer>

  <script src="/app.js?v=13" defer></script>
</body>
</html>`;
}

function renderCatalogBookCard(p, { featuredCoupon, extraClass = '', eager = false } = {}) {
  const deal = featuredCoupon ? calculateCouponDiscount(p.priceInr, featuredCoupon) : null;
  const buyHref = featuredCoupon
    ? `/p/${escapeHtml(p.slug)}?coupon=${encodeURIComponent(featuredCoupon.code)}`
    : `/p/${escapeHtml(p.slug)}`;

  return `
    <article class="catalog-card ${extraClass}">
      <a href="${buyHref}" class="catalog-cover-link" aria-label="Open ${escapeHtml(p.shortTitle)}">
        <div class="book-frame">
          <img src="${escapeHtml(p.coverImage)}" alt="${escapeHtml(p.title)}" class="catalog-cover" loading="${eager ? 'eager' : 'lazy'}" />
        </div>
      </a>
      <div class="catalog-body">
        <h2 class="catalog-title">
          <a href="${buyHref}">${escapeHtml(p.shortTitle)}</a>
        </h2>
        <p class="book-meta-line">${escapeHtml(p.pages)} Pages · ${escapeHtml(p.sizeLabel)}</p>
        <div class="catalog-footer">
          ${deal ? `
          <div class="price-block">
            <div class="price-main-row">
              <span class="price-value">${formatInr(deal.finalInr)}</span>
              <span class="price-mrp">${formatInr(p.priceInr)}</span>
              <span class="price-off-tag">${deal.discountPercent}% OFF</span>
            </div>
          </div>
          <a href="${buyHref}" class="btn btn-primary btn-full catalog-buy-btn">${p.isBundle ? `Get All 4 PDFs · ${formatInr(deal.finalInr)}` : `Buy · ${formatInr(deal.finalInr)}`} →</a>` : `
          <div class="price-block">
            <div class="price-main-row">
              <span class="price-value">${formatInr(p.priceInr)}</span>
              <span class="price-note">${p.isBundle ? 'All 4 PDFs' : 'PDF'}</span>
            </div>
          </div>
          <a href="${buyHref}" class="btn btn-primary btn-full catalog-buy-btn">${p.isBundle ? `Get All 4 PDFs · ${formatInr(p.priceInr)}` : `Buy · ${formatInr(p.priceInr)}`} →</a>`}
        </div>
      </div>
    </article>`;
}

export function renderHomePage({
  site, products, gatewayMode, featuredCoupon = null,
  currentUser = null, googleAuthEnabled = false, currentPath = '/'
}) {
  const { sorted: sortedProducts, topPair, remainingBooks } = orderStorefrontProducts(products);
  const singleBooks = sortedProducts.filter(p => !p.isBundle);
  const totalPages = (singleBooks.length ? singleBooks : sortedProducts).reduce((sum, p) => sum + Number(p.pages || 0), 0);
  const minPrice = sortedProducts.length ? sortedProducts[0].priceInr : 0;
  const maxPrice = sortedProducts.length ? sortedProducts[sortedProducts.length - 1].priceInr : 0;
  const dealStartPrice = featuredCoupon ? calculateCouponDiscount(minPrice, featuredCoupon).finalInr : minPrice;
  const dealEndPrice = featuredCoupon ? calculateCouponDiscount(maxPrice, featuredCoupon).finalInr : maxPrice;
  const priceRangeText = dealStartPrice === dealEndPrice ? formatInr(dealStartPrice) : `${formatInr(dealStartPrice)} – ${formatInr(dealEndPrice)}`;

  const desktopCardsHtml = sortedProducts.map((p, idx) => {
    const deal = featuredCoupon ? calculateCouponDiscount(p.priceInr, featuredCoupon) : null;
    const buyHref = featuredCoupon
      ? `/p/${escapeHtml(p.slug)}?coupon=${encodeURIComponent(featuredCoupon.code)}`
      : `/p/${escapeHtml(p.slug)}`;
    const bundleItems = p.isBundle ? resolveDownloadableProducts(p) : [];

    const priceFooterHtml = deal ? `
      <div class="price-block">
        <div class="price-main-row">
          <span class="price-value">${formatInr(deal.finalInr)}</span>
          <span class="price-mrp">${formatInr(p.priceInr)}</span>
          <span class="price-off-tag">${deal.discountPercent}% OFF</span>
        </div>
        <div class="coupon-hint-line">
          Code <code>${escapeHtml(featuredCoupon.code)}</code> · ${p.isBundle ? 'All 4 PDFs' : 'Instant PDF'}
        </div>
      </div>
      <a href="${buyHref}" class="btn btn-primary btn-full catalog-buy-btn">${p.isBundle ? `Buy Complete Bundle · ${formatInr(deal.finalInr)} →` : `Buy Now · ${formatInr(deal.finalInr)} →`}</a>` : `
      <div class="price-block">
        <div class="price-main-row">
          <span class="price-value">${formatInr(p.priceInr)}</span>
          <span class="price-note">${p.isBundle ? 'One-time · All 4 PDFs' : 'One-time · PDF'}</span>
        </div>
      </div>
      <a href="${buyHref}" class="btn btn-primary btn-full catalog-buy-btn">${p.isBundle ? `Buy Complete Bundle · ${formatInr(p.priceInr)} →` : `Buy Now · ${formatInr(p.priceInr)} →`}</a>`;

    if (p.isBundle) {
      const includedPillsHtml = bundleItems.map((sub, sIdx) =>
        `<span class="bundle-include-pill">${sIdx + 1}. ${escapeHtml(sub.shortTitle)}</span>`
      ).join('');
      return `
    <article class="catalog-card catalog-card-bundle">
      <a href="${buyHref}" class="catalog-cover-link" aria-label="Open ${escapeHtml(p.shortTitle)}">
        <div class="book-frame">
          <img src="${escapeHtml(p.coverImage)}" alt="${escapeHtml(p.title)}" class="catalog-cover" loading="lazy" />
        </div>
      </a>
      <div class="catalog-body">
        <div class="bundle-meta-top">
          <span class="category-tag">${escapeHtml(p.category)}</span>
          <span class="book-meta-line">${escapeHtml(p.pages)} Pages · ${escapeHtml(p.questionCount)} · ${escapeHtml(p.sizeLabel)}</span>
        </div>
        <h2 class="catalog-title">
          <a href="${buyHref}">${escapeHtml(p.title)}</a>
        </h2>
        <p class="bundle-summary">${escapeHtml(p.summary)}</p>
        ${includedPillsHtml ? `<div class="bundle-includes-list">${includedPillsHtml}</div>` : ''}
        <div class="catalog-footer">
          ${priceFooterHtml}
        </div>
      </div>
    </article>`;
    }

    return `
    <article class="catalog-card">
      <a href="${buyHref}" class="catalog-cover-link" aria-label="Open ${escapeHtml(p.shortTitle)}">
        <div class="book-frame">
          <img src="${escapeHtml(p.coverImage)}" alt="${escapeHtml(p.title)}" class="catalog-cover" loading="${idx < 2 ? 'eager' : 'lazy'}" />
        </div>
      </a>
      <div class="catalog-body">
        <h2 class="catalog-title">
          <a href="${buyHref}">${escapeHtml(p.shortTitle)}</a>
        </h2>
        <p class="book-meta-line">${escapeHtml(p.pages)} Pages · ${escapeHtml(p.questionCount)} · ${escapeHtml(p.sizeLabel)}</p>
        <div class="catalog-footer">
          ${priceFooterHtml}
        </div>
      </div>
    </article>`;
  }).join('');

  const topPairHtml = topPair.map(p =>
    renderCatalogBookCard(p, {
      featuredCoupon,
      eager: true
    })
  ).join('');

  const remainingHtml = remainingBooks.map((p, idx) =>
    renderCatalogBookCard(p, {
      featuredCoupon,
      extraClass: idx === remainingBooks.length - 1 && remainingBooks.length % 2 === 1 ? 'catalog-card-span-mobile' : '',
      eager: false
    })
  ).join('');

  const tableRowsHtml = sortedProducts.map(p => {
    const deal = featuredCoupon ? calculateCouponDiscount(p.priceInr, featuredCoupon) : null;
    const rowHref = featuredCoupon
      ? `/p/${escapeHtml(p.slug)}?coupon=${encodeURIComponent(featuredCoupon.code)}`
      : `/p/${escapeHtml(p.slug)}`;
    return `
    <tr>
      <td><a href="${rowHref}" class="table-title-link">${escapeHtml(p.shortTitle)}</a></td>
      <td>${escapeHtml(p.category)}</td>
      <td class="num">${escapeHtml(p.yearRange)}</td>
      <td class="num">${escapeHtml(p.pages)}</td>
      <td class="num">${escapeHtml(p.sizeLabel)}</td>
      <td>${escapeHtml(p.questionCount)}</td>
      <td class="num price-cell">${formatInr(p.priceInr)}</td>
      ${featuredCoupon ? `<td class="num deal-price-cell">${formatInr(deal.finalInr)}</td>` : ''}
      <td class="action-cell"><a href="${rowHref}" class="text-link">Buy →</a></td>
    </tr>`;
  }).join('');

  let modeBanner = '';
  if (gatewayMode === 'demo') {
    modeBanner = `<div class="notice-bar">
        <span><strong>Preview Mode:</strong> Running with <code>ALLOW_DEMO_MODE=true</code> for local checkout &amp; download verification.</span>
      </div>`;
  } else if (gatewayMode === 'unconfigured') {
    modeBanner = `<div class="notice-bar">
        <span><strong>Gateway Setup Pending:</strong> Add <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> in Cloudflare Pages Environment Variables.</span>
      </div>`;
  }

  const bodyHtml = `
  <div class="desktop-only">
    <section class="store-header-band">
      <div class="container">
        ${modeBanner}
        ${renderPromoBanner(featuredCoupon)}
        <div class="store-hero-card">
          <div class="store-hero-main">
            <span class="eyebrow">OFFICIAL IIT MADRAS GATE 2027 SYLLABUS ALIGNED</span>
            <h1>${escapeHtml(site.brandName)} — GATE CSE 2027 Textbooks</h1>
            <p class="store-lead">${escapeHtml(site.storeSubtitle)}. Arranged by exam weightage &amp; priority order for instant download.</p>
          </div>
          <dl class="store-stats" aria-label="Catalog summary">
            <div class="stat-box"><dt>Catalog</dt><dd>${singleBooks.length} PDFs + Bundle</dd></div>
            <div class="stat-box"><dt>Total Pages</dt><dd>${totalPages.toLocaleString('en-IN')}</dd></div>
            <div class="stat-box"><dt>Price Range</dt><dd>${priceRangeText}</dd></div>
            <div class="stat-box"><dt>Delivery</dt><dd>Instant PDF</dd></div>
          </dl>
        </div>
      </div>
    </section>

    <section class="section-block">
      <div class="container">
        <div class="section-head">
          <div>
            <h2>GATE CSE 2027 Textbook Series</h2>
            <span class="section-sub">Tap any textbook cover to inspect full contents or buy directly via UPI / Card.</span>
          </div>
          <span class="sort-pill">Price: Low → High</span>
        </div>
        <div class="catalog-grid">
          ${desktopCardsHtml}
        </div>
      </div>
    </section>
  </div>

  <div class="mobile-only">
    <section class="store-intro-band">
      <div class="container">
        ${modeBanner}
        <div class="store-intro-bar">
          <div class="store-intro-top">
            <div class="store-intro-main">
              <span class="eyebrow">OFFICIAL IIT MADRAS GATE 2027 SYLLABUS ALIGNED</span>
              <h1>${escapeHtml(site.brandName)} — GATE CSE 2027 Textbooks</h1>
              <p class="store-sub-line">${escapeHtml(site.storeSubtitle)}</p>
            </div>
            ${featuredCoupon ? `
            <div class="offer-chip-bar" role="region" aria-label="Promotional discount">
              <div class="offer-chip-main">
                <span class="promo-badge">${featuredCoupon.discountPercent}% OFF</span>
                <span class="offer-chip-text">Code <strong>${escapeHtml(featuredCoupon.code)}</strong></span>
              </div>
              <button type="button" class="promo-copy-btn" data-copy-coupon="${escapeHtml(featuredCoupon.code)}" aria-label="Copy coupon code ${escapeHtml(featuredCoupon.code)}">
                <span class="promo-copy-label">Copy</span>
              </button>
            </div>` : ''}
          </div>
          <div class="intro-stats-grid" aria-label="Catalog summary">
            <div class="intro-stat">
              <span class="intro-stat-label">Catalog</span>
              <strong class="intro-stat-value">${singleBooks.length} PDFs + Bundle</strong>
            </div>
            <div class="intro-stat">
              <span class="intro-stat-label">Total Pages</span>
              <strong class="intro-stat-value">${totalPages.toLocaleString('en-IN')}</strong>
            </div>
            <div class="intro-stat">
              <span class="intro-stat-label">Price Range</span>
              <strong class="intro-stat-value">${priceRangeText}</strong>
            </div>
            <div class="intro-stat">
              <span class="intro-stat-label">Delivery</span>
              <strong class="intro-stat-value">Instant PDF</strong>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="section-block section-catalog-top">
      <div class="container">
        <div class="section-head section-head-compact">
          <h2>Top Picks — Complete Pack &amp; Start Here</h2>
          <span class="sort-pill">₹99 &amp; ₹10</span>
        </div>
        <div class="books-grid-2">
          ${topPairHtml}
        </div>
      </div>
    </section>

    <section class="section-block section-catalog-subjects">
      <div class="container">
        <div class="section-head section-head-compact">
          <h2>Individual Subject PYQ Masterbooks</h2>
          <span class="sort-pill">Low → High</span>
        </div>
        <div class="books-grid-subjects">
          ${remainingHtml}
        </div>
      </div>
    </section>
  </div>

  <section class="section-block section-tight-top">
    <div class="container">
      <div class="card">
        <div class="card-head">
          <h2>Volume Specifications &amp; Pricing Comparison</h2>
          <p>All ${sortedProducts.length} downloadable editions ordered from lowest to highest price.</p>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Resource</th><th>Section</th><th class="num">Years</th><th class="num">Pages</th><th class="num">Size</th><th>Questions / Scope</th><th class="num">Price</th>${featuredCoupon ? `<th class="num">With ${escapeHtml(featuredCoupon.code)}</th>` : ''}<th></th>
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
    title: site.storeTitle, description: site.storeSubtitle, site, bodyHtml, activeNav: 'catalog',
    currentUser, googleAuthEnabled, currentPath
  });
}

export function renderProductPage({
  site, product, related, gatewayMode, razorpayKeyId, featuredCoupon = null,
  currentUser = null, googleAuthEnabled = false, currentPath = '/'
}) {
  const badgesHtml = (product.badges || []).map(b => `<span class="meta-pill">${escapeHtml(b)}</span>`).join('');
  const howBuiltHtml = (product.howBuilt || []).map(line => `<li>${escapeHtml(line)}</li>`).join('');
  const whatsInsideHtml = (product.whatsInside || []).map(line => `<li>${escapeHtml(line)}</li>`).join('');

  const tableHeadersHtml = (product.tableHeaders || []).map((h, i) =>
    `<th class="${i > 0 && i < product.tableHeaders.length ? 'num' : ''}">${escapeHtml(h)}</th>`
  ).join('');

  const tableRowsHtml = (product.tableRows || []).map(row => `
      <tr>${row.map((cell, i) => `<td class="${i > 0 ? 'num' : ''}">${escapeHtml(cell)}</td>`).join('')}</tr>`
  ).join('');

  const sortedRelated = [...related].sort((a, b) => a.priceInr - b.priceInr);
  const relatedHtml = sortedRelated.map(item => {
    const deal = featuredCoupon ? calculateCouponDiscount(item.priceInr, featuredCoupon) : null;
    const itemHref = featuredCoupon
      ? `/p/${escapeHtml(item.slug)}?coupon=${encodeURIComponent(featuredCoupon.code)}`
      : `/p/${escapeHtml(item.slug)}`;
    return `
    <a href="${itemHref}" class="related-card">
      <div class="related-thumb-wrap">
        <div class="book-frame book-frame-sm">
          <img src="${escapeHtml(item.coverImage)}" alt="${escapeHtml(item.shortTitle)}" class="related-thumb" loading="lazy" />
        </div>
      </div>
      <div class="related-info">
        <span class="related-seller">${escapeHtml(item.pages)} PAGES · ${escapeHtml(item.sizeLabel)}</span>
        <h3>${escapeHtml(item.shortTitle)}</h3>
        <div class="related-price-row">
          ${deal ? `
            <span class="related-price">${formatInr(deal.finalInr)}</span>
            <span class="price-mrp">${formatInr(item.priceInr)}</span>
            <span class="price-off-tag">${deal.discountPercent}% OFF</span>
          ` : `<span class="related-price">${formatInr(item.priceInr)}</span>`}
        </div>
      </div>
    </a>`;
  }).join('');

  const razorpayEnabled = gatewayMode === 'razorpay';
  const razorpayScript = razorpayEnabled ? '<script src="https://checkout.razorpay.com/v1/checkout.js"></script>' : '';
  const featuredDeal = featuredCoupon ? calculateCouponDiscount(product.priceInr, featuredCoupon) : null;
  const previewPages = Array.isArray(product.previewPages) ? product.previewPages : [];
  const includedFiles = resolveDownloadableProducts(product);
  const includedFilesHtml = includedFiles.map((file, idx) => `
    <div class="file-row">
      <div class="file-icon" aria-hidden="true">${includedFiles.length > 1 ? `#${idx + 1}` : 'PDF'}</div>
      <div class="file-info">
        <strong>${escapeHtml(file.shortTitle)}</strong>
        <span>${escapeHtml(file.fileName)} · ${escapeHtml(file.pages)} pages</span>
      </div>
      <span class="file-size-badge">${escapeHtml(file.sizeLabel)}</span>
    </div>`).join('');

  const previewThumbsHtml = previewPages.map((pg, idx) => `
    <button type="button" class="preview-thumb-card" data-preview-index="${idx}"
            data-preview-src="${escapeHtml(pg.src)}"
            data-preview-title="${escapeHtml(pg.title)}"
            aria-label="Preview Sample ${idx + 1}: ${escapeHtml(pg.title)}">
      <div class="preview-thumb-paper">
        <img src="${escapeHtml(pg.src)}" alt="${escapeHtml(product.shortTitle)} — ${escapeHtml(pg.title)}" loading="lazy" />
      </div>
      <div class="preview-thumb-caption">
        <span class="preview-page-badge">Sample ${idx + 1}</span>
        <strong>${escapeHtml(pg.title)}</strong>
      </div>
    </button>`).join('');

  const previewJumpPillsHtml = previewPages.map((pg, idx) => `
    <button type="button" class="preview-jump-pill ${idx === 0 ? 'is-active' : ''}" data-preview-jump="${idx}">
      Sample ${idx + 1}
    </button>`).join('');

  const qrBadgeIcon = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
    <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>
    <path d="M14 14h3v3h-3z"/><path d="M20 14v3h-3"/><path d="M14 20h7"/>
  </svg>`;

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
    ${renderPromoBanner(featuredCoupon)}
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="/">Catalog</a>
      <span aria-hidden="true">/</span>
      <span>${escapeHtml(product.shortTitle)}</span>
    </nav>
    ${product.driveOnly ? `
    <div class="drive-headline-banner" role="region" aria-label="One-time email access headline">
      <span class="drive-headline-pill">ONE-TIME PAYMENT · SAME EMAIL ACCESS</span>
      <p class="drive-headline-title">Pay one time via your email &amp; use that same email every time to access the resources.</p>
    </div>` : ''}

    <div class="product-layout">
      <div class="product-main">
        <div class="product-hero-showcase">
          <div class="cover-frame">
            ${previewPages.length ? `
            <button type="button" class="cover-preview-trigger" data-preview-index="0" aria-label="Preview ${previewPages.length} sample pages">
              <div class="book-frame book-frame-lg">
                <img src="${escapeHtml(product.coverImage)}" alt="${escapeHtml(product.title)}" class="hero-cover-img" />
              </div>
              <span class="cover-peek-note">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
                </svg>
                Click cover to preview ${previewPages.length} pages
              </span>
            </button>` : `
            <div class="book-frame book-frame-lg">
              <img src="${escapeHtml(product.coverImage)}" alt="${escapeHtml(product.title)}" class="hero-cover-img" />
            </div>`}
          </div>

          <div class="product-title-block">
            <span class="category-tag">${escapeHtml(product.category)}</span>
            <h1>${escapeHtml(product.title)}</h1>
            <p class="product-hero-summary">${escapeHtml(product.summary)}</p>
            <div class="pill-row">${badgesHtml}</div>
            ${previewPages.length ? `
            <div class="hero-action-row">
              <button type="button" id="open-preview-btn" class="btn btn-preview" data-preview-index="0">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
                  <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
                </svg>
                <span>Preview Book (${previewPages.length} Sample Pages)</span>
              </button>
            </div>` : ''}
          </div>
        </div>

        ${product.statusBanner ? `
        <section class="card content-card drive-status-card" aria-labelledby="drive-status-heading">
          <div class="drive-status-head">
            <span class="drive-status-pill">${escapeHtml(product.statusBanner.badge)}</span>
            <h2 id="drive-status-heading">${escapeHtml(product.statusBanner.heading)}</h2>
          </div>
          <p class="lead-copy">${escapeHtml(product.statusBanner.message)}</p>
          <div class="drive-topic-list">
            ${(product.statusBanner.uploadedTopics || []).map(topic => `
            <div class="drive-topic-row">
              <div class="drive-topic-name">
                <span class="drive-check-dot" aria-hidden="true">✓</span>
                <strong>${escapeHtml(topic.title)}</strong>
              </div>
              <div class="drive-topic-meta">
                <span>${escapeHtml(topic.size)}</span>
                <span class="drive-topic-badge">${escapeHtml(topic.status)}</span>
              </div>
            </div>`).join('')}
          </div>
          <p class="drive-upcoming-note"><strong>Actively Updating:</strong> ${escapeHtml(product.statusBanner.upcomingNote)}</p>
        </section>` : ''}

        ${previewPages.length ? `
        <section class="card content-card preview-showcase-card" aria-labelledby="preview-heading">
          <div class="preview-section-head">
            <div>
              <h2 id="preview-heading">Look Inside — Sample Section Pages</h2>
              <p class="preview-sub">Complete sample questions with all options &amp; official keys. Tap any page to read.</p>
            </div>
            <button type="button" class="btn btn-outline btn-sm" data-preview-index="0">Open Reader →</button>
          </div>
          <div class="preview-qr-tip">
            ${qrBadgeIcon}
            <span><strong>QR Code = Step-by-Step Solutions:</strong> Every question has a QR code at top-right — scan it to view detailed peer &amp; community solutions and explanations.</span>
          </div>
          <div class="preview-thumb-grid">
            ${previewThumbsHtml}
          </div>
        </section>` : ''}

        <section class="card content-card">
          <h2>${product.driveOnly ? 'About this Google Drive Resource' : 'About this PDF'}</h2>
          <p class="lead-copy">${escapeHtml(product.lead)}</p>
          <h3>How this resource is structured</h3>
          <ul class="clean-list">${howBuiltHtml}</ul>
          <h3>What is included inside</h3>
          <ul class="clean-list">${whatsInsideHtml}</ul>
          ${product.tableRows && product.tableRows.length ? `
          <h3>${escapeHtml(product.tableHeading || 'Subject Breakdown')}</h3>
          <div class="table-wrap compact-table-wrap">
            <table class="data-table">
              <thead><tr>${tableHeadersHtml}</tr></thead>
              <tbody>${tableRowsHtml}</tbody>
            </table>
          </div>` : ''}
        </section>

        <section class="card content-card">
          <h2>What you get</h2>
          ${product.driveOnly ? `
          <ul class="feature-check-list">
            <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg><span>Instant Google Drive folder access shared directly to your entered Gmail / Google email</span></li>
            <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg><span>Continuously updated resource — new Aptitude topic notes uploaded later unlock automatically</span></li>
            <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg><span>Secure INR checkout via Razorpay (UPI, Debit/Credit Card, Netbanking, Wallets)</span></li>
            <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg><span>Open anytime via Google Drive or re-access your Drive link from My Purchases</span></li>
          </ul>` : `
          <ul class="feature-check-list">
            <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg><span>Instant verified access immediately after payment confirmation</span></li>
            <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg><span>Direct PDF file download to your computer, tablet, or mobile device</span></li>
            <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg><span>Secure INR checkout via Razorpay (UPI, Debit/Credit Card, Netbanking, Wallets)</span></li>
            ${previewPages.length ? `<li><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg><span><strong>Scannable QR code on every question</strong> linking directly to step-by-step peer &amp; community solutions</span></li>` : ''}
            <li><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg><span>Re-download anytime using your registered email and phone in My Purchases</span></li>
          </ul>`}
        </section>

        <section class="card content-card">
          <h2>${product.driveOnly ? 'Included access' : (includedFiles.length > 1 ? `Included files (${includedFiles.length} PDFs)` : 'Included file')}</h2>
          <div class="file-list">
            ${product.driveOnly ? `
            <div class="file-row">
              <div class="file-icon" aria-hidden="true">DRIVE</div>
              <div class="file-info">
                <strong>${escapeHtml(product.shortTitle)}</strong>
                <span>${escapeHtml(product.fileName)} · 3 topics uploaded so far</span>
              </div>
              <span class="file-size-badge">Updating Period</span>
            </div>` : includedFilesHtml}
          </div>
        </section>

        <section class="card content-card">
          <h2>Details</h2>
          <dl class="details-list">
            <div class="detail-item"><dt>Format</dt><dd>${product.driveOnly ? 'Live Google Drive Folder (Updated Topic PDFs)' : `${includedFiles.length > 1 ? `${includedFiles.length} PDFs` : '1 PDF'} (${escapeHtml(product.pages)} pages)`}</dd></div>
            <div class="detail-item"><dt>Language</dt><dd>${escapeHtml(site.language)}</dd></div>
            <div class="detail-item"><dt>Size</dt><dd>${escapeHtml(product.sizeLabel)}</dd></div>
            <div class="detail-item"><dt>Coverage</dt><dd>${escapeHtml(product.yearRange)} · ${escapeHtml(product.questionCount)}</dd></div>
            <div class="detail-item"><dt>Delivery</dt><dd>${product.driveOnly ? 'Instant Google Drive access to your entered email' : escapeHtml(site.deliverySummary)}</dd></div>
            <div class="detail-item"><dt>Access</dt><dd>${product.driveOnly ? 'Ongoing updates included on your Google account' : escapeHtml(site.accessSummary)}</dd></div>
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
          <div class="checkout-eyebrow">${product.driveOnly ? 'PAY ONCE VIA EMAIL · USE SAME EMAIL EVERY TIME' : 'ONE-TIME PRICE · INSTANT ACCESS'}</div>
          <div class="checkout-product-title">${escapeHtml(product.shortTitle)}</div>
          <div class="checkout-price-row">
            <div class="checkout-price-display">
              <span class="current-price" id="final-price-display">${formatInr(product.priceInr)}</span>
              <span class="old-price is-hidden" id="old-price-display">${formatInr(product.priceInr)}</span>
              <span class="price-off-tag is-hidden" id="discount-badge-display"></span>
            </div>
            <span class="downloadable-pill">${product.driveOnly ? 'Google Drive' : 'Downloadable'}</span>
          </div>

          ${modeNoticeHtml}

          ${featuredCoupon && featuredDeal ? `
          <div class="coupon-offer-ticket" id="featured-coupon-ticket" data-coupon-code="${escapeHtml(featuredCoupon.code)}">
            <div class="ticket-left">
              <span class="ticket-badge">${featuredDeal.discountPercent}% OFF</span>
              <div class="ticket-copy">
                <strong>Coupon: ${escapeHtml(featuredCoupon.code)}</strong>
                <span>Save ${formatInr(featuredDeal.discountInr)} → Pay ${formatInr(featuredDeal.finalInr)}</span>
              </div>
            </div>
            <button type="button" id="quick-apply-coupon-btn" class="btn btn-coupon btn-sm">Apply</button>
          </div>` : ''}

          <form id="checkout-form" novalidate>
            <div class="field-group">
              <label for="buyer-email">Email <span class="label-hint">${product.bonusDriveAccess ? (product.driveOnly ? '(required for Google Drive access)' : '(PDF receipt &amp; Bonus Google Drive access)') : '(where receipt &amp; PDF link are linked)'}</span></label>
              <input id="buyer-email" name="email" type="email" autocomplete="email" placeholder="${product.bonusDriveAccess ? 'your-gmail@gmail.com' : 'you@email.com'}" value="${currentUser ? escapeHtml(currentUser.email) : ''}" required />
              ${currentUser ? `<p class="signed-in-hint">Signed in as <strong>${escapeHtml(currentUser.email)}</strong> — synced across devices</p>` : ''}
              ${product.bonusDriveAccess ? `
              <div class="email-drive-warning" role="note">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
                  <line x1="12" y1="9" x2="12" y2="13"/>
                  <line x1="12" y1="17" x2="12.01" y2="17"/>
                </svg>
                <div>
                  ${product.driveOnly
                    ? '<strong>Use your correct Google / Gmail email:</strong> Drive is in its <strong>updating period</strong> (new topics added continuously). Access is granted directly to this email after payment.'
                    : '<strong>Use your correct Google / Gmail email:</strong> Extra bonus Google Drive resources will be shared directly to this email after payment.'}
                </div>
              </div>` : ''}
            </div>
            <div class="field-group">
              <label for="buyer-phone">Phone number</label>
              <div class="phone-input-wrap">
                <span class="phone-prefix">+91</span>
                <input id="buyer-phone" name="phone" type="tel" autocomplete="tel" placeholder="98765 43210" maxlength="18" required />
              </div>
            </div>
            <div class="field-group">
              <label for="buyer-name">Name <span class="label-hint">(optional)</span></label>
              <input id="buyer-name" name="name" type="text" autocomplete="name" placeholder="Your full name" maxlength="80" />
            </div>
            <div class="coupon-section">
              <button type="button" id="toggle-coupon-btn" class="coupon-toggle">${featuredCoupon ? 'Enter another coupon code' : 'Have a coupon code?'}</button>
              <div id="coupon-box" class="coupon-box ${featuredCoupon ? 'is-hidden' : ''}">
                <div class="coupon-input-row">
                  <input id="coupon-code" type="text" placeholder="Enter code (e.g. ${escapeHtml(featuredCoupon ? featuredCoupon.code : 'GATE2027')})" maxlength="24" />
                  <button type="button" id="apply-coupon-btn" class="btn btn-outline btn-sm">Apply</button>
                </div>
              </div>
              <p id="coupon-feedback" class="coupon-feedback" role="status"></p>
            </div>
            <p id="checkout-error" class="form-error is-hidden" role="alert"></p>
            <button type="submit" id="buy-now-btn" class="btn btn-primary btn-full">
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
        <a href="/" class="text-link">View all ${related.length + 1} editions →</a>
      </div>
      <div class="related-grid">${relatedHtml}</div>
    </section>
  </div>
  ${previewPages.length ? `
  <div id="book-preview-modal" class="modal-backdrop is-hidden" role="dialog" aria-modal="true" aria-labelledby="preview-modal-title">
    <div class="preview-modal-dialog">
      <div class="preview-modal-header">
        <div class="preview-modal-heading">
          <span class="modal-tag">BOOK SAMPLE PREVIEW · ${escapeHtml(product.shortTitle)}</span>
          <h3 id="preview-modal-title">${escapeHtml(previewPages[0].title)}</h3>
          <span id="preview-modal-meta" class="preview-modal-meta">Sample 1 of ${previewPages.length}</span>
        </div>
        <div class="preview-modal-controls">
          <button type="button" id="preview-zoom-btn" class="btn btn-outline btn-sm" aria-pressed="false">Zoom In</button>
          <button type="button" id="preview-close-btn" class="modal-close" aria-label="Close preview">&times;</button>
        </div>
      </div>
      <div class="preview-qr-callout">
        ${qrBadgeIcon}
        <span><strong>See the QR code on each question?</strong> Scan it with your phone to open full step-by-step peer &amp; community solutions for that question.</span>
      </div>
      <div class="preview-stage" id="preview-stage">
        <img id="preview-stage-img" src="${escapeHtml(previewPages[0].src)}" alt="${escapeHtml(product.shortTitle)} sample page" class="preview-stage-img" />
      </div>
      <div class="preview-modal-footer">
        <div class="preview-nav-group">
          <button type="button" id="preview-prev-btn" class="btn btn-outline btn-sm">← Prev</button>
          <div class="preview-jump-row">${previewJumpPillsHtml}</div>
          <button type="button" id="preview-next-btn" class="btn btn-outline btn-sm">Next →</button>
        </div>
        <button type="button" id="preview-buy-cta" class="btn btn-primary btn-sm">
          ${product.isBundle ? `Get All 4 PDFs (${escapeHtml(product.pages)} Pages)` : `Get Full PDF (${escapeHtml(product.pages)} Pages)`} →
        </button>
      </div>
    </div>
  </div>` : ''}
  ${gatewayMode === 'demo' ? `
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
        <div class="modal-summary-row"><span>Item</span><strong id="demo-item-name">${escapeHtml(product.shortTitle)}</strong></div>
        <div class="modal-summary-row"><span>Order Reference</span><code id="demo-order-id"></code></div>
        <div class="modal-summary-row"><span>Buyer</span><span id="demo-buyer-info"></span></div>
        <div class="modal-summary-row modal-total-row"><span>Payable Amount</span><strong id="demo-amount-display"></strong></div>
        <div class="demo-methods">
          <span class="demo-methods-label">Select payment method (simulated for local preview):</span>
          <label class="method-option"><input type="radio" name="demoMethod" value="UPI" checked /> UPI (GPay / PhonePe / Paytm)</label>
          <label class="method-option"><input type="radio" name="demoMethod" value="Card" /> Debit / Credit Card</label>
          <label class="method-option"><input type="radio" name="demoMethod" value="Netbanking" /> Netbanking</label>
        </div>
        <p class="modal-disclaimer">No real money is charged in Preview Mode. Add <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> to Cloudflare Pages Environment Variables to activate live Razorpay Checkout.</p>
      </div>
      <div class="modal-actions">
        <button type="button" id="demo-cancel-btn" class="btn btn-outline">Cancel</button>
        <button type="button" id="demo-pay-btn" class="btn btn-primary">Simulate Successful Payment</button>
      </div>
    </div>
  </div>` : ''}`;

  return renderLayout({
    title: `${product.shortTitle} · ${site.brandName}`,
    description: product.summary,
    site, bodyHtml, activeNav: product.driveOnly ? 'drive-notes' : 'catalog',
    extraHead: razorpayScript,
    currentUser, googleAuthEnabled, currentPath
  });
}

function renderEmailSupportNote(site, isDriveOnly = false) {
  if (!site.supportEmail) return '';
  const email = escapeHtml(site.supportEmail);
  const subject = encodeURIComponent(`${site.brandName} — Download Assistance`);
  const mailHref = `mailto:${email}?subject=${subject}`;
  const actionLabel = isDriveOnly ? 'access your resources' : 'download your PDF';
  return `
      <div class="receipt-help-note">
        <div class="receipt-help-copy">
          <strong>Need help with your download?</strong>
          <span>If you are unable to ${actionLabel}, email us at <a href="${mailHref}" class="text-link"><strong>${email}</strong></a> with your Order ID or payment screenshot.</span>
        </div>
        <a href="${mailHref}" class="btn btn-outline btn-sm">Email Support</a>
      </div>`;
}

export function renderOrderReceiptPage({
  site, order, product, downloadUrl, downloadItems = [],
  currentUser = null, googleAuthEnabled = false, currentPath = '/'
}) {
  const paidDate = order.paidAt
    ? new Date(order.paidAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
    : 'Confirmed';
  const isDriveOnly = Boolean(product.driveOnly);
  const filesToDownload = isDriveOnly
    ? []
    : (Array.isArray(downloadItems) && downloadItems.length > 0
        ? downloadItems
        : [{
            shortTitle: product.shortTitle,
            fileName: product.fileName,
            pages: product.pages,
            sizeLabel: product.sizeLabel,
            downloadUrl
          }]);
  const isMulti = filesToDownload.length > 1;
  const downloadBoxesHtml = filesToDownload.map((item, idx) => `
      <div class="download-box">
        <div class="file-info">
          <strong>${isMulti ? `${idx + 1}. ` : ''}${escapeHtml(item.shortTitle || item.fileName)}</strong>
          <span>${escapeHtml(item.fileName)} · ${escapeHtml(item.pages)} pages · ${escapeHtml(item.sizeLabel)} · PDF</span>
        </div>
        <a href="${escapeHtml(item.downloadUrl)}" class="btn btn-primary">Download PDF (${escapeHtml(item.sizeLabel)})</a>
      </div>`).join('');

  const hasDriveBonus = Boolean(product.bonusDriveAccess && product.bonusDriveUrl);
  const driveAccess = order.driveAccess || null;
  const driveGranted = Boolean(driveAccess && driveAccess.granted);
  const bonusDriveHtml = hasDriveBonus ? `
      <div class="bonus-drive-box">
        <div class="bonus-drive-info">
          <div class="bonus-drive-head">
            <strong>${isDriveOnly ? 'General Aptitude Notes · Google Drive' : 'Bonus Resources · Google Drive'}</strong>
            <span class="bonus-drive-badge ${driveGranted ? 'is-granted' : 'is-pending'}">${driveGranted ? 'Access Granted' : 'Drive Link'}</span>
          </div>
          <p class="bonus-drive-desc">${isDriveOnly
            ? 'Drive is in its updating period — 3 Quantitative Aptitude topics are live now (Ratio &amp; Proportion, Percentage, Indices &amp; Surds) with more topics being uploaded continuously.'
            : 'Extra bonus study materials (currently updating Quantitative Aptitude notes live on Drive) — access is linked directly to your Google email.'}</p>
          <p class="bonus-drive-email">${driveGranted
            ? `Reader access automatically granted to <code>${escapeHtml(order.buyerEmail)}</code>.`
            : `Access queued for <code>${escapeHtml(order.buyerEmail)}</code>. If opening asks for permission, ensure you are signed in with this Google account or contact <a href="/contact" class="text-link">Support</a> with your Order ID.`}</p>
        </div>
        <a href="${escapeHtml(product.bonusDriveUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline">${isDriveOnly ? 'Open Aptitude Notes on Drive →' : 'Open Bonus Google Drive →'}</a>
      </div>` : '';

  const bodyHtml = `
  <div class="container narrow-wrap">
    <div class="card receipt-card" data-save-purchase="true"
         data-order-id="${escapeHtml(order.id)}"
         data-product-title="${escapeHtml(product.title)}"
         data-amount-inr="${escapeHtml(order.amountInr)}"
         data-download-url="${escapeHtml(filesToDownload[0]?.downloadUrl || downloadUrl)}"
         data-downloads="${escapeHtml(JSON.stringify(filesToDownload))}"
         data-drive-only="${isDriveOnly ? 'true' : 'false'}"
         data-bonus-drive-url="${hasDriveBonus ? escapeHtml(product.bonusDriveUrl) : ''}">
      <div class="receipt-status-bar">
        <span class="status-badge">Payment Verified</span>
        <span class="receipt-id">Order ${escapeHtml(order.id)}</span>
      </div>
      <h1>${isDriveOnly ? 'Your Google Drive access is ready' : (isMulti ? `Your ${filesToDownload.length} PDFs are ready to download` : 'Your PDF is ready to download')}</h1>
      <p class="lead-copy">${isDriveOnly
        ? `Thank you for purchasing <strong>${escapeHtml(product.title)}</strong>. Open the shared Google Drive folder below anytime using your email <code>${escapeHtml(order.buyerEmail)}</code>.`
        : `Thank you for purchasing <strong>${escapeHtml(product.title)}</strong>. Save ${isMulti ? 'all PDF files' : 'the PDF file'} to your device below, or access ${isMulti ? 'them' : 'it'} later anytime from <a href="/library" class="text-link">My Purchases</a>.`}</p>

      ${downloadBoxesHtml ? `<div class="download-list">${downloadBoxesHtml}</div>` : ''}
      ${bonusDriveHtml}
      ${renderEmailSupportNote(site, isDriveOnly)}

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
        <a href="/" class="text-link">Browse all editions →</a>
      </div>
    </div>
  </div>`;

  return renderLayout({
    title: `Order ${order.id} · ${site.brandName}`,
    description: 'Verified purchase receipt and instant PDF download.',
    site, bodyHtml, activeNav: 'library',
    currentUser, googleAuthEnabled, currentPath
  });
}

export function renderLibraryPage({
  site, accountPurchases = [],
  currentUser = null, googleAuthEnabled = false, currentPath = '/library'
}) {
  const accountRowsHtml = accountPurchases.map(item => {
    const dls = Array.isArray(item.downloads) ? item.downloads : [];
    const isBundle = dls.length > 1;
    const linksHtml = isBundle
      ? `<div class="purchase-bundle-links">
          ${dls.map((dl, idx) =>
            `<a href="${escapeHtml(dl.downloadUrl)}" class="btn btn-primary btn-sm">${idx + 1}. ${escapeHtml(dl.shortTitle || dl.fileName)}${dl.sizeLabel ? ` (${escapeHtml(dl.sizeLabel)})` : ''}</a>`
          ).join('')}
          ${item.bonusDriveUrl ? `<a href="${escapeHtml(item.bonusDriveUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">Open Bonus Google Drive Folder →</a>` : ''}
        </div>`
      : ((item.isDriveOnly || dls.length === 0) && item.bonusDriveUrl
          ? `<div><a href="${escapeHtml(item.bonusDriveUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">Open Google Drive Notes →</a></div>`
          : `<div><a href="${escapeHtml(dls[0]?.downloadUrl || item.downloadUrl)}" class="btn btn-primary btn-sm">Download PDF</a></div>`);
    return `
      <div class="purchase-result-row ${isBundle ? 'is-bundle' : ''}">
        <div>
          <strong>${escapeHtml(item.productTitle)}</strong>
          <div class="purchase-result-meta">Order: ${escapeHtml(item.orderId)} · Paid: ${formatInr(item.amountInr)}${item.sizeLabel ? ` · ${escapeHtml(item.sizeLabel)}` : ''}</div>
        </div>
        ${linksHtml}
      </div>`;
  }).join('');

  const accountSectionHtml = currentUser ? `
    <div class="card content-card account-library-card">
      <div class="account-library-head">
        <div class="drawer-user-row">
          <span class="user-avatar-sm">${escapeHtml(currentUser.initial)}</span>
          <div>
            <strong>Signed in: ${escapeHtml(currentUser.name)}</strong>
            <div class="purchase-result-meta">${escapeHtml(currentUser.email)} · Cross-device access active</div>
          </div>
        </div>
        <button type="button" class="btn btn-outline btn-sm js-logout-btn">Sign out</button>
      </div>
      <div id="account-purchases-wrap">
        ${accountPurchases.length > 0
          ? `<div class="account-list-bar">
              <span class="account-list-label">Linked Purchases (${accountPurchases.length})</span>
              <button type="button" id="clear-account-purchases-btn" class="btn btn-clear btn-sm">Clear</button>
            </div>
            <div class="lookup-results">${accountRowsHtml}</div>`
          : `<p class="lead-copy" style="margin:12px 0 0;">No paid purchases linked to <strong>${escapeHtml(currentUser.email)}</strong> shown here. Paid with a different email or cleared earlier? Use lookup below.</p>`}
      </div>
    </div>` : (googleAuthEnabled ? `
    <div class="card content-card account-library-card">
      <div class="account-library-head">
        <div>
          <span class="eyebrow">OPTIONAL · MULTI-DEVICE SYNC</span>
          <h2>Access Purchases From Any Device</h2>
          <p class="lead-copy" style="margin:4px 0 0;">Login is completely optional. Sign in with Google to unlock paid PDFs across different devices anytime, or recover orders below without logging in.</p>
        </div>
        <a href="/api/auth/google/start?next=%2Flibrary" class="btn-google">
          ${GOOGLE_G_ICON}
          <span>Continue with Google</span>
        </a>
      </div>
    </div>` : '');

  const bodyHtml = `
  <div class="container narrow-wrap">
    ${accountSectionHtml}
    <div class="card content-card">
      <span class="eyebrow">PURCHASE RECOVERY &amp; DOWNLOADS</span>
      <h1>My Purchases</h1>
      <p class="lead-copy">Enter your registered email address together with either your 10-digit mobile number or your Order ID to retrieve fresh download links (no login needed).</p>

      <form id="library-lookup-form" class="lookup-form">
        <div class="field-group">
          <label for="lookup-email">Registered email address</label>
          <input id="lookup-email" type="email" placeholder="you@email.com" value="${currentUser ? escapeHtml(currentUser.email) : ''}" required />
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
        <button type="submit" class="btn btn-primary">Find My Purchases</button>
      </form>

      <div id="lookup-results" class="lookup-results"></div>
    </div>

    <div class="card content-card is-hidden" id="recent-browser-purchases">
      <div class="library-section-head">
        <h2>Recent Purchases on This Device</h2>
        <button type="button" id="clear-recent-purchases-btn" class="btn btn-clear btn-sm">Clear</button>
      </div>
      <div id="recent-purchases-list" class="lookup-results"></div>
      ${renderEmailSupportNote(site, false)}
    </div>
    <div class="library-fallback-help">
      ${renderEmailSupportNote(site, false)}
    </div>
  </div>
  <div id="confirm-clear-modal" class="modal-backdrop is-hidden" role="dialog" aria-modal="true" aria-labelledby="confirm-clear-title">
    <div class="modal-dialog">
      <div class="modal-header">
        <div>
          <span class="modal-tag">CONFIRM CLEAR</span>
          <h3 id="confirm-clear-title">Are you sure you want to clear?</h3>
        </div>
        <button type="button" id="confirm-clear-close" class="modal-close" aria-label="Close confirmation dialog">&times;</button>
      </div>
      <div class="modal-body">
        <p id="confirm-clear-message" class="lead-copy" style="margin:0;">Are you sure you want to clear this purchase list?</p>
        <p id="confirm-clear-error" class="form-error is-hidden" style="margin-top:12px;" role="alert"></p>
      </div>
      <div class="modal-actions">
        <button type="button" id="confirm-clear-cancel" class="btn btn-outline">Cancel</button>
        <button type="button" id="confirm-clear-yes" class="btn btn-danger">Yes, Clear</button>
      </div>
    </div>
  </div>`;

  return renderLayout({
    title: `My Purchases · ${site.brandName}`,
    description: 'Access and download your purchased GATE CSE 2027 PDFs.',
    site, bodyHtml, activeNav: 'library',
    currentUser, googleAuthEnabled, currentPath
  });
}

export function renderPolicyPage({
  site, pageKey,
  currentUser = null, googleAuthEnabled = false, currentPath = '/'
}) {
  const pages = {
    terms: {
      title: 'Terms of Use', nav: '',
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
      title: 'Privacy Policy', nav: '',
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
      title: 'Cancellation & Refund Policy', nav: '',
      content: `
        <p>Because our products are instant-access downloadable digital PDFs, all completed sales are generally final once the download link is issued.</p>
        <h3>Eligible Refund Cases</h3>
        <ul class="clean-list">
          <li><strong>Duplicate payment:</strong> If your account was charged twice for the same PDF order, the duplicate charge will be refunded in full.</li>
          <li><strong>Payment debited without access:</strong> If UPI/card/netbanking debited funds but the order failed to unlock, contact support at <a href="mailto:${escapeHtml(site.supportEmail)}" class="text-link">${escapeHtml(site.supportEmail)}</a> with your Razorpay Payment ID for immediate manual verification or refund within 5–7 business days.</li>
          <li><strong>Corrupted file:</strong> If a file fails to open properly, we will provide a verified replacement download promptly.</li>
        </ul>`
    },
    contact: {
      title: 'Support & Contact', nav: 'contact',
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
      <div class="policy-prose">${doc.content}</div>
    </div>
  </div>`;

  return renderLayout({
    title: `${doc.title} · ${site.brandName}`,
    description: `${doc.title} for ${site.brandName}.`,
    site, bodyHtml, activeNav: doc.nav,
    currentUser, googleAuthEnabled, currentPath
  });
}

export function renderNotFoundPage({
  site, message = 'The requested page or resource could not be found.',
  currentUser = null, googleAuthEnabled = false, currentPath = '/'
}) {
  const bodyHtml = `
  <div class="container narrow-wrap">
    <div class="card content-card">
      <span class="eyebrow">HTTP 404</span>
      <h1>Page not found</h1>
      <p class="lead-copy">${escapeHtml(message)}</p>
      <a href="/" class="btn btn-primary">Return to Catalog</a>
    </div>
  </div>`;

  return renderLayout({
    title: `Not Found · ${site.brandName}`,
    description: message,
    site, bodyHtml,
    currentUser, googleAuthEnabled, currentPath
  });
}

export { formatInr };
