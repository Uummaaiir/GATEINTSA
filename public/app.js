(function () {
  'use strict';

  var STORAGE_KEY = 'gate_insta_purchases_v1';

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
    row.className = 'purchase-result-row';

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
    var dlLink = document.createElement('a');
    dlLink.className = 'btn btn-dark btn-sm';
    dlLink.href = item.downloadUrl;
    dlLink.textContent = 'Download PDF';
    actions.appendChild(dlLink);

    row.appendChild(info);
    row.appendChild(actions);
    return row;
  }

  // Save verified purchase on Receipt Page
  var receiptCard = document.querySelector('[data-save-purchase="true"]');
  if (receiptCard) {
    savePurchaseRecord({
      orderId: receiptCard.getAttribute('data-order-id'),
      productTitle: receiptCard.getAttribute('data-product-title'),
      amountInr: Number(receiptCard.getAttribute('data-amount-inr')),
      downloadUrl: receiptCard.getAttribute('data-download-url'),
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

    var toggleCouponBtn = document.getElementById('toggle-coupon-btn');
    var couponBox = document.getElementById('coupon-box');
    var couponInput = document.getElementById('coupon-code');
    var applyCouponBtn = document.getElementById('apply-coupon-btn');
    var couponFeedback = document.getElementById('coupon-feedback');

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
      } else {
        oldPriceEl.classList.add('is-hidden');
      }
    }

    if (toggleCouponBtn) {
      toggleCouponBtn.addEventListener('click', function () {
        couponBox.classList.toggle('is-hidden');
        if (!couponBox.classList.contains('is-hidden')) {
          couponInput.focus();
        }
      });
    }

    if (applyCouponBtn) {
      applyCouponBtn.addEventListener('click', async function () {
        var code = (couponInput.value || '').trim();
        couponFeedback.className = 'coupon-feedback';
        if (!code) {
          activeCoupon = '';
          updateDisplayedPrice(basePrice);
          couponFeedback.textContent = 'Coupon cleared.';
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
            couponFeedback.classList.add('is-err');
            couponFeedback.textContent = data.error || 'Invalid coupon code.';
            return;
          }
          activeCoupon = data.code;
          updateDisplayedPrice(data.finalInr);
          couponFeedback.classList.add('is-ok');
          couponFeedback.textContent =
            'Coupon ' + data.code + ' applied (-' + formatInr(data.discountInr) + ').';
        } catch (err) {
          couponFeedback.classList.add('is-err');
          couponFeedback.textContent = 'Could not validate coupon right now.';
        }
      });
    }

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
            name: 'GATE INSTA',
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
})();
