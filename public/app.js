(function () {
  'use strict';

  var STORAGE_KEY = 'gate_insta_purchases_v1';
  var THEME_KEY = 'gate_insta_theme_v1';

  // ── Theme Toggle (Dark Default) ──
  var themeBtn = document.getElementById('theme-toggle-btn');
  function syncThemeAria(theme) {
    if (!themeBtn) return;
    themeBtn.setAttribute(
      'aria-label',
      theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
    );
  }
  syncThemeAria(document.documentElement.getAttribute('data-theme') || 'dark');

  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var current = document.documentElement.getAttribute('data-theme') || 'dark';
      var next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      syncThemeAria(next);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch (e) {}
    });
  }

  // ── Navigation Drawer ──
  var drawer = document.getElementById('nav-drawer');
  var drawerOpenBtn = document.getElementById('drawer-open-btn');
  var drawerCloseBtn = document.getElementById('drawer-close-btn');

  function openDrawer() {
    if (!drawer) return;
    drawer.classList.remove('is-hidden');
    document.body.classList.add('modal-open');
    if (drawerOpenBtn) drawerOpenBtn.setAttribute('aria-expanded', 'true');
    if (drawerCloseBtn) drawerCloseBtn.focus();
  }

  function closeDrawer() {
    if (!drawer) return;
    drawer.classList.add('is-hidden');
    document.body.classList.remove('modal-open');
    if (drawerOpenBtn) drawerOpenBtn.setAttribute('aria-expanded', 'false');
  }

  if (drawerOpenBtn && drawer) {
    drawerOpenBtn.addEventListener('click', openDrawer);
  }
  if (drawerCloseBtn && drawer) {
    drawerCloseBtn.addEventListener('click', closeDrawer);
  }
  if (drawer) {
    drawer.addEventListener('click', function (e) {
      if (e.target === drawer) closeDrawer();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !drawer.classList.contains('is-hidden')) {
        closeDrawer();
      }
    });
  }

  // ── Promo Coupon Copy Buttons ──
  function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        var temp = document.createElement('textarea');
        temp.value = text;
        temp.setAttribute('readonly', '');
        temp.style.position = 'absolute';
        temp.style.left = '-9999px';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
        resolve();
      } catch (err) {
        reject(err);
      }
    });
  }

  var copyButtons = document.querySelectorAll('[data-copy-coupon]');
  copyButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var code = btn.getAttribute('data-copy-coupon');
      if (!code) return;
      var labelEl = btn.querySelector('.promo-copy-label');
      copyTextToClipboard(code).then(function () {
        btn.classList.add('is-copied');
        if (labelEl) labelEl.textContent = 'Copied ✓';
        setTimeout(function () {
          btn.classList.remove('is-copied');
          if (labelEl) labelEl.textContent = 'Copy ' + code;
        }, 2000);
      }).catch(function () {});
    });
  });

  function formatInr(val) {
    return '₹' + Number(val).toLocaleString('en-IN');
  }

  function readSavedPurchases() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var parsed = JSON.parse(raw || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function savePurchaseRecord(item) {
    try {
      var list = readSavedPurchases().filter(function (x) {
        return x.orderId !== item.orderId;
      });
      list.unshift(item);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 20)));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  function buildPurchaseRow(item) {
    var row = document.createElement('div');
    var downloads = Array.isArray(item.downloads) && item.downloads.length > 0 ? item.downloads : null;
    row.className = downloads && downloads.length > 1 ? 'purchase-result-row is-bundle' : 'purchase-result-row';

    var info = document.createElement('div');
    var titleEl = document.createElement('strong');
    titleEl.textContent = item.productTitle || 'GATE PDF Resource';
    info.appendChild(titleEl);

    var meta = document.createElement('div');
    meta.className = 'purchase-result-meta';
    var parts = ['Order: ' + item.orderId];
    if (item.amountInr !== undefined) parts.push('Paid: ' + formatInr(item.amountInr));
    if (item.sizeLabel) parts.push(item.sizeLabel);
    meta.textContent = parts.join(' · ');
    info.appendChild(meta);

    var actions = document.createElement('div');
    if (downloads && downloads.length > 1) {
      actions.className = 'purchase-bundle-links';
        downloads.forEach(function (dl, idx) {
        var dlLink = document.createElement('a');
        dlLink.className = 'btn btn-primary btn-sm';
        dlLink.href = dl.downloadUrl;
        dlLink.textContent = (idx + 1) + '. ' + (dl.shortTitle || dl.fileName) + (dl.sizeLabel ? ' (' + dl.sizeLabel + ')' : '');
        actions.appendChild(dlLink);
      });
      if (item.bonusDriveUrl) {
        var driveLink = document.createElement('a');
        driveLink.className = 'btn btn-outline btn-sm';
        driveLink.href = item.bonusDriveUrl;
        driveLink.target = '_blank';
        driveLink.rel = 'noopener noreferrer';
        driveLink.textContent = 'Open Bonus Google Drive Folder →';
        actions.appendChild(driveLink);
      }
    } else if (item.isDriveOnly || (!downloads && item.bonusDriveUrl)) {
      var driveOnlyLink = document.createElement('a');
      driveOnlyLink.className = 'btn btn-primary btn-sm';
      driveOnlyLink.href = item.bonusDriveUrl;
      driveOnlyLink.target = '_blank';
      driveOnlyLink.rel = 'noopener noreferrer';
      driveOnlyLink.textContent = 'Open Google Drive Notes →';
      actions.appendChild(driveOnlyLink);
    } else {
      var dlLink = document.createElement('a');
      dlLink.className = 'btn btn-primary btn-sm';
      dlLink.href = (downloads && downloads[0] && downloads[0].downloadUrl) || item.downloadUrl;
      dlLink.textContent = 'Download PDF';
      actions.appendChild(dlLink);
    }

    row.appendChild(info);
    row.appendChild(actions);
    return row;
  }

  // Save verified purchase on Receipt Page
  var receiptCard = document.querySelector('[data-save-purchase="true"]');
  if (receiptCard) {
    var parsedDownloads = null;
    try {
      var rawDl = receiptCard.getAttribute('data-downloads');
      if (rawDl) parsedDownloads = JSON.parse(rawDl);
    } catch (e) {}
    savePurchaseRecord({
      orderId: receiptCard.getAttribute('data-order-id'),
      productTitle: receiptCard.getAttribute('data-product-title'),
      amountInr: Number(receiptCard.getAttribute('data-amount-inr')),
      downloadUrl: receiptCard.getAttribute('data-download-url'),
      downloads: Array.isArray(parsedDownloads) ? parsedDownloads : null,
      isDriveOnly: receiptCard.getAttribute('data-drive-only') === 'true',
      bonusDriveUrl: receiptCard.getAttribute('data-bonus-drive-url') || '',
      savedAt: new Date().toISOString()
    });
  }

  // Product Page Checkout Logic
  var widget = document.getElementById('checkout-widget');
  if (widget) {
    var productSlug = widget.getAttribute('data-product-slug');
    var basePrice = Number(widget.getAttribute('data-base-price'));
    var gatewayMode = widget.getAttribute('data-gateway-mode') || 'unconfigured';
    var razorpayEnabled = widget.getAttribute('data-razorpay-enabled') === 'true';

    var form = document.getElementById('checkout-form');
    var emailInput = document.getElementById('buyer-email');
    var phoneInput = document.getElementById('buyer-phone');
    var nameInput = document.getElementById('buyer-name');
    var errorEl = document.getElementById('checkout-error');
    var buyBtn = document.getElementById('buy-now-btn');
    var btnPriceText = document.getElementById('btn-price-text');
    var oldPriceEl = document.getElementById('old-price-display');
    var finalPriceEl = document.getElementById('final-price-display');
    var discountBadgeEl = document.getElementById('discount-badge-display');

    var toggleCouponBtn = document.getElementById('toggle-coupon-btn');
    var couponBox = document.getElementById('coupon-box');
    var couponInput = document.getElementById('coupon-code');
    var applyCouponBtn = document.getElementById('apply-coupon-btn');
    var couponFeedback = document.getElementById('coupon-feedback');
    var featuredTicket = document.getElementById('featured-coupon-ticket');
    var quickApplyBtn = document.getElementById('quick-apply-coupon-btn');

    var activeCoupon = '';
    var pendingDemoOrderId = '';

    var demoModal = document.getElementById('demo-checkout-modal');
    var demoOrderEl = document.getElementById('demo-order-id');
    var demoBuyerEl = document.getElementById('demo-buyer-info');
    var demoAmountEl = document.getElementById('demo-amount-display');
    var demoCloseBtn = document.getElementById('demo-modal-close');
    var demoCancelBtn = document.getElementById('demo-cancel-btn');
    var demoPayBtn = document.getElementById('demo-pay-btn');

    function showCheckoutError(msg) {
      if (!msg) {
        errorEl.textContent = '';
        errorEl.classList.add('is-hidden');
        return;
      }
      errorEl.textContent = msg;
      errorEl.classList.remove('is-hidden');
    }

    function updateDisplayedPrice(finalInr) {
      finalPriceEl.textContent = formatInr(finalInr);
      btnPriceText.textContent = formatInr(finalInr);
      if (finalInr < basePrice) {
        oldPriceEl.classList.remove('is-hidden');
        if (discountBadgeEl) {
          discountBadgeEl.textContent = 'Save ' + formatInr(basePrice - finalInr);
          discountBadgeEl.classList.remove('is-hidden');
        }
      } else {
        oldPriceEl.classList.add('is-hidden');
        if (discountBadgeEl) {
          discountBadgeEl.textContent = '';
          discountBadgeEl.classList.add('is-hidden');
        }
      }
    }

    function syncFeaturedTicketState() {
      if (!featuredTicket || !quickApplyBtn) return;
      var ticketCode = (featuredTicket.getAttribute('data-coupon-code') || '').toUpperCase();
      var applied = Boolean(activeCoupon && activeCoupon.toUpperCase() === ticketCode);
      featuredTicket.classList.toggle('is-applied', applied);
      quickApplyBtn.textContent = applied ? 'Remove' : 'Apply';
    }

    function clearCoupon(message) {
      activeCoupon = '';
      if (couponInput) couponInput.value = '';
      updateDisplayedPrice(basePrice);
      syncFeaturedTicketState();
      if (couponFeedback) {
        couponFeedback.className = 'coupon-feedback';
        couponFeedback.textContent = message || '';
      }
    }

    async function applyCouponCode(rawCode) {
      var code = (rawCode || '').trim();
      if (couponFeedback) couponFeedback.className = 'coupon-feedback';
      if (!code) {
        clearCoupon('Coupon cleared.');
        return;
      }
      try {
        var res = await fetch('/api/coupons/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productSlug: productSlug, couponCode: code })
        });
        var data = await res.json();
        if (!res.ok) {
          activeCoupon = '';
          updateDisplayedPrice(basePrice);
          syncFeaturedTicketState();
          if (couponFeedback) {
            couponFeedback.classList.add('is-err');
            couponFeedback.textContent = data.error || 'Invalid coupon code.';
          }
          return;
        }
        activeCoupon = data.code;
        if (couponInput) couponInput.value = data.code;
        updateDisplayedPrice(data.finalInr);
        syncFeaturedTicketState();
        if (couponFeedback) {
          couponFeedback.classList.add('is-ok');
          couponFeedback.textContent =
            'Coupon ' + data.code + ' applied (-' + formatInr(data.discountInr) + ').';
        }
      } catch (err) {
        if (couponFeedback) {
          couponFeedback.classList.add('is-err');
          couponFeedback.textContent = 'Could not validate coupon right now.';
        }
      }
    }

    if (toggleCouponBtn && couponBox) {
      toggleCouponBtn.addEventListener('click', function () {
        couponBox.classList.toggle('is-hidden');
        if (!couponBox.classList.contains('is-hidden') && couponInput) {
          couponInput.focus();
        }
      });
    }

    if (quickApplyBtn && featuredTicket) {
      quickApplyBtn.addEventListener('click', function () {
        var ticketCode = (featuredTicket.getAttribute('data-coupon-code') || '').trim();
        if (activeCoupon && activeCoupon.toUpperCase() === ticketCode.toUpperCase()) {
          clearCoupon('Coupon removed.');
          return;
        }
        applyCouponCode(ticketCode);
      });
    }

    if (applyCouponBtn && couponInput) {
      applyCouponBtn.addEventListener('click', function () {
        applyCouponCode(couponInput.value);
      });
      couponInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          applyCouponCode(couponInput.value);
        }
      });
    }

    // Auto-apply coupon passed via query parameter (?coupon=GATE2027)
    try {
      var initialCoupon = new URLSearchParams(window.location.search).get('coupon');
      if (initialCoupon && initialCoupon.trim()) {
        applyCouponCode(initialCoupon.trim());
      }
    } catch (e) {}

    function closeDemoModal() {
      if (demoModal) demoModal.classList.add('is-hidden');
      pendingDemoOrderId = '';
      buyBtn.disabled = false;
    }

    if (demoCloseBtn) demoCloseBtn.addEventListener('click', closeDemoModal);
    if (demoCancelBtn) demoCancelBtn.addEventListener('click', closeDemoModal);

    if (demoPayBtn) {
      demoPayBtn.addEventListener('click', async function () {
        if (!pendingDemoOrderId) return;
        demoPayBtn.disabled = true;
        demoPayBtn.textContent = 'Verifying...';
        var selectedMethod = document.querySelector('input[name="demoMethod"]:checked');
        try {
          var res = await fetch('/api/demo-complete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              orderId: pendingDemoOrderId,
              method: selectedMethod ? selectedMethod.value : 'UPI'
            })
          });
          var data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Could not complete test payment.');
          }
          window.location.href = data.redirectUrl;
        } catch (err) {
          closeDemoModal();
          showCheckoutError(err.message);
          demoPayBtn.disabled = false;
          demoPayBtn.textContent = 'Simulate Successful Payment';
        }
      });
    }

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      showCheckoutError('');

      var email = (emailInput.value || '').trim();
      var phone = (phoneInput.value || '').trim();
      var name = (nameInput.value || '').trim();

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        showCheckoutError('Please enter a valid email address.');
        emailInput.focus();
        return;
      }

      var digits = phone.replace(/\D/g, '');
      if (digits.length < 10) {
        showCheckoutError('Please enter a valid 10-digit Indian mobile number.');
        phoneInput.focus();
        return;
      }

      buyBtn.disabled = true;
      try {
        var res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            productSlug: productSlug,
            email: email,
            phone: phone,
            name: name,
            couponCode: activeCoupon
          })
        });
        var order = await res.json();
        if (!res.ok) {
          throw new Error(order.error || 'Could not initialize order.');
        }

        if (order.mode === 'razorpay' && razorpayEnabled) {
          if (typeof window.Razorpay !== 'function') {
            throw new Error('Razorpay checkout script failed to load. Please refresh and try again.');
          }
          var rzp = new window.Razorpay({
            key: order.keyId,
            amount: order.amountPaise,
            currency: order.currency,
            name: 'Gate Saviour',
            description: order.productTitle,
            order_id: order.razorpayOrderId,
            prefill: {
              name: order.buyer.name || '',
              email: order.buyer.email,
              contact: '+91' + order.buyer.phone
            },
            theme: {
              color: '#0F172A'
            },
            modal: {
              ondismiss: function () {
                buyBtn.disabled = false;
              }
            },
            handler: async function (response) {
              try {
                var verifyRes = await fetch('/api/verify', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    razorpay_order_id: response.razorpay_order_id,
                    razorpay_payment_id: response.razorpay_payment_id,
                    razorpay_signature: response.razorpay_signature
                  })
                });
                var verifyData = await verifyRes.json();
                if (!verifyRes.ok) {
                  throw new Error(verifyData.error || 'Payment verification failed.');
                }
                window.location.href = verifyData.redirectUrl;
              } catch (err) {
                showCheckoutError(err.message);
                buyBtn.disabled = false;
              }
            }
          });
          rzp.on('payment.failed', function (failure) {
            var reason =
              (failure && failure.error && failure.error.description) ||
              'Payment was declined or cancelled.';
            showCheckoutError(reason);
            buyBtn.disabled = false;
          });
          rzp.open();
          return;
        }

        // Local Test Preview Mode (only active when ALLOW_DEMO_MODE=true)
        if (gatewayMode !== 'demo' || order.mode !== 'demo') {
          throw new Error('Payment gateway is not configured on this server yet.');
        }
        pendingDemoOrderId = order.orderId;
        demoOrderEl.textContent = order.orderId;
        demoBuyerEl.textContent = order.buyer.email + ' · +91 ' + order.buyer.phone;
        demoAmountEl.textContent = formatInr(order.amountInr);
        demoModal.classList.remove('is-hidden');
      } catch (err) {
        showCheckoutError(err.message || 'Unable to start checkout.');
        buyBtn.disabled = false;
      }
    });
  }

  // Book Sample Preview Reader Modal
  var previewModal = document.getElementById('book-preview-modal');
  if (previewModal) {
    var previewThumbCards = document.querySelectorAll('.preview-thumb-card');
    var previewPagesData = [];
    previewThumbCards.forEach(function (card) {
      previewPagesData.push({
        src: card.getAttribute('data-preview-src'),
        title: card.getAttribute('data-preview-title')
      });
    });

    var previewTitleEl = document.getElementById('preview-modal-title');
    var previewMetaEl = document.getElementById('preview-modal-meta');
    var previewImgEl = document.getElementById('preview-stage-img');
    var previewStageEl = document.getElementById('preview-stage');
    var previewZoomBtn = document.getElementById('preview-zoom-btn');
    var previewCloseBtn = document.getElementById('preview-close-btn');
    var previewPrevBtn = document.getElementById('preview-prev-btn');
    var previewNextBtn = document.getElementById('preview-next-btn');
    var previewBuyCta = document.getElementById('preview-buy-cta');
    var previewJumpPills = previewModal.querySelectorAll('[data-preview-jump]');
    var currentPreviewIdx = 0;

    function showPreviewPage(index) {
      if (previewPagesData.length === 0) return;
      var total = previewPagesData.length;
      currentPreviewIdx = ((index % total) + total) % total;
      var item = previewPagesData[currentPreviewIdx];
      if (previewImgEl) {
        previewImgEl.src = item.src;
        previewImgEl.alt = item.title + ' — Sample ' + (currentPreviewIdx + 1);
      }
      if (previewTitleEl) previewTitleEl.textContent = item.title;
      if (previewMetaEl) {
        previewMetaEl.textContent = 'Sample ' + (currentPreviewIdx + 1) + ' of ' + total;
      }
      if (previewStageEl) previewStageEl.scrollTop = 0;
      previewJumpPills.forEach(function (pill) {
        var idx = Number(pill.getAttribute('data-preview-jump'));
        pill.classList.toggle('is-active', idx === currentPreviewIdx);
      });
    }

    function openPreviewModal(index) {
      showPreviewPage(Number(index) || 0);
      previewModal.classList.remove('is-hidden');
      document.body.classList.add('modal-open');
    }

    function closePreviewModal() {
      previewModal.classList.add('is-hidden');
      document.body.classList.remove('modal-open');
      if (previewStageEl && previewZoomBtn) {
        previewStageEl.classList.remove('is-zoomed');
        previewZoomBtn.textContent = 'Zoom In';
        previewZoomBtn.setAttribute('aria-pressed', 'false');
      }
    }

    var triggers = document.querySelectorAll('[data-preview-index]');
    triggers.forEach(function (el) {
      el.addEventListener('click', function () {
        openPreviewModal(el.getAttribute('data-preview-index'));
      });
    });

    previewJumpPills.forEach(function (pill) {
      pill.addEventListener('click', function () {
        showPreviewPage(Number(pill.getAttribute('data-preview-jump')));
      });
    });

    if (previewPrevBtn) {
      previewPrevBtn.addEventListener('click', function () {
        showPreviewPage(currentPreviewIdx - 1);
      });
    }

    if (previewNextBtn) {
      previewNextBtn.addEventListener('click', function () {
        showPreviewPage(currentPreviewIdx + 1);
      });
    }

    if (previewZoomBtn && previewStageEl) {
      previewZoomBtn.addEventListener('click', function () {
        var zoomed = previewStageEl.classList.toggle('is-zoomed');
        previewZoomBtn.textContent = zoomed ? 'Fit Page' : 'Zoom In';
        previewZoomBtn.setAttribute('aria-pressed', zoomed ? 'true' : 'false');
      });
    }

    if (previewCloseBtn) previewCloseBtn.addEventListener('click', closePreviewModal);

    previewModal.addEventListener('click', function (e) {
      if (e.target === previewModal) closePreviewModal();
    });

    if (previewBuyCta) {
      previewBuyCta.addEventListener('click', function () {
        closePreviewModal();
        var checkoutBox = document.getElementById('checkout-widget');
        if (checkoutBox && typeof checkoutBox.scrollIntoView === 'function') {
          checkoutBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        var emailField = document.getElementById('buyer-email');
        if (emailField) setTimeout(function () { emailField.focus(); }, 250);
      });
    }

    document.addEventListener('keydown', function (e) {
      if (previewModal.classList.contains('is-hidden')) return;
      if (e.key === 'Escape') closePreviewModal();
      if (e.key === 'ArrowLeft') showPreviewPage(currentPreviewIdx - 1);
      if (e.key === 'ArrowRight') showPreviewPage(currentPreviewIdx + 1);
    });
  }

  // My Purchases Lookup Page Logic
  var lookupForm = document.getElementById('library-lookup-form');
  if (lookupForm) {
    var recentCard = document.getElementById('recent-browser-purchases');
    var recentList = document.getElementById('recent-purchases-list');
    var saved = readSavedPurchases();
    if (saved.length > 0 && recentCard && recentList) {
      recentCard.classList.remove('is-hidden');
      saved.forEach(function (item) {
        recentList.appendChild(buildPurchaseRow(item));
      });
    }

    var clearRecentBtn = document.getElementById('clear-recent-purchases-btn');
    var clearAccountBtn = document.getElementById('clear-account-purchases-btn');
    var accountWrap = document.getElementById('account-purchases-wrap');
    var confirmModal = document.getElementById('confirm-clear-modal');
    var confirmMsg = document.getElementById('confirm-clear-message');
    var confirmErr = document.getElementById('confirm-clear-error');
    var confirmYesBtn = document.getElementById('confirm-clear-yes');
    var confirmCancelBtn = document.getElementById('confirm-clear-cancel');
    var confirmCloseBtn = document.getElementById('confirm-clear-close');
    var pendingClearScope = '';

    function closeConfirmModal() {
      if (!confirmModal) return;
      confirmModal.classList.add('is-hidden');
      document.body.classList.remove('modal-open');
      pendingClearScope = '';
      if (confirmErr) {
        confirmErr.classList.add('is-hidden');
        confirmErr.textContent = '';
      }
      if (confirmYesBtn) {
        confirmYesBtn.disabled = false;
        confirmYesBtn.textContent = 'Yes, Clear';
      }
    }

    function openConfirmModal(scope) {
      if (!confirmModal) return;
      pendingClearScope = scope;
      if (confirmErr) {
        confirmErr.classList.add('is-hidden');
        confirmErr.textContent = '';
      }
      if (confirmYesBtn) {
        confirmYesBtn.disabled = false;
        confirmYesBtn.textContent = 'Yes, Clear';
      }
      if (confirmMsg) {
        confirmMsg.textContent = scope === 'account'
          ? 'Are you sure you want to clear the purchase list shown for your connected email? Your paid orders stay safe and can still be recovered anytime below using Email and Mobile or Order ID.'
          : 'Are you sure you want to clear recent purchases saved on this device? Your paid orders stay safe and can still be recovered anytime above using your registered email and Mobile or Order ID.';
      }
      confirmModal.classList.remove('is-hidden');
      document.body.classList.add('modal-open');
      if (confirmCancelBtn) confirmCancelBtn.focus();
    }

    if (clearRecentBtn) {
      clearRecentBtn.addEventListener('click', function () {
        openConfirmModal('recent');
      });
    }
    if (clearAccountBtn) {
      clearAccountBtn.addEventListener('click', function () {
        openConfirmModal('account');
      });
    }
    if (confirmCancelBtn) confirmCancelBtn.addEventListener('click', closeConfirmModal);
    if (confirmCloseBtn) confirmCloseBtn.addEventListener('click', closeConfirmModal);
    if (confirmModal) {
      confirmModal.addEventListener('click', function (e) {
        if (e.target === confirmModal) closeConfirmModal();
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !confirmModal.classList.contains('is-hidden')) {
          closeConfirmModal();
        }
      });
    }
    if (confirmYesBtn) {
      confirmYesBtn.addEventListener('click', async function () {
        if (!pendingClearScope) return;
        if (pendingClearScope === 'recent') {
          try {
            localStorage.removeItem(STORAGE_KEY);
          } catch (e) {}
          if (recentList) recentList.textContent = '';
          if (recentCard) recentCard.classList.add('is-hidden');
          closeConfirmModal();
          return;
        }
        if (pendingClearScope === 'account') {
          confirmYesBtn.disabled = true;
          confirmYesBtn.textContent = 'Clearing...';
          if (confirmErr) {
            confirmErr.classList.add('is-hidden');
            confirmErr.textContent = '';
          }
          try {
            var clearRes = await fetch('/api/purchases/clear-account', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: '{}'
            });
            var clearData = await clearRes.json();
            if (!clearRes.ok) {
              throw new Error(clearData.error || 'Could not clear connected email list.');
            }
            if (accountWrap) {
              accountWrap.textContent = '';
              var clearedMsg = document.createElement('p');
              clearedMsg.className = 'lead-copy';
              clearedMsg.style.margin = '12px 0 0';
              clearedMsg.textContent = 'Purchase list cleared from your connected email view. Use lookup below anytime to recover an order.';
              accountWrap.appendChild(clearedMsg);
            }
            closeConfirmModal();
          } catch (err) {
            confirmYesBtn.disabled = false;
            confirmYesBtn.textContent = 'Yes, Clear';
            if (confirmErr) {
              confirmErr.textContent = err.message || 'Unable to clear right now.';
              confirmErr.classList.remove('is-hidden');
            }
          }
        }
      });
    }

    var lookupErr = document.getElementById('lookup-error');
    var lookupResults = document.getElementById('lookup-results');

    lookupForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      lookupErr.classList.add('is-hidden');
      lookupResults.textContent = '';

      var email = (document.getElementById('lookup-email').value || '').trim();
      var phone = (document.getElementById('lookup-phone').value || '').trim();
      var orderId = (document.getElementById('lookup-order-id').value || '').trim();

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        lookupErr.textContent = 'Please enter your registered email address.';
        lookupErr.classList.remove('is-hidden');
        return;
      }
      if (!phone && !orderId) {
        lookupErr.textContent = 'Please also enter your 10-digit mobile number or your Order ID.';
        lookupErr.classList.remove('is-hidden');
        return;
      }

      try {
        var res = await fetch('/api/purchases/lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email, phone: phone, orderId: orderId })
        });
        var data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Lookup failed.');
        }
        if (!data.purchases || data.purchases.length === 0) {
          var emptyMsg = document.createElement('p');
          emptyMsg.className = 'lead-copy';
          emptyMsg.textContent = 'No verified purchases matched those details.';
          lookupResults.appendChild(emptyMsg);
          return;
        }
        data.purchases.forEach(function (p) {
          lookupResults.appendChild(buildPurchaseRow(p));
        });
      } catch (err) {
        lookupErr.textContent = err.message;
        lookupErr.classList.remove('is-hidden');
      }
    });
  }

  // Optional Account Logout Handler
  document.querySelectorAll('.js-logout-btn').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      btn.disabled = true;
      try {
        await fetch('/api/auth/logout', { method: 'POST' });
      } catch (e) {}
      window.location.reload();
    });
  });
})();
