'use strict';

/* ============================================================
   CloudKart Frontend — Cart Page (logged-in + guest) & Address form
   ============================================================ */

function addressFormHtml(addr = {}) {
  return `
    <form id="address-form" novalidate>
      <div class="form-row">
        <div class="form-group">
          <label for="addr-full-name">Full Name *</label>
          <input class="input" id="addr-full-name" name="full_name" value="${esc(addr.full_name || '')}" placeholder="Full name" required />
        </div>
        <div class="form-group">
          <label for="addr-phone">Phone Number *</label>
          <input class="input" id="addr-phone" name="phone" value="${esc(addr.phone || '')}" placeholder="10-digit mobile number" inputmode="tel" required />
        </div>
      </div>
      <div class="form-group">
        <label for="addr-line1">House No., Building, Street *</label>
        <input class="input" id="addr-line1" name="line1" value="${esc(addr.line1 || '')}" placeholder="House / flat no., building, street" required />
      </div>
      <div class="form-group">
        <label for="addr-line2">Landmark / Area (optional)</label>
        <input class="input" id="addr-line2" name="line2" value="${esc(addr.line2 || '')}" placeholder="Area, colony, landmark" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="addr-city">City *</label>
          <input class="input" id="addr-city" name="city" value="${esc(addr.city || '')}" placeholder="City" required />
        </div>
        <div class="form-group">
          <label for="addr-state">State *</label>
          <input class="input" id="addr-state" name="state" value="${esc(addr.state || '')}" placeholder="State" required />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="addr-pincode">Pincode *</label>
          <input class="input" id="addr-pincode" name="pincode" value="${esc(addr.pincode || '')}" placeholder="6-digit pincode" inputmode="numeric" maxlength="6" required />
        </div>
        <div class="form-group">
          <label for="addr-type">Address Type</label>
          <select class="select" id="addr-type" name="address_type">
            ${['Home', 'Work', 'Other'].map((t) => `<option value="${t}" ${(addr.address_type || 'Home') === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
      </div>
      <label class="checkbox-row">
        <input type="checkbox" name="is_default" ${addr.is_default ? 'checked' : ''} /> Make this my default delivery address
      </label>
      <div class="form-error" id="address-form-error"></div>
    </form>`;
}

function readAddressForm(form) {
  const fd = new FormData(form);
  return {
    full_name: String(fd.get('full_name') || '').trim(),
    phone: String(fd.get('phone') || '').trim(),
    line1: String(fd.get('line1') || '').trim(),
    line2: String(fd.get('line2') || '').trim(),
    city: String(fd.get('city') || '').trim(),
    state: String(fd.get('state') || '').trim(),
    pincode: String(fd.get('pincode') || '').trim(),
    address_type: String(fd.get('address_type') || 'Home'),
    is_default: Boolean(form.querySelector('input[name="is_default"]') && form.querySelector('input[name="is_default"]').checked),
  };
}

function openAddressModal({ address = null, onSaved = null } = {}) {
  const isEdit = Boolean(address && address.id);
  openModal({
    title: isEdit ? 'Edit Address' : 'Add New Address',
    body: addressFormHtml(address || {}),
    footer: `
      <button type="button" class="btn btn-outline-gray" data-modal-close>Cancel</button>
      <button type="button" class="btn btn-primary" id="address-save-btn">${isEdit ? 'Update Address' : 'Save Address'}</button>`,
    onMount(root) {
      const saveBtn = root.querySelector('#address-save-btn');
      const form = root.querySelector('#address-form');
      const errorEl = root.querySelector('#address-form-error');
      const submit = async () => {
        const payload = readAddressForm(form);
        if (!payload.full_name || payload.full_name.length < 2) return (errorEl.textContent = 'Please enter the full name.');
        if (!/^[0-9+\-\s]{10,15}$/.test(payload.phone)) return (errorEl.textContent = 'Please enter a valid 10-digit phone number.');
        if (!payload.line1) return (errorEl.textContent = 'Please enter the house / street address.');
        if (!payload.city) return (errorEl.textContent = 'Please enter the city.');
        if (!payload.state) return (errorEl.textContent = 'Please enter the state.');
        if (!/^\d{6}$/.test(payload.pincode)) return (errorEl.textContent = 'Please enter a valid 6-digit pincode.');
        saveBtn.disabled = true;
        try {
          const res = isEdit
            ? await api(`/addresses/${address.id}`, { method: 'PUT', body: payload })
            : await api('/addresses', { method: 'POST', body: payload });
          toast(res.message || 'Address saved', 'success');
          closeModal();
          if (typeof onSaved === 'function') await onSaved(res.address);
        } catch (err) {
          errorEl.textContent = err.message;
          saveBtn.disabled = false;
        }
      };
      saveBtn.addEventListener('click', submit);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        submit();
      });
    },
  });
}

/* ---------------------------- Cart summary card ---------------------------- */
function cartSummaryHtml(totals, opts = {}) {
  const showCoupon = opts.showCoupon !== false;
  const loggedIn = Boolean(state.token);
  const freeDelivery = totals.subtotal > 0 && totals.deliveryFee === 0;
  const remaining = Math.max(0, FREE_DELIVERY_ABOVE - (totals.subtotal - totals.couponDiscount));
  return `
    <div class="summary-card">
      <div class="summary-title">Price Details</div>
      <div class="summary-row"><span>Price (${totals.count} item${totals.count === 1 ? '' : 's'})</span><span>${money(totals.mrpTotal)}</span></div>
      <div class="summary-row"><span>Discount on MRP</span><span class="green">− ${money(totals.mrpDiscount)}</span></div>
      ${totals.couponDiscount > 0 ? `<div class="summary-row"><span>Coupon Discount ${state.coupon ? `(${esc(state.coupon.code)})` : ''}</span><span class="green">− ${money(totals.couponDiscount)}</span></div>` : ''}
      <div class="summary-row"><span>Delivery Charges</span>${freeDelivery ? '<span class="green">FREE</span>' : `<span>${money(totals.deliveryFee)}</span>`}</div>
      <div class="summary-row total"><span>Total Amount</span><span>${money(totals.total)}</span></div>
      ${
        totals.mrpDiscount + totals.couponDiscount > 0
          ? `<div class="summary-savings">🎉 You save ${money(totals.mrpDiscount + totals.couponDiscount)} on this order!</div>`
          : ''
      }
      ${
        totals.subtotal > 0 && remaining > 0
          ? `<div class="form-hint" style="margin-bottom:10px;color:#e65100;font-weight:600">Add items worth ${money(remaining)} more for FREE delivery.</div>`
          : ''
      }

      ${
        showCoupon
          ? loggedIn
            ? `<div class="coupon-box" id="coupon-box">
                <h4>Apply Coupon</h4>
                ${
                  state.coupon
                    ? `<div class="coupon-applied">
                        <span>✓ ${esc(state.coupon.code)} applied (− ${money(totals.couponDiscount)})</span>
                        <button type="button" class="link-btn link-danger" id="coupon-remove-btn">Remove</button>
                      </div>`
                    : `<div class="coupon-form">
                        <input class="input" id="coupon-input" placeholder="Enter coupon code" autocomplete="off" />
                        <button type="button" class="btn btn-outline btn-sm" id="coupon-apply-btn">Apply</button>
                      </div>`
                }
                <div class="coupon-chips" id="coupon-chips"></div>
              </div>`
            : `<div class="coupon-box">
                <h4>Coupons</h4>
                <p style="font-size:12.5px;color:#878787">Login to apply coupons like WELCOME10, FLAT500 and MEGA20.</p>
              </div>`
          : ''
      }

      ${opts.footerHtml || ''}
      <div class="secure-note">🔒 Safe and secure payments</div>
    </div>`;
}

async function bindCouponBox(root, subtotal, onChanged) {
  const applyBtn = root.querySelector('#coupon-apply-btn');
  const removeBtn = root.querySelector('#coupon-remove-btn');
  const chipsWrap = root.querySelector('#coupon-chips');

  const applyCode = async (code) => {
    const trimmed = String(code || '').trim().toUpperCase();
    if (!trimmed) {
      toast('Please enter a coupon code', 'error');
      return;
    }
    if (applyBtn) applyBtn.disabled = true;
    try {
      const res = await api('/coupons/validate', { method: 'POST', body: { code: trimmed, subtotal } });
      state.coupon = { code: res.code, discount: res.discount, description: res.description };
      sessionStorage.setItem('ck_coupon', JSON.stringify(state.coupon));
      toast(`${res.code} applied — you saved ${money(res.discount)}!`, 'success');
      await onChanged();
    } catch (err) {
      if (applyBtn) applyBtn.disabled = false;
      toast(err.message, 'error');
    }
  };

  if (applyBtn) {
    applyBtn.addEventListener('click', () => {
      const input = root.querySelector('#coupon-input');
      applyCode(input ? input.value : '');
    });
  }
  const couponInput = root.querySelector('#coupon-input');
  if (couponInput) {
    couponInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyCode(couponInput.value);
      }
    });
  }
  if (removeBtn) {
    removeBtn.addEventListener('click', async () => {
      state.coupon = null;
      sessionStorage.removeItem('ck_coupon');
      toast('Coupon removed', 'info');
      await onChanged();
    });
  }

  if (chipsWrap && !state.coupon) {
    try {
      const data = await api('/coupons');
      const coupons = data.coupons || [];
      if (coupons.length) {
        chipsWrap.innerHTML = coupons
          .map(
            (c) =>
              `<button type="button" class="coupon-chip" data-coupon-code="${esc(c.code)}" title="${esc(c.description || '')}">${esc(c.code)}</button>`
          )
          .join('');
        chipsWrap.querySelectorAll('[data-coupon-code]').forEach((chip) => {
          chip.addEventListener('click', () => {
            const input = root.querySelector('#coupon-input');
            if (input) input.value = chip.getAttribute('data-coupon-code');
            applyCode(chip.getAttribute('data-coupon-code'));
          });
        });
      }
    } catch (err) {
      /* ignore coupon list errors */
    }
  }
}

/* ---------------------------- Cart Page ---------------------------- */
async function renderCartPage(root) {
  setTitle('Shopping Cart');
  clearHomeTimers();
  renderCategoryNav('');

  if (!state.token) {
    await renderGuestCartPage(root);
    return;
  }

  root.innerHTML = loaderHtml('Loading your cart...');
  await loadCart();
  const items = state.cart.items || [];

  if (!items.length) {
    if (state.coupon) {
      state.coupon = null;
      sessionStorage.removeItem('ck_coupon');
    }
    root.innerHTML = `
      <div class="container cart-page">
        <div class="empty-state">
          <div class="empty-emoji">🛒</div>
          <h3>Your cart is empty!</h3>
          <p>Looks like you haven't added anything to your cart yet.</p>
          <a class="btn btn-accent" href="#/products">Start Shopping</a>
        </div>
      </div>`;
    return;
  }

  const subtotal = items.reduce((s, i) => s + Number(i.price) * Number(i.quantity), 0);
  await validateSavedCoupon(subtotal);
  const totals = computeCartTotals(items, state.coupon);

  root.innerHTML = `
    <div class="container cart-page">
      <h1 class="page-title">Shopping Cart</h1>
      <div class="page-sub">${totals.count} item${totals.count === 1 ? '' : 's'} in your cart</div>
      <div class="cart-layout">
        <div class="cart-items">
          ${items
            .map((it) => {
              const pct = discountPct(it.price, it.original_price);
              const atMax = Number(it.quantity) >= Number(it.stock);
              return `
                <div class="cart-item" data-cart-item="${it.cart_item_id}">
                  <a class="cart-item-img" href="#/product/${it.product_id}">
                    <img src="${esc(imgUrl(it.image_url))}" alt="${esc(it.name)}" onerror="this.onerror=null;this.src='${PLACEHOLDER_IMG}'" />
                  </a>
                  <div class="cart-item-info">
                    <div class="product-brand">${esc(it.brand || '')}</div>
                    <a class="cart-item-name" href="#/product/${it.product_id}">${esc(it.name)}</a>
                    <div class="cart-item-meta">${esc(it.category || '')} • ${ratingPill(it.rating)}</div>
                    <div class="cart-item-price-row">
                      <span class="price">${money(it.price)}</span>
                      ${it.original_price > it.price ? `<span class="mrp">${money(it.original_price)}</span><span class="off">${pct}% off</span>` : ''}
                    </div>
                    <div class="cart-item-controls">
                      <div class="qty-stepper">
                        <button type="button" data-cart-dec ${Number(it.quantity) <= 1 ? 'disabled' : ''} aria-label="Decrease quantity">−</button>
                        <span>${it.quantity}</span>
                        <button type="button" data-cart-inc ${atMax ? 'disabled' : ''} aria-label="Increase quantity">+</button>
                      </div>
                      <button type="button" class="cart-link-btn" data-cart-save>Save for Later</button>
                      <button type="button" class="cart-link-btn danger" data-cart-remove>Remove</button>
                    </div>
                    ${atMax ? `<div class="cart-stock-warn">Only ${it.stock} unit${it.stock === 1 ? '' : 's'} available</div>` : ''}
                  </div>
                </div>`;
            })
            .join('')}
          <div style="display:flex;justify-content:flex-end;margin-top:6px">
            <a class="btn btn-outline-gray" href="#/products">← Continue Shopping</a>
          </div>
        </div>
        <div class="cart-summary" id="cart-summary">
          ${cartSummaryHtml(totals, {
            footerHtml: `<button type="button" class="btn btn-accent btn-block btn-lg place-order-btn" id="cart-checkout-btn">Place Order →</button>`,
          })}
        </div>
      </div>
    </div>`;

  bindCouponBox(root, subtotal, () => renderCartPage(root));

  root.querySelectorAll('[data-cart-item]').forEach((row) => {
    const itemId = row.getAttribute('data-cart-item');
    const item = items.find((i) => String(i.cart_item_id) === String(itemId));
    if (!item) return;
    const act = async (fn) => {
      try {
        await fn();
        await renderCartPage(root);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
    const dec = row.querySelector('[data-cart-dec]');
    const inc = row.querySelector('[data-cart-inc]');
    const remove = row.querySelector('[data-cart-remove]');
    const save = row.querySelector('[data-cart-save]');
    if (dec) dec.addEventListener('click', () => act(() => updateCartItem(item.cart_item_id, Number(item.quantity) - 1)));
    if (inc) inc.addEventListener('click', () => act(() => updateCartItem(item.cart_item_id, Number(item.quantity) + 1)));
    if (remove)
      remove.addEventListener('click', () =>
        act(async () => {
          await removeCartItem(item.cart_item_id);
          toast('Removed from cart', 'info');
        })
      );
    if (save)
      save.addEventListener('click', () =>
        act(async () => {
          if (!isWished(item.product_id)) {
            await api('/wishlist', { method: 'POST', body: { product_id: item.product_id } });
            await loadWishlist();
          }
          await removeCartItem(item.cart_item_id);
          toast('Moved to wishlist', 'success');
        })
      );
  });

  const checkoutBtn = root.querySelector('#cart-checkout-btn');
  if (checkoutBtn) checkoutBtn.addEventListener('click', () => navigate('#/checkout'));
}

/* ---------------------------- Guest Cart ---------------------------- */
async function fetchGuestCartItems() {
  const entries = getGuestCart();
  if (!entries.length) return [];
  const results = await Promise.all(
    entries.map(async (entry) => {
      try {
        const data = await api('/products/' + entry.product_id);
        const p = data.product;
        return {
          product_id: p.id,
          quantity: Math.min(entry.quantity, Math.max(1, p.stock)),
          name: p.name,
          brand: p.brand,
          price: p.price,
          original_price: p.original_price,
          image_url: p.image_url,
          stock: p.stock,
          rating: p.rating,
          category: p.category,
        };
      } catch (err) {
        return null;
      }
    })
  );
  return results.filter(Boolean);
}

async function renderGuestCartPage(root) {
  root.innerHTML = loaderHtml('Loading your cart...');
  const items = await fetchGuestCartItems();

  if (!items.length) {
    root.innerHTML = `
      <div class="container cart-page">
        <div class="empty-state">
          <div class="empty-emoji">🛒</div>
          <h3>Your cart is empty!</h3>
          <p>Add products to your cart and login to checkout.</p>
          <a class="btn btn-accent" href="#/products">Start Shopping</a>
        </div>
      </div>`;
    return;
  }

  const totals = computeCartTotals(items, null);

  const persist = (newItems) => {
    setGuestCart(newItems.map((i) => ({ product_id: i.product_id, quantity: i.quantity })));
  };

  root.innerHTML = `
    <div class="container cart-page">
      <h1 class="page-title">Shopping Cart</h1>
      <div class="page-sub">${totals.count} item${totals.count === 1 ? '' : 's'} in your guest cart</div>
      <div class="cart-layout">
        <div class="cart-items">
          ${items
            .map((it) => {
              const pct = discountPct(it.price, it.original_price);
              const atMax = Number(it.quantity) >= Number(it.stock);
              return `
                <div class="cart-item" data-guest-item="${it.product_id}">
                  <a class="cart-item-img" href="#/product/${it.product_id}">
                    <img src="${esc(imgUrl(it.image_url))}" alt="${esc(it.name)}" onerror="this.onerror=null;this.src='${PLACEHOLDER_IMG}'" />
                  </a>
                  <div class="cart-item-info">
                    <div class="product-brand">${esc(it.brand || '')}</div>
                    <a class="cart-item-name" href="#/product/${it.product_id}">${esc(it.name)}</a>
                    <div class="cart-item-meta">${esc(it.category || '')} • ${ratingPill(it.rating)}</div>
                    <div class="cart-item-price-row">
                      <span class="price">${money(it.price)}</span>
                      ${it.original_price > it.price ? `<span class="mrp">${money(it.original_price)}</span><span class="off">${pct}% off</span>` : ''}
                    </div>
                    <div class="cart-item-controls">
                      <div class="qty-stepper">
                        <button type="button" data-guest-dec ${Number(it.quantity) <= 1 ? 'disabled' : ''} aria-label="Decrease quantity">−</button>
                        <span>${it.quantity}</span>
                        <button type="button" data-guest-inc ${atMax ? 'disabled' : ''} aria-label="Increase quantity">+</button>
                      </div>
                      <button type="button" class="cart-link-btn danger" data-guest-remove>Remove</button>
                    </div>
                    ${it.stock <= 0 ? '<div class="cart-stock-warn">This item is out of stock</div>' : atMax ? `<div class="cart-stock-warn">Only ${it.stock} unit${it.stock === 1 ? '' : 's'} available</div>` : ''}
                  </div>
                </div>`;
            })
            .join('')}
          <div style="display:flex;justify-content:flex-end;margin-top:6px">
            <a class="btn btn-outline-gray" href="#/products">← Continue Shopping</a>
          </div>
        </div>
        <div class="cart-summary" id="cart-summary">
          ${cartSummaryHtml(totals, {
            showCoupon: true,
            footerHtml: `<button type="button" class="btn btn-accent btn-block btn-lg place-order-btn" id="guest-checkout-btn">Login to Checkout →</button>`,
          })}
        </div>
      </div>
    </div>`;

  root.querySelectorAll('[data-guest-item]').forEach((row) => {
    const pid = Number(row.getAttribute('data-guest-item'));
    const item = items.find((i) => Number(i.product_id) === pid);
    if (!item) return;
    const rerender = () => renderGuestCartPage(root);
    const dec = row.querySelector('[data-guest-dec]');
    const inc = row.querySelector('[data-guest-inc]');
    const remove = row.querySelector('[data-guest-remove]');
    if (dec)
      dec.addEventListener('click', () => {
        items.forEach((i) => {
          if (Number(i.product_id) === pid) i.quantity = Math.max(1, i.quantity - 1);
        });
        persist(items);
        rerender();
      });
    if (inc)
      inc.addEventListener('click', () => {
        items.forEach((i) => {
          if (Number(i.product_id) === pid) i.quantity = Math.min(Math.max(1, i.stock), i.quantity + 1);
        });
        persist(items);
        rerender();
      });
    if (remove)
      remove.addEventListener('click', () => {
        persist(items.filter((i) => Number(i.product_id) !== pid));
        toast('Removed from cart', 'info');
        rerender();
      });
  });

  const checkoutBtn = root.querySelector('#guest-checkout-btn');
  if (checkoutBtn)
    checkoutBtn.addEventListener('click', () => {
      navigate('#/login?redirect=' + encodeURIComponent('/checkout'));
    });
}
