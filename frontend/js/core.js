'use strict';

/* ============================================================
   CloudKart Frontend — Core (state, API client, shared helpers)
   ============================================================ */

const API_BASE = '/api';
const FREE_DELIVERY_ABOVE = 499;
const DELIVERY_FEE = 49;
const ORDER_FLOW = ['PLACED', 'CONFIRMED', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'];
const ALL_STATUSES = ['PLACED', 'CONFIRMED', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'];
const STATUS_LABELS = {
  PLACED: 'Order Placed',
  CONFIRMED: 'Confirmed',
  PACKED: 'Packed',
  SHIPPED: 'Shipped',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};
const PAYMENT_STATUS_LABELS = {
  PENDING: 'Pending',
  PAID: 'Paid',
  REFUNDED: 'Refunded',
  CANCELLED: 'Cancelled',
  FAILED: 'Failed',
};
const PAYMENT_METHODS = ['UPI', 'Credit / Debit Card', 'Net Banking', 'Cash on Delivery'];
const PLACEHOLDER_IMG = '/placeholder.svg';
const CATEGORY_EMOJI = {
  mobiles: '📱',
  fashion: '👕',
  electronics: '💻',
  'home-furniture': '🛋️',
  appliances: '🔌',
  'beauty-toys': '🧸',
  grocery: '🛒',
  'sports-books': '🏏',
};

const state = {
  token: localStorage.getItem('ck_token') || '',
  user: readJSON(localStorage.getItem('ck_user')) || null,
  categories: [],
  cart: { items: [], summary: emptySummary() },
  wishlist: [],
  coupon: readJSON(sessionStorage.getItem('ck_coupon')) || null,
  addresses: [],
  routeSeq: 0,
  heroTimer: null,
  countdownTimer: null,
  adminProducts: [],
  checkoutAddressId: null,
  guestCartProducts: [],
};

class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

/* ---------------------------- Helpers ---------------------------- */
function readJSON(value) {
  try {
    return value ? JSON.parse(value) : null;
  } catch (e) {
    return null;
  }
}

function emptySummary() {
  return { count: 0, subtotal: 0, mrp_total: 0, discount: 0, delivery_fee: 0, total: 0 };
}

function esc(value) {
  return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

function money(value) {
  const num = Number(value) || 0;
  const hasDecimals = Math.abs(num % 1) > 0.001;
  return '₹' + num.toLocaleString('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

function discountPct(price, originalPrice) {
  const p = Number(price) || 0;
  const o = Number(originalPrice) || 0;
  if (!o || o <= p) return 0;
  return Math.round(((o - p) / o) * 100);
}

function formatDate(value, withTime) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  const datePart = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  if (!withTime) return datePart;
  return datePart + ', ' + d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

function imgUrl(url) {
  return url || PLACEHOLDER_IMG;
}

function statusLabel(status) {
  return STATUS_LABELS[status] || String(status || '').replace(/_/g, ' ');
}

function statusBadge(status) {
  return `<span class="status-badge status-${String(status || '').toLowerCase()}">${esc(statusLabel(status))}</span>`;
}

function ratingPill(rating) {
  const r = Number(rating || 0);
  return `<span class="rating-pill">${r.toFixed(1)} ★</span>`;
}

function starsHtml(rating) {
  const r = Math.round(Number(rating) || 0);
  return '★'.repeat(r) + '☆'.repeat(5 - r);
}

function initials(name) {
  const parts = String(name || 'U').trim().split(/\s+/);
  return ((parts[0] || 'U')[0] + (parts[1] ? parts[1][0] : '')).toUpperCase();
}

function debounce(fn, wait) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), wait);
  };
}

function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const idx = raw.indexOf('?');
  const pathPart = idx >= 0 ? raw.slice(0, idx) : raw;
  const qs = idx >= 0 ? raw.slice(idx + 1) : '';
  const query = {};
  new URLSearchParams(qs).forEach((v, k) => {
    query[k] = v;
  });
  let path = pathPart || '/';
  if (!path.startsWith('/')) path = '/' + path;
  return { path, query, raw };
}

function navigate(hash) {
  if (location.hash === hash) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    location.hash = hash;
  }
}

function setTitle(title) {
  document.title = title ? `${title} | CloudKart` : 'CloudKart | Online Shopping Site for Mobiles, Fashion, Electronics & More';
}

function buildQuery(params) {
  const usp = new URLSearchParams();
  Object.keys(params).forEach((k) => {
    const v = params[k];
    if (v !== undefined && v !== null && v !== '') usp.set(k, v);
  });
  const s = usp.toString();
  return s ? '?' + s : '';
}

/* ---------------------------- API client ---------------------------- */
async function api(path, options = {}) {
  const opts = options || {};
  const headers = Object.assign({}, opts.headers || {});
  if (opts.body !== undefined && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  if (state.token) headers.Authorization = 'Bearer ' + state.token;

  let res;
  try {
    res = await fetch(API_BASE + path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch (err) {
    throw new ApiError('Network error — please check your connection and try again.', 0, null);
  }

  let data = null;
  try {
    data = await res.json();
  } catch (err) {
    data = null;
  }

  if (!res.ok) {
    if (res.status === 401 && state.token && !opts.skipAuthReset) {
      clearAuth();
      toast('Your session has expired. Please login again.', 'error');
    }
    const message = (data && (data.error || data.message)) || `Request failed (${res.status})`;
    throw new ApiError(message, res.status, data);
  }
  return data;
}

/* ---------------------------- Toasts & Modals ---------------------------- */
function toast(message, type = 'info', timeout = 3200) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 230);
  }, timeout);
}

function openModal({ title, body, footer = '', onMount = null, maxWidth = '' }) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="modal-overlay" data-modal-overlay>
      <div class="modal-box" role="dialog" aria-modal="true" ${maxWidth ? `style="max-width:${maxWidth}"` : ''}>
        <div class="modal-head">
          <h3>${esc(title)}</h3>
          <button class="modal-close" type="button" data-modal-close aria-label="Close">✕</button>
        </div>
        <div class="modal-body">${body}</div>
        ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
      </div>
    </div>`;
  document.body.style.overflow = 'hidden';
  const overlay = root.querySelector('[data-modal-overlay]');
  overlay.addEventListener('mousedown', (e) => {
    if (e.target === overlay) closeModal();
  });
  root.querySelectorAll('[data-modal-close]').forEach((btn) => btn.addEventListener('click', closeModal));
  if (typeof onMount === 'function') onMount(root);
}

function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
  document.body.style.overflow = '';
}

/* ---------------------------- Auth ---------------------------- */
function saveAuth(token, user) {
  state.token = token;
  state.user = user;
  localStorage.setItem('ck_token', token);
  localStorage.setItem('ck_user', JSON.stringify(user));
}

function clearAuth() {
  state.token = '';
  state.user = null;
  state.wishlist = [];
  state.addresses = [];
  state.cart = { items: [], summary: emptySummary() };
  localStorage.removeItem('ck_token');
  localStorage.removeItem('ck_user');
  updateHeader();
}

function isAdmin() {
  return Boolean(state.user && state.user.role === 'admin');
}

/* ---------------------------- Guest cart ---------------------------- */
function getGuestCart() {
  const items = readJSON(localStorage.getItem('ck_guest_cart'));
  return Array.isArray(items) ? items : [];
}

function setGuestCart(items) {
  localStorage.setItem('ck_guest_cart', JSON.stringify(items));
  updateHeader();
}

function guestCartCount() {
  return getGuestCart().reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);
}

/* ---------------------------- Cart & Wishlist sync ---------------------------- */
async function loadCart() {
  if (!state.token) {
    state.cart = { items: [], summary: emptySummary() };
    updateHeader();
    return state.cart;
  }
  try {
    const data = await api('/cart');
    state.cart = data;
  } catch (err) {
    if (err.status !== 401) console.error('loadCart failed:', err.message);
  }
  updateHeader();
  return state.cart;
}

async function loadWishlist() {
  if (!state.token) {
    state.wishlist = [];
    updateHeader();
    return state.wishlist;
  }
  try {
    const data = await api('/wishlist');
    state.wishlist = data.products || [];
  } catch (err) {
    if (err.status !== 401) console.error('loadWishlist failed:', err.message);
  }
  updateHeader();
  return state.wishlist;
}

async function loadCategories() {
  if (state.categories.length) return state.categories;
  try {
    const data = await api('/categories');
    state.categories = data.categories || [];
  } catch (err) {
    console.error('loadCategories failed:', err.message);
  }
  return state.categories;
}

async function addToCart(productId, quantity = 1, opts = {}) {
  const qty = Math.max(1, parseInt(quantity, 10) || 1);
  const silent = Boolean(opts.silent);
  if (!state.token) {
    const cart = getGuestCart();
    const existing = cart.find((it) => Number(it.product_id) === Number(productId));
    if (existing) existing.quantity += qty;
    else cart.push({ product_id: Number(productId), quantity: qty });
    setGuestCart(cart);
    if (!silent) toast('Added to cart. Login to checkout.', 'success');
    return { guest: true };
  }
  const data = await api('/cart/items', { method: 'POST', body: { product_id: Number(productId), quantity: qty } });
  state.cart = data;
  updateHeader();
  if (!silent) toast('Added to cart', 'success');
  return data;
}

async function updateCartItem(cartItemId, quantity) {
  const data = await api(`/cart/items/${cartItemId}`, { method: 'PUT', body: { quantity } });
  state.cart = data;
  updateHeader();
  return data;
}

async function removeCartItem(cartItemId) {
  const data = await api(`/cart/items/${cartItemId}`, { method: 'DELETE' });
  state.cart = data;
  updateHeader();
  return data;
}

async function toggleWishlist(productId) {
  if (!state.token) {
    toast('Please login to save items to your wishlist', 'info');
    navigate('#/login?redirect=' + encodeURIComponent(location.hash.replace('#', '') || '/'));
    return false;
  }
  const exists = state.wishlist.some((p) => Number(p.id) === Number(productId));
  try {
    if (exists) {
      await api(`/wishlist/${productId}`, { method: 'DELETE' });
      state.wishlist = state.wishlist.filter((p) => Number(p.id) !== Number(productId));
      toast('Removed from wishlist', 'info');
    } else {
      await api('/wishlist', { method: 'POST', body: { product_id: Number(productId) } });
      toast('Added to wishlist', 'success');
      await loadWishlist();
    }
    updateHeader();
    document.querySelectorAll(`[data-wish-id="${productId}"]`).forEach((btn) => {
      const now = state.wishlist.some((p) => Number(p.id) === Number(productId));
      btn.classList.toggle('active', now);
      btn.textContent = now ? '♥' : '♡';
      btn.setAttribute('aria-label', now ? 'Remove from wishlist' : 'Add to wishlist');
    });
    return !exists;
  } catch (err) {
    toast(err.message, 'error');
    return exists;
  }
}

function isWished(productId) {
  return state.wishlist.some((p) => Number(p.id) === Number(productId));
}

/* ---------------------------- Header ---------------------------- */
function updateHeader() {
  const cartCount = state.token ? Number(state.cart.summary.count) || 0 : guestCartCount();
  const wishCount = state.token ? state.wishlist.length : 0;

  const cartEl = document.getElementById('cart-count');
  if (cartEl) {
    cartEl.textContent = String(cartCount);
    cartEl.classList.toggle('zero', cartCount === 0);
  }
  const wishEl = document.getElementById('wishlist-count');
  if (wishEl) {
    wishEl.textContent = String(wishCount);
    wishEl.classList.toggle('zero', wishCount === 0);
  }

  const authLink = document.getElementById('nav-auth');
  const authLabel = document.getElementById('nav-auth-label');
  const authIcon = document.getElementById('nav-auth-icon');
  const adminLink = document.getElementById('nav-admin');
  if (authLink && authLabel && authIcon) {
    if (state.user) {
      authLink.setAttribute('href', '#/account');
      authLabel.textContent = String(state.user.name || 'Account').split(' ')[0];
      authIcon.innerHTML = `<span class="avatar-mini">${esc(initials(state.user.name))}</span>`;
      authIcon.classList.add('has-avatar');
    } else {
      authLink.setAttribute('href', '#/login');
      authLabel.textContent = 'Login';
      authIcon.textContent = '👤';
      authIcon.classList.remove('has-avatar');
    }
  }
  if (adminLink) adminLink.style.display = isAdmin() ? '' : 'none';
}

function renderCategoryNav(activeSlug = '') {
  const el = document.getElementById('category-nav');
  if (!el) return;
  const cats = state.categories;
  const all = `<a class="category-link ${!activeSlug && location.hash.startsWith('#/products') ? 'active' : ''}" href="#/products"><span class="cat-emoji">✨</span> All Products</a>`;
  el.innerHTML =
    all +
    cats
      .map(
        (c) => `<a class="category-link ${activeSlug === c.slug ? 'active' : ''}" href="#/products?category=${encodeURIComponent(c.slug)}">
          <span class="cat-emoji">${esc(c.icon || CATEGORY_EMOJI[c.slug] || '🛍️')}</span> ${esc(c.name)}
        </a>`
      )
      .join('');
}

/* ---------------------------- Product card ---------------------------- */
function productCard(p, opts = {}) {
  const pct = discountPct(p.price, p.original_price);
  const wished = isWished(p.id);
  const out = Number(p.stock) <= 0;
  const low = !out && Number(p.stock) < 10;
  const showWish = opts.showWish !== false;
  const showAdd = opts.showAdd !== false;
  return `
    <article class="product-card" data-product-card="${p.id}">
      <div class="product-img-wrap">
        <a href="#/product/${p.id}" aria-label="${esc(p.name)}">
          <img src="${esc(imgUrl(p.image_url))}" alt="${esc(p.name)}" loading="lazy" onerror="this.onerror=null;this.src='${PLACEHOLDER_IMG}'" />
        </a>
        ${out ? '<span class="product-tag out">OUT OF STOCK</span>' : p.is_featured ? '<span class="product-tag featured">★ FEATURED</span>' : low ? '<span class="product-tag low">LOW STOCK</span>' : ''}
        ${showWish ? `<button type="button" class="wish-btn ${wished ? 'active' : ''}" data-action="toggle-wish" data-wish-id="${p.id}" aria-label="${wished ? 'Remove from wishlist' : 'Add to wishlist'}">${wished ? '♥' : '♡'}</button>` : ''}
      </div>
      <div class="product-info">
        <div class="product-brand">${esc(p.brand || '')}</div>
        <a class="product-name" href="#/product/${p.id}">${esc(p.name)}</a>
        <div class="rating-line">
          ${ratingPill(p.rating)}
          <span class="rating-count">(${Number(p.rating_count || 0).toLocaleString('en-IN')})</span>
        </div>
        <div class="price-row">
          <span class="price">${money(p.price)}</span>
          ${p.original_price > p.price ? `<span class="mrp">${money(p.original_price)}</span><span class="off">${pct}% off</span>` : ''}
        </div>
        <div class="delivery-note">${out ? 'Currently unavailable' : 'Free delivery above ₹499'}</div>
      </div>
      <div class="product-actions">
        ${showAdd ? `<button type="button" class="btn btn-accent" data-action="add-cart" data-id="${p.id}" ${out ? 'disabled' : ''}>${out ? 'Out of Stock' : 'Add to Cart'}</button>` : ''}
        <button type="button" class="btn btn-amber" data-action="buy-now" data-id="${p.id}" ${out ? 'disabled' : ''}>Buy Now</button>
      </div>
    </article>`;
}

function productGrid(products, opts = {}) {
  if (!products || !products.length) return '';
  return `<div class="product-grid">${products.map((p) => productCard(p, opts)).join('')}</div>`;
}

function productGridSkeleton(count = 8) {
  let html = '';
  for (let i = 0; i < count; i++) {
    html += `<div class="skeleton-card"><div class="skeleton sk-img"></div><div class="skeleton sk-line"></div><div class="skeleton sk-line short"></div></div>`;
  }
  return `<div class="product-grid">${html}</div>`;
}

function loaderHtml(text = 'Loading...') {
  return `<div class="page-loader"><div class="spinner"></div><span>${esc(text)}</span></div>`;
}

/* ---------------------------- Cart totals (shared) ---------------------------- */
function computeCartTotals(items, coupon) {
  const subtotal = Math.round(items.reduce((s, i) => s + Number(i.price) * Number(i.quantity), 0) * 100) / 100;
  const mrpTotal = Math.round(items.reduce((s, i) => s + Number(i.original_price) * Number(i.quantity), 0) * 100) / 100;
  const mrpDiscount = Math.round((mrpTotal - subtotal) * 100) / 100;
  const couponDiscount = coupon ? Math.min(Number(coupon.discount) || 0, subtotal) : 0;
  const afterCoupon = Math.round((subtotal - couponDiscount) * 100) / 100;
  const deliveryFee = subtotal === 0 ? 0 : afterCoupon >= FREE_DELIVERY_ABOVE ? 0 : DELIVERY_FEE;
  const total = Math.round((afterCoupon + deliveryFee) * 100) / 100;
  return { count: items.reduce((s, i) => s + Number(i.quantity), 0), subtotal, mrpTotal, mrpDiscount, couponDiscount, deliveryFee, total };
}

function validateSavedCoupon(subtotal) {
  if (!state.coupon) return Promise.resolve(null);
  return api('/coupons/validate', { method: 'POST', body: { code: state.coupon.code, subtotal } })
    .then((res) => {
      state.coupon = { code: res.code, discount: res.discount, description: res.description };
      sessionStorage.setItem('ck_coupon', JSON.stringify(state.coupon));
      return state.coupon;
    })
    .catch(() => {
      state.coupon = null;
      sessionStorage.removeItem('ck_coupon');
      toast('Your saved coupon is no longer applicable and was removed.', 'info');
      return null;
    });
}
