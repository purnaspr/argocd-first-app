'use strict';

/* ============================================================
   CloudKart Frontend — Orders, Order Detail & Wishlist
   ============================================================ */

const CANCELLABLE_STATUSES = ['PLACED', 'CONFIRMED', 'PACKED'];

function paymentBadge(status) {
  const s = String(status || 'PENDING').toUpperCase();
  const cls = s === 'PAID' ? 'badge-green' : s === 'PENDING' ? 'badge-yellow' : s === 'REFUNDED' ? 'badge-blue' : 'badge-red';
  return `<span class="badge ${cls}">${esc(PAYMENT_STATUS_LABELS[s] || s)}</span>`;
}

async function buyAgain(order, root) {
  let added = 0;
  for (const it of order.items || []) {
    try {
      await addToCart(it.product_id, it.quantity || 1, { silent: true });
      added += 1;
    } catch (err) {
      /* skip unavailable items */
    }
  }
  if (added) {
    toast(`${added} item${added === 1 ? '' : 's'} added to cart`, 'success');
    if (state.token) navigate('#/cart');
    else navigate('#/cart');
  } else {
    toast('These products are currently unavailable', 'error');
  }
}

/* ---------------------------- Orders list ---------------------------- */
async function renderOrdersPage(root) {
  setTitle('My Orders');
  clearHomeTimers();
  renderCategoryNav('');

  if (!state.token) {
    navigate('#/login?redirect=' + encodeURIComponent('/orders'));
    return;
  }

  root.innerHTML = loaderHtml('Loading your orders...');
  let orders = [];
  try {
    const data = await api('/orders');
    orders = data.orders || [];
  } catch (err) {
    if (err.status === 401) return;
    root.innerHTML = `<div class="container orders-page"><div class="empty-state"><div class="empty-emoji">😕</div><h3>Could not load orders</h3><p>${esc(err.message)}</p><button class="btn btn-primary" data-action="reload">Retry</button></div></div>`;
    return;
  }

  if (!orders.length) {
    root.innerHTML = `
      <div class="container orders-page">
        <h1 class="page-title">My Orders</h1>
        <div class="empty-state" style="margin-top:14px">
          <div class="empty-emoji">📦</div>
          <h3>You haven't placed any orders yet</h3>
          <p>Explore our products and place your first order!</p>
          <a class="btn btn-accent" href="#/products">Start Shopping</a>
        </div>
      </div>`;
    return;
  }

  root.innerHTML = `
    <div class="container orders-page">
      <h1 class="page-title">My Orders</h1>
      <div class="page-sub">${orders.length} order${orders.length === 1 ? '' : 's'} placed</div>
      <div id="orders-list">
        ${orders
          .map(
            (o) => `
            <article class="order-card" data-order-id="${o.id}">
              <div class="order-card-head">
                <div>
                  <div class="order-number">Order #${esc(o.order_number)}</div>
                  <div class="order-date">Placed on ${formatDate(o.created_at, true)}</div>
                </div>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                  ${statusBadge(o.order_status)}
                  ${paymentBadge(o.payment_status)}
                </div>
              </div>
              <div class="order-card-body">
                <div class="order-items-preview">
                  ${(o.items || [])
                    .slice(0, 3)
                    .map(
                      (it) => `
                      <div class="order-preview-item">
                        <img class="order-preview-img" src="${esc(imgUrl(it.product_image))}" alt="${esc(it.product_name)}" onerror="this.onerror=null;this.src='${PLACEHOLDER_IMG}'" />
                        <div>
                          <strong>${esc(it.product_name)}</strong>
                          <span>Qty: ${it.quantity} • ${money(it.price)}</span>
                        </div>
                      </div>`
                    )
                    .join('')}
                  ${(o.items || []).length > 3 ? `<div style="align-self:center;color:#878787;font-size:12.5px">+${o.items.length - 3} more item(s)</div>` : ''}
                </div>
                <div class="order-meta-block">
                  <span style="font-size:12px;color:#878787">Total</span>
                  <span class="amount">${money(o.total_amount)}</span>
                  <div class="actions">
                    <a class="btn btn-outline btn-sm" href="#/order/${o.id}">View Details</a>
                    ${
                      CANCELLABLE_STATUSES.includes(o.order_status)
                        ? `<button type="button" class="btn btn-outline-gray btn-sm" data-action="cancel-order" data-order-id="${o.id}" data-order-number="${esc(o.order_number)}">Cancel</button>`
                        : ''
                    }
                    <button type="button" class="btn btn-outline-gray btn-sm" data-action="buy-again" data-order-id="${o.id}">Buy Again</button>
                  </div>
                </div>
              </div>
            </article>`
          )
          .join('')}
      </div>
    </div>`;

  root.querySelectorAll('[data-action="cancel-order"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const orderId = btn.getAttribute('data-order-id');
      const orderNumber = btn.getAttribute('data-order-number');
      confirmCancelOrder(orderId, orderNumber, async () => renderOrdersPage(root));
    });
  });
  root.querySelectorAll('[data-action="buy-again"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const order = orders.find((o) => String(o.id) === btn.getAttribute('data-order-id'));
      if (!order) return;
      btn.disabled = true;
      await buyAgain(order, root);
      btn.disabled = false;
    });
  });
}

function confirmCancelOrder(orderId, orderNumber, onDone) {
  openModal({
    title: 'Cancel Order',
    body: `<p style="font-size:14px;color:#4a4a4a;line-height:1.6">Are you sure you want to cancel order <b>#${esc(orderNumber)}</b>?<br/>Any payment made will be refunded to the original method.</p>`,
    footer: `
      <button type="button" class="btn btn-outline-gray" data-modal-close>Keep Order</button>
      <button type="button" class="btn btn-danger" id="confirm-cancel-btn">Yes, Cancel Order</button>`,
    onMount(root) {
      const btn = root.querySelector('#confirm-cancel-btn');
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        btn.textContent = 'Cancelling...';
        try {
          const res = await api(`/orders/${orderId}/cancel`, { method: 'POST' });
          closeModal();
          toast(res.message || 'Order cancelled successfully', 'success');
          await loadCart();
          if (typeof onDone === 'function') await onDone(res.order);
        } catch (err) {
          closeModal();
          toast(err.message, 'error');
          if (typeof onDone === 'function') await onDone(null);
        }
      });
    },
  });
}

/* ---------------------------- Order Detail ---------------------------- */
function timelineHtml(status) {
  if (status === 'CANCELLED') {
    return `<div class="cancel-banner">This order was cancelled. Any payment made will be refunded within 3–5 business days.</div>`;
  }
  const idx = Math.max(0, ORDER_FLOW.indexOf(status));
  return `
    <div class="timeline">
      ${ORDER_FLOW.map((s, i) => {
        const done = i <= idx;
        const active = i === idx;
        return `
          <div class="timeline-step ${done ? 'done' : ''} ${active ? 'active' : ''}">
            <div class="timeline-dot">${done ? '✓' : i + 1}</div>
            <div class="timeline-label">${esc(STATUS_LABELS[s])}</div>
          </div>`;
      }).join('')}
    </div>`;
}

async function renderOrderDetailPage(root, id, query) {
  setTitle('Order Details');
  clearHomeTimers();
  renderCategoryNav('');

  if (!state.token) {
    navigate('#/login?redirect=' + encodeURIComponent('/order/' + id));
    return;
  }

  root.innerHTML = loaderHtml('Loading order...');
  let order;
  try {
    const data = await api('/orders/' + encodeURIComponent(id));
    order = data.order;
  } catch (err) {
    if (err.status === 401) return;
    root.innerHTML = `
      <div class="container order-detail-page">
        <div class="empty-state" style="margin-top:20px">
          <div class="empty-emoji">${err.status === 404 ? '📦' : err.status === 403 ? '🔒' : '😕'}</div>
          <h3>${err.status === 404 ? 'Order not found' : err.status === 403 ? 'Access denied' : 'Could not load order'}</h3>
          <p>${esc(err.message)}</p>
          <a class="btn btn-primary" href="#/orders">Back to My Orders</a>
        </div>
      </div>`;
    return;
  }

  const items = order.items || [];
  const itemsSubtotal = items.reduce((s, it) => s + Number(it.price) * Number(it.quantity), 0);
  const totalQty = items.reduce((s, it) => s + Number(it.quantity), 0);
  const cancellable = CANCELLABLE_STATUSES.includes(order.order_status);
  const success = query.success === '1';

  root.innerHTML = `
    <div class="container order-detail-page">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="#/orders">My Orders</a><span class="sep">›</span><span class="current">#${esc(order.order_number)}</span>
      </nav>

      ${
        success
          ? `<div class="success-banner">
              <div class="success-icon">✓</div>
              <div>
                <h3>Order placed successfully!</h3>
                <p>Thank you for shopping with CloudKart. Your order <b>#${esc(order.order_number)}</b> has been confirmed and will be delivered soon.</p>
              </div>
            </div>`
          : ''
      }

      <div class="order-card-head" style="background:#fff;border-radius:8px;box-shadow:0 1px 3px rgba(0,0,0,.08);margin-bottom:14px;border-bottom:none">
        <div>
          <div class="order-number" style="font-size:16px">Order #${esc(order.order_number)}</div>
          <div class="order-date">Placed on ${formatDate(order.created_at, true)} • ${totalQty} item${totalQty === 1 ? '' : 's'}</div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          ${statusBadge(order.order_status)}
          ${paymentBadge(order.payment_status)}
        </div>
      </div>

      <div class="order-detail-layout">
        <div>
          <section class="account-section" style="margin-bottom:14px">
            <h3>Track Order</h3>
            ${timelineHtml(order.order_status)}
            ${
              order.order_status === 'DELIVERED'
                ? `<p style="margin-top:12px;font-size:13px;color:#2e7d32;font-weight:600">✓ Delivered on ${formatDate(order.updated_at || order.created_at)}</p>`
                : order.order_status !== 'CANCELLED'
                ? '<p style="margin-top:12px;font-size:12.5px;color:#878787">Estimated delivery in 2–4 business days.</p>'
                : ''
            }
          </section>

          <section class="account-section" style="margin-bottom:14px">
            <h3>Items in this Order (${items.length})</h3>
            ${items
              .map(
                (it) => `
                <div class="order-item-row">
                  <img src="${esc(imgUrl(it.product_image))}" alt="${esc(it.product_name)}" onerror="this.onerror=null;this.src='${PLACEHOLDER_IMG}'" />
                  <div class="order-item-info">
                    <a href="#/product/${it.product_id}">${esc(it.product_name)}</a>
                    <span>Qty: ${it.quantity} × ${money(it.price)}</span>
                  </div>
                  <div class="order-item-total">${money(Number(it.price) * Number(it.quantity))}</div>
                </div>`
              )
              .join('')}
          </section>

          <div class="info-grid">
            <div class="info-box">
              <h4>Delivery Address</h4>
              <p><b>${esc(order.customer_name)}</b><br/>${esc(order.address)}${order.phone ? `<br/>📞 ${esc(order.phone)}` : ''}</p>
            </div>
            <div class="info-box">
              <h4>Payment Information</h4>
              <p>
                <b>${esc(order.payment_method)}</b><br/>
                Status: ${esc(PAYMENT_STATUS_LABELS[order.payment_status] || order.payment_status)}<br/>
                ${order.transaction_id ? `Txn ID: ${esc(order.transaction_id)}` : ''}
                ${order.coupon_code ? `<br/>Coupon: ${esc(order.coupon_code)}` : ''}
              </p>
            </div>
          </div>
        </div>

        <aside>
          <div class="summary-card" style="margin-bottom:12px">
            <div class="summary-title">Price Details</div>
            <div class="summary-row"><span>Price (${totalQty} item${totalQty === 1 ? '' : 's'})</span><span>${money(itemsSubtotal)}</span></div>
            ${Number(order.discount) > 0 ? `<div class="summary-row"><span>Discount${order.coupon_code ? ` (${esc(order.coupon_code)})` : ''}</span><span class="green">− ${money(order.discount)}</span></div>` : ''}
            <div class="summary-row"><span>Delivery Charges</span>${Number(order.delivery_fee) === 0 ? '<span class="green">FREE</span>' : `<span>${money(order.delivery_fee)}</span>`}</div>
            <div class="summary-row total"><span>Total Amount</span><span>${money(order.total_amount)}</span></div>
            <div style="font-size:12px;color:#878787;margin-top:6px">Payment method: ${esc(order.payment_method)}</div>
          </div>

          <div class="summary-card">
            <div class="summary-title">Actions</div>
            <div style="display:flex;flex-direction:column;gap:8px">
              ${
                cancellable
                  ? `<button type="button" class="btn btn-danger btn-block" id="order-cancel-btn">Cancel Order</button>`
                  : ''
              }
              <button type="button" class="btn btn-amber btn-block" id="order-buy-again-btn">Buy Again</button>
              <a class="btn btn-outline-gray btn-block" href="#/orders">← Back to My Orders</a>
            </div>
          </div>
        </aside>
      </div>
    </div>`;

  const cancelBtn = root.querySelector('#order-cancel-btn');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      confirmCancelOrder(order.id, order.order_number, async () => renderOrderDetailPage(root, id, {}));
    });
  }
  const buyBtn = root.querySelector('#order-buy-again-btn');
  if (buyBtn) {
    buyBtn.addEventListener('click', async () => {
      buyBtn.disabled = true;
      await buyAgain(order, root);
    });
  }
}

/* ---------------------------- Wishlist ---------------------------- */
async function renderWishlistPage(root) {
  setTitle('My Wishlist');
  clearHomeTimers();
  renderCategoryNav('');

  if (!state.token) {
    navigate('#/login?redirect=' + encodeURIComponent('/wishlist'));
    return;
  }

  root.innerHTML = loaderHtml('Loading your wishlist...');
  try {
    const data = await api('/wishlist');
    state.wishlist = data.products || [];
    updateHeader();
  } catch (err) {
    if (err.status === 401) return;
    root.innerHTML = `<div class="container wishlist-page"><div class="empty-state"><div class="empty-emoji">😕</div><h3>Could not load wishlist</h3><p>${esc(err.message)}</p><button class="btn btn-primary" data-action="reload">Retry</button></div></div>`;
    return;
  }

  const items = state.wishlist;
  root.innerHTML = `
    <div class="container wishlist-page">
      <h1 class="page-title">My Wishlist</h1>
      <div class="page-sub">${items.length} item${items.length === 1 ? '' : 's'} saved</div>
      ${
        items.length
          ? productGrid(items, { showWish: true })
          : `<div class="empty-state">
              <div class="empty-emoji">♡</div>
              <h3>Your wishlist is empty</h3>
              <p>Save your favourite products here to buy them later.</p>
              <a class="btn btn-accent" href="#/products">Discover Products</a>
            </div>`
      }
    </div>`;
}
