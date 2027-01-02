'use strict';

/* ============================================================
   CloudKart Frontend — Admin Dashboard
   ============================================================ */

const ADMIN_TABS = [
  { key: 'overview', label: '📊 Overview' },
  { key: 'products', label: '📦 Products' },
  { key: 'orders', label: '🧾 Orders' },
  { key: 'customers', label: '👥 Customers' },
];

const ADMIN_TAB_ROUTES = {
  overview: renderAdminOverview,
  products: renderAdminProducts,
  orders: renderAdminOrders,
  customers: renderAdminCustomers,
};

async function renderAdminPage(root, query) {
  setTitle('Admin Dashboard');
  clearHomeTimers();
  renderCategoryNav('');

  if (!state.token) {
    const redirect = '/admin' + (query.tab ? '?tab=' + query.tab : '');
    navigate(loginRedirectHash(redirect));
    return;
  }

  if (!isAdmin()) {
    root.innerHTML = `
      <div class="container admin-page">
        <div class="access-denied">
          <div class="empty-emoji">🔒</div>
          <h2 style="margin-bottom:6px">Admin access required</h2>
          <p style="color:#878787;margin-bottom:18px">This area is restricted to store administrators. Login with the admin demo account to manage the store.</p>
          <a class="btn btn-primary" href="#/login?redirect=${encodeURIComponent('/admin')}">Login as Admin</a>
          <a class="btn btn-outline-gray" href="#/" style="margin-left:8px">Back to Store</a>
        </div>
      </div>`;
    return;
  }

  const tab = ADMIN_TAB_ROUTES[query.tab] ? query.tab : 'overview';

  root.innerHTML = `
    <div class="container admin-page">
      <div class="admin-head">
        <div>
          <h1 class="page-title">Admin Dashboard</h1>
          <div class="page-sub" style="margin-bottom:0">Manage products, orders and customers of your CloudKart store</div>
        </div>
        <a class="btn btn-outline-gray btn-sm" href="#/">← View Store</a>
      </div>
      <div class="admin-tabs" role="tablist">
        ${ADMIN_TABS.map(
          (t) => `<a class="admin-tab ${t.key === tab ? 'active' : ''}" href="#/admin?tab=${t.key}" role="tab">${t.label}</a>`
        ).join('')}
      </div>
      <div id="admin-content">${loaderHtml('Loading dashboard...')}</div>
    </div>`;

  const mount = root.querySelector('#admin-content');
  try {
    await ADMIN_TAB_ROUTES[tab](mount, query);
  } catch (err) {
    if (err.status === 401) return;
    mount.innerHTML = `
      <div class="empty-state">
        <div class="empty-emoji">${err.status === 403 ? '🔒' : '😕'}</div>
        <h3>${err.status === 403 ? 'Admin access required' : 'Could not load this section'}</h3>
        <p>${esc(err.message)}</p>
        <button class="btn btn-primary" data-action="reload">Retry</button>
      </div>`;
  }
}

/* ---------------------------- Overview ---------------------------- */
async function renderAdminOverview(mount) {
  const data = await api('/admin/stats');
  const s = data.stats || {};
  const days = s.sales_last_7_days || [];
  const maxRevenue = Math.max(1, ...days.map((d) => Number(d.revenue) || 0));
  const statusCounts = s.status_counts || {};
  const totalOrders = Object.values(statusCounts).reduce((a, b) => a + Number(b), 0) || 1;

  const chartHtml = days
    .map((d) => {
      const rev = Number(d.revenue) || 0;
      const height = Math.max(3, Math.round((rev / maxRevenue) * 100));
      const label = new Date(d.day + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      return `
        <div class="chart-col" title="${esc(d.day)} — ${money(rev)} (${d.orders} order${d.orders === 1 ? '' : 's'})">
          <span class="chart-value">${rev > 0 ? '₹' + compactNumber(rev) : '—'}</span>
          <div class="chart-bar" style="height:${height}%"></div>
          <span class="chart-label">${esc(label)}</span>
        </div>`;
    })
    .join('');

  const statusChips = ALL_STATUSES.map(
    (st) => `<span class="status-chip">${statusBadge(st)} <b>${Number(statusCounts[st] || 0)}</b></span>`
  ).join('');

  mount.innerHTML = `
    <div class="stat-grid">
      <div class="stat-card green">
        <div class="stat-icon">💰</div>
        <div>
          <div class="stat-label">Revenue (Paid)</div>
          <div class="stat-value">${money(s.revenue)}</div>
          <div class="stat-sub">Gross sales ${money(s.gross_sales)}</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon">🧾</div>
        <div>
          <div class="stat-label">Total Orders</div>
          <div class="stat-value">${Number(s.orders || 0)}</div>
          <div class="stat-sub">${Number(s.active_orders || 0)} active / in progress</div>
        </div>
      </div>
      <div class="stat-card orange">
        <div class="stat-icon">📦</div>
        <div>
          <div class="stat-label">Products</div>
          <div class="stat-value">${Number(s.products || 0)}</div>
          <div class="stat-sub">${Number(s.low_stock || 0)} low stock (&lt; 10)</div>
        </div>
      </div>
      <div class="stat-card purple">
        <div class="stat-icon">👥</div>
        <div>
          <div class="stat-label">Customers</div>
          <div class="stat-value">${Number(s.users || 0)}</div>
          <div class="stat-sub">Registered users</div>
        </div>
      </div>
    </div>

    <div class="admin-grid-2">
      <div class="admin-panel">
        <h3>Sales — Last 7 Days</h3>
        <div class="chart">${chartHtml}</div>
      </div>
      <div class="admin-panel">
        <h3>Orders by Status</h3>
        <div class="status-chips">${statusChips}</div>
        <h3 style="margin-top:20px">Top Selling Products</h3>
        ${
          (s.top_products || []).length
            ? `<div class="table-wrap" style="box-shadow:none;border:1px solid #eef1f5">
                <table class="data-table" style="min-width:0">
                  <thead><tr><th>Product</th><th>Units Sold</th><th>Revenue</th></tr></thead>
                  <tbody>
                    ${s.top_products
                      .map(
                        (p) => `<tr><td>${esc(p.product_name)}</td><td><b>${Number(p.units_sold)}</b></td><td>${money(p.revenue)}</td></tr>`
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : '<p style="color:#878787;font-size:13px">No sales yet.</p>'
        }
      </div>
    </div>

    <div class="admin-grid-2">
      <div class="admin-panel">
        <h3>Recent Orders</h3>
        ${
          (s.recent_orders || []).length
            ? `<div class="table-wrap" style="box-shadow:none;border:1px solid #eef1f5">
                <table class="data-table" style="min-width:0">
                  <thead><tr><th>Order</th><th>Customer</th><th>Amount</th><th>Status</th></tr></thead>
                  <tbody>
                    ${s.recent_orders
                      .map(
                        (o) => `
                        <tr>
                          <td><a class="link-btn" href="#/order/${o.id}">#${esc(o.order_number)}</a><div style="font-size:11px;color:#878787">${formatDate(o.created_at)}</div></td>
                          <td>${esc(o.customer_name)}</td>
                          <td><b>${money(o.total_amount)}</b></td>
                          <td>${statusBadge(o.order_status)}</td>
                        </tr>`
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : '<p style="color:#878787;font-size:13px">No orders yet.</p>'
        }
      </div>
      <div class="admin-panel">
        <h3>Low Stock Alert</h3>
        ${
          (s.low_stock_products || []).length
            ? (s.low_stock_products || [])
                .map(
                  (p) => `
                  <div class="order-item-row">
                    <img src="${esc(imgUrl(p.image_url))}" alt="${esc(p.name)}" onerror="this.onerror=null;this.src='${PLACEHOLDER_IMG}'" />
                    <div class="order-item-info">
                      <a href="#/product/${p.id}">${esc(p.name)}</a>
                      <span>Product #${p.id}</span>
                    </div>
                    <span class="badge ${Number(p.stock) === 0 ? 'badge-red' : 'badge-yellow'}">${Number(p.stock)} left</span>
                  </div>`
                )
                .join('')
            : '<p style="color:#2e7d32;font-size:13px">✓ All products are well stocked.</p>'
        }
      </div>
    </div>`;
}

/* ---------------------------- Products tab ---------------------------- */
function adminProductFormHtml(p = {}, categories = []) {
  return `
    <form id="admin-product-form" novalidate>
      <div class="form-row">
        <div class="form-group">
          <label for="ap-name">Product Name *</label>
          <input class="input" id="ap-name" value="${esc(p.name || '')}" placeholder="e.g. Apple iPhone 15 (128GB)" />
        </div>
        <div class="form-group">
          <label for="ap-brand">Brand</label>
          <input class="input" id="ap-brand" value="${esc(p.brand || '')}" placeholder="e.g. Apple" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="ap-category">Category *</label>
          <select class="select" id="ap-category">
            <option value="">-- Select category --</option>
            ${categories.map((c) => `<option value="${c.id}" ${Number(p.category_id) === Number(c.id) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label for="ap-stock">Stock Quantity *</label>
          <input class="input" id="ap-stock" type="number" min="0" value="${p.stock !== undefined ? esc(p.stock) : '0'}" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="ap-price">Selling Price (₹) *</label>
          <input class="input" id="ap-price" type="number" min="1" step="0.01" value="${p.price !== undefined ? esc(p.price) : ''}" placeholder="e.g. 59999" />
        </div>
        <div class="form-group">
          <label for="ap-mrp">MRP / Original Price (₹) *</label>
          <input class="input" id="ap-mrp" type="number" min="1" step="0.01" value="${p.original_price !== undefined ? esc(p.original_price) : ''}" placeholder="e.g. 69999" />
        </div>
      </div>
      <div class="form-group">
        <label for="ap-image">Main Image URL</label>
        <input class="input" id="ap-image" value="${esc(p.image_url || '')}" placeholder="https://... or /placeholder.svg" />
        <div class="form-hint">Leave empty to use the placeholder image.</div>
      </div>
      <div class="form-group">
        <label for="ap-description">Description</label>
        <textarea class="textarea" id="ap-description" placeholder="Product description...">${esc(p.description || '')}</textarea>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="ap-images">Gallery Image URLs (one per line)</label>
          <textarea class="textarea" id="ap-images" style="min-height:70px" placeholder="https://...">${esc((p.images || []).join('\n'))}</textarea>
        </div>
        <div class="form-group">
          <label for="ap-highlights">Highlights (one per line)</label>
          <textarea class="textarea" id="ap-highlights" style="min-height:70px" placeholder="6.1-inch display&#10;128GB storage">${esc((p.highlights || []).join('\n'))}</textarea>
        </div>
      </div>
      <label class="checkbox-row">
        <input type="checkbox" id="ap-featured" ${p.is_featured ? 'checked' : ''} /> Show as Featured product on home page
      </label>
      <div class="form-error" id="ap-error"></div>
    </form>`;
}

function openAdminProductModal({ product = null, categories, onSaved }) {
  const isEdit = Boolean(product && product.id);
  openModal({
    title: isEdit ? 'Edit Product' : 'Add New Product',
    body: adminProductFormHtml(product || {}, categories),
    maxWidth: '720px',
    footer: `
      <button type="button" class="btn btn-outline-gray" data-modal-close>Cancel</button>
      <button type="button" class="btn btn-primary" id="ap-save-btn">${isEdit ? 'Update Product' : 'Create Product'}</button>`,
    onMount(root) {
      const saveBtn = root.querySelector('#ap-save-btn');
      const errorEl = root.querySelector('#ap-error');
      const submit = async () => {
        errorEl.textContent = '';
        const payload = {
          name: (root.querySelector('#ap-name').value || '').trim(),
          brand: (root.querySelector('#ap-brand').value || '').trim() || 'CloudKart',
          category_id: parseInt(root.querySelector('#ap-category').value, 10),
          price: Number(root.querySelector('#ap-price').value),
          original_price: Number(root.querySelector('#ap-mrp').value),
          stock: parseInt(root.querySelector('#ap-stock').value, 10),
          image_url: (root.querySelector('#ap-image').value || '').trim() || '/placeholder.svg',
          description: (root.querySelector('#ap-description').value || '').trim(),
          images: (root.querySelector('#ap-images').value || '').split('\n').map((s) => s.trim()).filter(Boolean),
          highlights: (root.querySelector('#ap-highlights').value || '').split('\n').map((s) => s.trim()).filter(Boolean),
          is_featured: root.querySelector('#ap-featured').checked,
        };
        if (payload.name.length < 2) return (errorEl.textContent = 'Product name must be at least 2 characters.');
        if (!payload.category_id) return (errorEl.textContent = 'Please select a category.');
        if (!Number.isFinite(payload.price) || payload.price <= 0) return (errorEl.textContent = 'Price must be greater than 0.');
        if (!Number.isFinite(payload.original_price) || payload.original_price < payload.price) {
          return (errorEl.textContent = 'MRP must be greater than or equal to the selling price.');
        }
        if (!Number.isInteger(payload.stock) || payload.stock < 0) return (errorEl.textContent = 'Stock must be 0 or more.');
        saveBtn.disabled = true;
        try {
          const res = isEdit
            ? await api('/admin/products/' + product.id, { method: 'PUT', body: payload })
            : await api('/admin/products', { method: 'POST', body: payload });
          toast(res.message || 'Saved', 'success');
          closeModal();
          await onSaved();
        } catch (err) {
          errorEl.textContent = err.message;
          saveBtn.disabled = false;
        }
      };
      saveBtn.addEventListener('click', submit);
      root.querySelector('#admin-product-form').addEventListener('submit', (e) => {
        e.preventDefault();
        submit();
      });
    },
  });
}

async function renderAdminProducts(mount, query) {
  const search = query.search || '';
  const [productsRes] = await Promise.all([api('/admin/products' + buildQuery({ search })), loadCategories()]);
  const products = productsRes.products || [];
  const categories = state.categories;

  mount.innerHTML = `
    <div class="admin-panel">
      <div class="admin-toolbar">
        <div class="admin-search">
          <input class="input" id="admin-product-search" placeholder="Search products by name or brand..." value="${esc(search)}" />
          <button type="button" class="btn btn-primary btn-sm" id="admin-product-search-btn">Search</button>
          ${search ? `<a class="btn btn-outline-gray btn-sm" href="#/admin?tab=products">Clear</a>` : ''}
        </div>
        <button type="button" class="btn btn-accent btn-sm" id="admin-add-product-btn">+ Add Product</button>
      </div>

      ${
        products.length
          ? `<div class="table-wrap" style="box-shadow:none;border:1px solid #eef1f5">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Product</th><th>Category</th><th>Brand</th><th>Price</th><th>Stock</th><th>Rating</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${products
                    .map(
                      (p) => `
                      <tr data-admin-product="${p.id}">
                        <td>
                          <div class="table-product">
                            <img class="table-product-img" src="${esc(imgUrl(p.image_url))}" alt="" onerror="this.onerror=null;this.src='${PLACEHOLDER_IMG}'" />
                            <div>
                              <strong>${esc(p.name)}</strong>
                              <span>#${p.id} ${p.is_featured ? '• ★ Featured' : ''}</span>
                            </div>
                          </div>
                        </td>
                        <td>${esc(p.category || '—')}</td>
                        <td>${esc(p.brand || '—')}</td>
                        <td>
                          <b>${money(p.price)}</b>
                          ${p.original_price > p.price ? `<div style="font-size:11px;color:#878787;text-decoration:line-through">${money(p.original_price)}</div>` : ''}
                        </td>
                        <td><span class="${Number(p.stock) < 10 ? 'stock-low' : 'stock-ok'}">${Number(p.stock)}</span></td>
                        <td>${Number(p.rating).toFixed(1)} ★ <span style="color:#878787;font-size:11px">(${Number(p.rating_count || 0)})</span></td>
                        <td>
                          <div class="table-actions">
                            <button type="button" class="btn btn-outline btn-sm" data-admin-edit="${p.id}">Edit</button>
                            <button type="button" class="btn btn-outline-gray btn-sm" data-admin-delete="${p.id}">Delete</button>
                          </div>
                        </td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
            <div class="form-hint" style="margin-top:10px">Showing ${products.length} product${products.length === 1 ? '' : 's'}</div>`
          : `<div class="empty-state" style="box-shadow:none;padding:34px 16px">
              <div class="empty-emoji">📦</div>
              <h3>No products found</h3>
              <p>${search ? 'No products match your search.' : 'Add your first product to get started.'}</p>
            </div>`
      }
    </div>`;

  const searchInput = mount.querySelector('#admin-product-search');
  const doSearch = () => {
    const value = (searchInput.value || '').trim();
    navigate('#/admin?tab=products' + (value ? '&search=' + encodeURIComponent(value) : ''));
  };
  mount.querySelector('#admin-product-search-btn').addEventListener('click', doSearch);
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doSearch();
  });

  mount.querySelector('#admin-add-product-btn').addEventListener('click', () => {
    openAdminProductModal({
      categories,
      onSaved: async () => {
        const q = {};
        if (search) q.search = search;
        // re-fetch products in place
        await renderAdminProducts(mount, q);
      },
    });
  });

  mount.querySelectorAll('[data-admin-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = products.find((x) => String(x.id) === btn.getAttribute('data-admin-edit'));
      if (!p) return;
      openAdminProductModal({
        product: p,
        categories,
        onSaved: async () => {
          await renderAdminProducts(mount, search ? { search } : {});
        },
      });
    });
  });

  mount.querySelectorAll('[data-admin-delete]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = products.find((x) => String(x.id) === btn.getAttribute('data-admin-delete'));
      if (!p) return;
      openModal({
        title: 'Delete Product',
        body: `<p style="font-size:14px;color:#4a4a4a;line-height:1.6">Are you sure you want to permanently delete <b>${esc(p.name)}</b>? This cannot be undone.</p>`,
        footer: `
          <button type="button" class="btn btn-outline-gray" data-modal-close>Cancel</button>
          <button type="button" class="btn btn-danger" id="confirm-delete-product">Delete Product</button>`,
        onMount(modalRoot) {
          const confirmBtn = modalRoot.querySelector('#confirm-delete-product');
          confirmBtn.addEventListener('click', async () => {
            confirmBtn.disabled = true;
            try {
              const res = await api('/admin/products/' + p.id, { method: 'DELETE' });
              closeModal();
              toast(res.message || 'Product deleted', 'success');
              await renderAdminProducts(mount, search ? { search } : {});
            } catch (err) {
              closeModal();
              toast(err.message, 'error');
            }
          });
        },
      });
    });
  });
}

/* ---------------------------- Orders tab ---------------------------- */
async function renderAdminOrders(mount, query) {
  const status = query.status || '';
  const search = query.search || '';
  const data = await api('/admin/orders' + buildQuery({ status, search }));
  const orders = data.orders || [];

  mount.innerHTML = `
    <div class="admin-panel">
      <div class="admin-toolbar">
        <div class="admin-search">
          <input class="input" id="admin-order-search" placeholder="Search order #, customer, txn id..." value="${esc(search)}" />
          <select class="select" id="admin-order-status-filter">
            <option value="">All Statuses</option>
            ${ALL_STATUSES.map((st) => `<option value="${st}" ${status === st ? 'selected' : ''}>${esc(STATUS_LABELS[st])}</option>`).join('')}
          </select>
          <button type="button" class="btn btn-primary btn-sm" id="admin-order-filter-btn">Apply</button>
          ${status || search ? `<a class="btn btn-outline-gray btn-sm" href="#/admin?tab=orders">Clear</a>` : ''}
        </div>
        <span style="font-size:12.5px;color:#878787">${orders.length} order${orders.length === 1 ? '' : 's'}</span>
      </div>

      ${
        orders.length
          ? `<div class="table-wrap" style="box-shadow:none;border:1px solid #eef1f5">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Order Status</th><th>Placed</th>
                  </tr>
                </thead>
                <tbody>
                  ${orders
                    .map((o) => {
                      const qty = (o.items || []).reduce((a, it) => a + Number(it.quantity), 0);
                      return `
                      <tr data-admin-order="${o.id}">
                        <td>
                          <a class="link-btn" href="#/order/${o.id}">#${esc(o.order_number)}</a>
                          <div style="font-size:11px;color:#878787">${esc(o.transaction_id || '')}</div>
                        </td>
                        <td>
                          <b style="font-size:12.5px">${esc(o.customer_name)}</b>
                          <div style="font-size:11px;color:#878787">${esc(o.user_email || '')}</div>
                        </td>
                        <td>${qty} item${qty === 1 ? '' : 's'}</td>
                        <td><b>${money(o.total_amount)}</b></td>
                        <td>
                          ${esc(o.payment_method)}
                          <div style="margin-top:3px">${paymentBadge(o.payment_status)}</div>
                        </td>
                        <td>
                          <select class="inline-select" data-order-status-select="${o.id}" aria-label="Update order status">
                            ${ALL_STATUSES.map((st) => `<option value="${st}" ${o.order_status === st ? 'selected' : ''}>${esc(STATUS_LABELS[st])}</option>`).join('')}
                          </select>
                        </td>
                        <td style="white-space:nowrap">${formatDate(o.created_at)}<div style="font-size:11px;color:#878787">${formatDate(o.created_at, true).split(', ')[1] || ''}</div></td>
                      </tr>`;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>`
          : `<div class="empty-state" style="box-shadow:none;padding:34px 16px">
              <div class="empty-emoji">🧾</div>
              <h3>No orders found</h3>
              <p>Try changing the filters or search keywords.</p>
            </div>`
      }
    </div>`;

  const doFilter = () => {
    const s = (mount.querySelector('#admin-order-search').value || '').trim();
    const st = mount.querySelector('#admin-order-status-filter').value || '';
    navigate('#/admin?tab=orders' + buildQuery({ status: st, search: s }).replace(/^\?/, '&'));
  };
  mount.querySelector('#admin-order-filter-btn').addEventListener('click', doFilter);
  mount.querySelector('#admin-order-search').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doFilter();
  });
  mount.querySelector('#admin-order-status-filter').addEventListener('change', doFilter);

  mount.querySelectorAll('[data-order-status-select]').forEach((sel) => {
    sel.addEventListener('change', async () => {
      const orderId = sel.getAttribute('data-order-status-select');
      const newStatus = sel.value;
      if (newStatus === 'CANCELLED') {
        const ok = window.confirm('Cancel this order? Stock will be restored and paid amounts marked as refunded.');
        if (!ok) {
          await renderAdminOrders(mount, { status, search });
          return;
        }
      }
      sel.disabled = true;
      try {
        const res = await api(`/admin/orders/${orderId}/status`, { method: 'PUT', body: { order_status: newStatus } });
        toast(res.message || 'Order status updated', 'success');
        await renderAdminOrders(mount, query);
      } catch (err) {
        toast(err.message, 'error');
        await renderAdminOrders(mount, query);
      }
    });
  });
}

/* ---------------------------- Customers tab ---------------------------- */
async function renderAdminCustomers(mount) {
  const data = await api('/admin/customers');
  const customers = data.customers || [];

  mount.innerHTML = `
    <div class="admin-panel">
      <div class="admin-toolbar">
        <h3 style="margin-bottom:0">Registered Customers</h3>
        <span style="font-size:12.5px;color:#878787">${customers.length} customer${customers.length === 1 ? '' : 's'}</span>
      </div>
      ${
        customers.length
          ? `<div class="table-wrap" style="box-shadow:none;border:1px solid #eef1f5">
              <table class="data-table">
                <thead>
                  <tr><th>Customer</th><th>Email</th><th>Phone</th><th>Role</th><th>Orders</th><th>Total Spent</th><th>Joined</th></tr>
                </thead>
                <tbody>
                  ${customers
                    .map(
                      (c) => `
                      <tr>
                        <td>
                          <div class="table-product">
                            <div class="review-avatar">${esc(initials(c.name))}</div>
                            <div><strong>${esc(c.name)}</strong><span>#${c.id}</span></div>
                          </div>
                        </td>
                        <td>${esc(c.email)}</td>
                        <td>${esc(c.phone || '—')}</td>
                        <td><span class="badge ${c.role === 'admin' ? 'badge-dark' : 'badge-gray'}">${esc(c.role)}</span></td>
                        <td><b>${Number(c.orders_count || 0)}</b></td>
                        <td><b>${money(c.total_spent)}</b></td>
                        <td style="white-space:nowrap">${formatDate(c.created_at)}</td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
          : `<div class="empty-state" style="box-shadow:none;padding:34px 16px"><div class="empty-emoji">👥</div><h3>No customers yet</h3></div>`
      }
    </div>`;
}
