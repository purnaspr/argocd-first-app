'use strict';

/* ============================================================
   CloudKart Frontend — Checkout Page
   ============================================================ */

const CHECKOUT_BANKS = ['State Bank of India', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra Bank', 'Punjab National Bank'];

function paymentIcon(method) {
  if (method === 'UPI') return '📲';
  if (method === 'Credit / Debit Card') return '💳';
  if (method === 'Net Banking') return '🏦';
  return '💵';
}

function paymentDetailHtml(method) {
  if (method === 'UPI') {
    return `
      <div class="form-group">
        <label for="pay-upi">Enter your UPI ID</label>
        <input class="input" id="pay-upi" placeholder="yourname@ybl" autocomplete="off" />
      </div>
      <div class="payment-note">Demo gateway: any valid UPI ID (like <b>demo@okaxis</b>) succeeds. Use <b>fail@upi</b> to simulate a failed payment.</div>`;
  }
  if (method === 'Credit / Debit Card') {
    return `
      <div class="form-group">
        <label for="pay-card">Card Number</label>
        <input class="input" id="pay-card" placeholder="1234 5678 9012 3456" inputmode="numeric" autocomplete="off" maxlength="23" />
      </div>
      <div class="card-form-grid">
        <div class="form-group">
          <label for="pay-card-name">Name on Card</label>
          <input class="input" id="pay-card-name" placeholder="Name as on card" autocomplete="off" />
        </div>
        <div class="form-group">
          <label for="pay-card-expiry">Expiry (MM/YY)</label>
          <input class="input" id="pay-card-expiry" placeholder="MM/YY" maxlength="5" autocomplete="off" />
        </div>
      </div>
      <div class="payment-note">Demo gateway: any 12–19 digit card number succeeds. Cards ending in <b>0000</b> are declined to simulate failure.</div>`;
  }
  if (method === 'Net Banking') {
    return `
      <div class="form-group">
        <label for="pay-bank">Select your bank</label>
        <select class="select" id="pay-bank">
          <option value="">-- Choose a bank --</option>
          ${CHECKOUT_BANKS.map((b) => `<option value="${esc(b)}">${esc(b)}</option>`).join('')}
        </select>
      </div>
      <div class="payment-note">Demo gateway: selecting any bank completes the payment successfully.</div>`;
  }
  return `<div class="payment-note">Pay in cash when your order is delivered. Payment status will show as <b>Pending</b> until delivery.</div>`;
}

async function renderCheckoutPage(root) {
  setTitle('Checkout');
  clearHomeTimers();
  renderCategoryNav('');

  if (!state.token) {
    navigate('#/login?redirect=' + encodeURIComponent('/checkout'));
    return;
  }

  if (!state.checkoutPaymentMethod) state.checkoutPaymentMethod = 'UPI';
  root.innerHTML = loaderHtml('Preparing checkout...');

  let cartData;
  let addrData;
  try {
    [cartData, addrData] = await Promise.all([api('/cart'), api('/addresses')]);
  } catch (err) {
    if (err.status === 401) return;
    root.innerHTML = `
      <div class="container checkout-page">
        <div class="empty-state" style="margin-top:20px">
          <div class="empty-emoji">😕</div>
          <h3>Could not load checkout</h3>
          <p>${esc(err.message)}</p>
          <button class="btn btn-primary" data-action="reload">Retry</button>
        </div>
      </div>`;
    return;
  }

  state.cart = cartData;
  state.addresses = addrData.addresses || [];
  updateHeader();

  const items = cartData.items || [];
  if (!items.length) {
    root.innerHTML = `
      <div class="container checkout-page">
        <div class="empty-state">
          <div class="empty-emoji">🛒</div>
          <h3>Your cart is empty</h3>
          <p>Add some products to your cart before checking out.</p>
          <a class="btn btn-accent" href="#/products">Start Shopping</a>
        </div>
      </div>`;
    return;
  }

  const subtotal = items.reduce((s, i) => s + Number(i.price) * Number(i.quantity), 0);
  await validateSavedCoupon(subtotal);
  const totals = computeCartTotals(items, state.coupon);

  const addresses = state.addresses;
  let selectedAddressId = state.checkoutAddressId;
  if (!addresses.some((a) => Number(a.id) === Number(selectedAddressId))) {
    const def = addresses.find((a) => a.is_default) || addresses[0];
    selectedAddressId = def ? def.id : null;
    state.checkoutAddressId = selectedAddressId;
  }

  const method = state.checkoutPaymentMethod;

  const addressHtml = addresses.length
    ? addresses
        .map(
          (a) => `
          <label class="address-option ${Number(a.id) === Number(selectedAddressId) ? 'selected' : ''}" data-address-option="${a.id}">
            <input type="radio" name="checkout-address" value="${a.id}" ${Number(a.id) === Number(selectedAddressId) ? 'checked' : ''} />
            <div class="address-body">
              <div class="address-name">
                ${esc(a.full_name)}
                <span class="badge badge-gray">${esc(a.address_type || 'Home')}</span>
                ${a.is_default ? '<span class="badge badge-blue">Default</span>' : ''}
              </div>
              <div class="address-text">${esc([a.line1, a.line2, a.city, a.state, a.pincode].filter(Boolean).join(', '))}</div>
              <div class="address-phone">📞 ${esc(a.phone)}</div>
            </div>
          </label>`
        )
        .join('')
    : `<p style="color:#878787;font-size:13.5px;margin-bottom:12px">No saved addresses yet. Please add a delivery address to continue.</p>`;

  root.innerHTML = `
    <div class="container checkout-page">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="#/cart">Cart</a><span class="sep">›</span><span class="current">Checkout</span>
      </nav>
      <h1 class="page-title">Checkout</h1>
      <div class="page-sub">Complete your order in two quick steps</div>

      <div class="checkout-layout">
        <div>
          <section class="checkout-card">
            <div class="checkout-step-title"><span class="step-num">1</span> Delivery Address</div>
            <div id="checkout-addresses">${addressHtml}</div>
            <button type="button" class="btn btn-outline btn-sm" id="checkout-add-address-btn">+ Add New Address</button>
          </section>

          <section class="checkout-card">
            <div class="checkout-step-title"><span class="step-num">2</span> Payment Method</div>
            <div id="checkout-payment-options">
              ${PAYMENT_METHODS.map(
                (m) => `
                <label class="payment-option ${m === method ? 'selected' : ''}" data-payment-option="${esc(m)}">
                  <input type="radio" name="checkout-payment" value="${esc(m)}" ${m === method ? 'checked' : ''} />
                  <span class="payment-icon">${paymentIcon(m)}</span>
                  <span class="payment-label">${esc(m)}${m === 'Cash on Delivery' ? ' <span class="badge badge-gray">Pay at doorstep</span>' : ''}</span>
                </label>`
              ).join('')}
            </div>
            <div class="payment-detail" id="payment-detail-box">${paymentDetailHtml(method)}</div>
          </section>
        </div>

        <div class="checkout-summary">
          <div class="summary-card" style="margin-bottom:12px">
            <div class="summary-title">Order Items (${totals.count})</div>
            ${items
              .map(
                (it) => `
                <div class="summary-item">
                  <img class="summary-item-img" src="${esc(imgUrl(it.image_url))}" alt="${esc(it.name)}" onerror="this.onerror=null;this.src='${PLACEHOLDER_IMG}'" />
                  <div class="summary-item-info">
                    <strong>${esc(it.name)}</strong>
                    <span>Qty: ${it.quantity} × ${money(it.price)}</span>
                  </div>
                  <span class="summary-item-price">${money(it.price * it.quantity)}</span>
                </div>`
              )
              .join('')}
          </div>
          <div id="checkout-summary-box">
            ${cartSummaryHtml(totals, {
              showCoupon: true,
              footerHtml: `
                <div class="form-error" id="checkout-error" style="margin-bottom:8px"></div>
                <button type="button" class="btn btn-accent btn-block btn-lg place-order-btn" id="place-order-btn">Place Order • ${money(totals.total)}</button>`,
            })}
          </div>
        </div>
      </div>
    </div>`;

  // Coupon box (re-renders checkout after apply/remove)
  bindCouponBox(root, subtotal, () => renderCheckoutPage(root));

  // Address selection
  root.querySelectorAll('[data-address-option]').forEach((label) => {
    const radio = label.querySelector('input[type="radio"]');
    if (radio) {
      radio.addEventListener('change', () => {
        state.checkoutAddressId = Number(radio.value);
        root.querySelectorAll('[data-address-option]').forEach((l) => l.classList.toggle('selected', l === label));
      });
    }
  });

  const addAddressBtn = root.querySelector('#checkout-add-address-btn');
  if (addAddressBtn) {
    addAddressBtn.addEventListener('click', () => {
      openAddressModal({
        onSaved: async (saved) => {
          if (saved && saved.id) state.checkoutAddressId = saved.id;
          await renderCheckoutPage(root);
        },
      });
    });
  }

  // Payment method selection
  root.querySelectorAll('[data-payment-option]').forEach((label) => {
    const radio = label.querySelector('input[type="radio"]');
    if (radio) {
      radio.addEventListener('change', () => {
        state.checkoutPaymentMethod = radio.value;
        root.querySelectorAll('[data-payment-option]').forEach((l) => l.classList.toggle('selected', l === label));
        const detailBox = root.querySelector('#payment-detail-box');
        if (detailBox) detailBox.innerHTML = paymentDetailHtml(radio.value);
      });
    }
  });

  // Place order
  const placeBtn = root.querySelector('#place-order-btn');
  if (placeBtn) {
    placeBtn.addEventListener('click', async () => {
      const errorEl = root.querySelector('#checkout-error');
      const showError = (msg) => {
        if (errorEl) errorEl.textContent = msg;
        toast(msg, 'error');
      };
      if (errorEl) errorEl.textContent = '';
      if (!state.checkoutAddressId) return showError('Please add or select a delivery address.');
      const paymentMethod = state.checkoutPaymentMethod;

      let detail = '';
      if (paymentMethod === 'UPI') {
        detail = ((root.querySelector('#pay-upi') || {}).value || '').trim();
        if (!/^[A-Za-z0-9._-]{2,}@[A-Za-z0-9._-]{2,}$/.test(detail)) {
          return showError('Enter a valid UPI ID (example: yourname@ybl).');
        }
      } else if (paymentMethod === 'Credit / Debit Card') {
        detail = ((root.querySelector('#pay-card') || {}).value || '').replace(/[\s-]/g, '');
        if (!/^\d{12,19}$/.test(detail)) return showError('Enter a valid card number (12 to 19 digits).');
      } else if (paymentMethod === 'Net Banking') {
        detail = ((root.querySelector('#pay-bank') || {}).value || '').trim();
        if (!detail) return showError('Please select your bank.');
      }

      placeBtn.disabled = true;
      placeBtn.textContent = 'Processing payment...';
      try {
        const res = await api('/orders', {
          method: 'POST',
          body: {
            from_cart: true,
            address_id: state.checkoutAddressId,
            payment_method: paymentMethod,
            payment_detail: detail,
            coupon_code: state.coupon ? state.coupon.code : undefined,
          },
        });
        state.coupon = null;
        sessionStorage.removeItem('ck_coupon');
        await loadCart();
        toast(res.message || 'Order placed successfully!', 'success');
        navigate(`#/order/${res.order.id}?success=1`);
      } catch (err) {
        showError(err.message || 'Could not place order. Please try again.');
        placeBtn.disabled = false;
        placeBtn.textContent = 'Place Order • ' + money(totals.total);
      }
    });
  }
}
