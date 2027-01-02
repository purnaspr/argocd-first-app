'use strict';

/* ============================================================
   CloudKart Frontend — Product Listing & Product Detail
   ============================================================ */

const SORT_OPTIONS = [
  { value: 'popular', label: 'Popularity' },
  { value: 'price_asc', label: 'Price — Low to High' },
  { value: 'price_desc', label: 'Price — High to Low' },
  { value: 'discount', label: 'Discount' },
  { value: 'rating', label: 'Customer Rating' },
  { value: 'newest', label: 'Newest First' },
];

const LISTING_KEYS = ['category', 'search', 'brand', 'min_price', 'max_price', 'rating', 'featured', 'sort', 'page'];

function listingHash(filters, overrides = {}) {
  const merged = Object.assign({}, filters, overrides);
  const params = {};
  LISTING_KEYS.forEach((k) => {
    const v = merged[k];
    if (v !== undefined && v !== null && v !== '') params[k] = v;
  });
  if (params.sort === 'popular') delete params.sort;
  if (!params.page || String(params.page) === '1') delete params.page;
  const qs = buildQuery(params);
  return '#/products' + qs;
}

function filterChips(filters) {
  const chips = [];
  if (filters.category) {
    const cat = state.categories.find((c) => c.slug === filters.category);
    chips.push({ key: 'category', label: `Category: ${cat ? cat.name : filters.category}` });
  }
  if (filters.brand) chips.push({ key: 'brand', label: `Brand: ${filters.brand}` });
  if (filters.rating) chips.push({ key: 'rating', label: `${filters.rating}★ & above` });
  if (filters.min_price) chips.push({ key: 'min_price', label: `Min: ${money(filters.min_price)}` });
  if (filters.max_price) chips.push({ key: 'max_price', label: `Max: ${money(filters.max_price)}` });
  if (filters.featured === 'true') chips.push({ key: 'featured', label: 'Featured' });
  if (filters.search) chips.push({ key: 'search', label: `Search: "${filters.search}"` });
  return chips;
}

function paginationHtml(page, totalPages, filters) {
  if (totalPages <= 1) return '';
  const pages = new Set([1, totalPages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((p) => pages.add(p));
  if (page >= totalPages - 2) [totalPages - 1, totalPages - 2, totalPages - 3].forEach((p) => pages.add(p));
  const sorted = Array.from(pages).filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);

  let html = `<button type="button" class="page-btn" data-action="listing-page" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>‹ Prev</button>`;
  let last = 0;
  sorted.forEach((p) => {
    if (last && p - last > 1) html += `<span style="color:#878787;padding:0 2px">…</span>`;
    html += `<button type="button" class="page-btn ${p === page ? 'active' : ''}" data-action="listing-page" data-page="${p}">${p}</button>`;
    last = p;
  });
  html += `<button type="button" class="page-btn" data-action="listing-page" data-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>Next ›</button>`;
  return `<nav class="pagination" aria-label="Pagination">${html}</nav>`;
}

async function renderProductsPage(root, query) {
  clearHomeTimers();
  renderCategoryNav(query.category || '');

  const filters = {
    category: query.category || '',
    search: query.search || '',
    brand: query.brand || '',
    min_price: query.min_price || '',
    max_price: query.max_price || '',
    rating: query.rating || '',
    featured: query.featured || '',
    sort: query.sort || 'popular',
    page: parseInt(query.page, 10) || 1,
  };

  const cat = filters.category ? state.categories.find((c) => c.slug === filters.category) : null;
  let heading = 'All Products';
  if (cat) heading = cat.name;
  if (filters.search) heading = `Search results for "${filters.search}"`;
  if (filters.featured === 'true' && !cat) heading = 'Featured Picks';
  setTitle(heading);

  let data;
  try {
    const params = {
      category: filters.category,
      search: filters.search,
      sort: filters.sort,
      brand: filters.brand,
      min_price: filters.min_price,
      max_price: filters.max_price,
      rating: filters.rating,
      featured: filters.featured,
      page: filters.page,
      limit: 12,
    };
    data = await api('/products' + buildQuery(params));
  } catch (err) {
    root.innerHTML = `<div class="container"><div class="no-results" style="margin-top:20px"><h3>Something went wrong</h3><p>${esc(err.message)}</p><button class="btn btn-primary" data-action="reload" style="margin-top:12px">Retry</button></div></div>`;
    return;
  }

  // Clamp page if requested page is beyond totalPages
  if (data.page > data.totalPages && data.total > 0) {
    navigate(listingHash(filters, { page: data.totalPages }));
    return;
  }

  const chips = filterChips(filters);
  const hasFilters = Boolean(filters.brand || filters.rating || filters.min_price || filters.max_price || filters.category || filters.featured);

  // Preserve sort/search on category links in sidebar
  const catLinks = state.categories
    .map((c) => {
      const href = listingHash({ sort: filters.sort, search: filters.search, brand: filters.brand === '' ? '' : '' }, { category: c.slug });
      return `<a class="filter-cat-link ${filters.category === c.slug ? 'active' : ''}" href="${filters.category === c.slug ? listingHash({ sort: filters.sort, search: filters.search }, { category: '' }) : href}">
        ${esc(c.name)} <span style="color:#9aa3af">(${c.product_count})</span>
      </a>`;
    })
    .join('');

  const ratingValue = parseInt(filters.rating, 10) || 0;
  const minInput = filters.min_price || (data.priceRange ? Math.floor(data.priceRange.min) : '');
  const maxInput = filters.max_price || (data.priceRange ? Math.ceil(data.priceRange.max) : '');

  root.innerHTML = `
    <div class="container listing-page">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="#/">Home</a><span class="sep">›</span>
        ${cat ? `<a href="#/products">${esc(cat.name)}</a>` : `<span class="current">Products</span>`}
        ${filters.search ? `<span class="sep">›</span><span class="current">"${esc(filters.search)}"</span>` : ''}
      </nav>

      <div class="listing-layout">
        <aside class="filters-card" id="filters-card" aria-label="Filters">
          <div class="filters-head">
            <h3>Filters</h3>
            ${hasFilters ? `<a class="link-btn" style="font-size:12px" href="${listingHash({ sort: filters.sort, search: filters.search, category: filters.category })}">Clear All</a>` : ''}
          </div>

          <div class="filter-group">
            <div class="filter-title">Categories</div>
            <a class="filter-cat-link ${!filters.category ? 'active' : ''}" href="${listingHash({ sort: filters.sort, search: filters.search })}">All Categories</a>
            ${catLinks}
          </div>

          <div class="filter-group">
            <div class="filter-title">Brands</div>
            <div class="filter-list">
              ${
                data.brands.length
                  ? data.brands
                      .map(
                        (b) => `<label class="filter-option"><input type="radio" name="brand" value="${esc(b)}" data-filter-brand ${filters.brand === b ? 'checked' : ''} /> ${esc(b)}</label>`
                      )
                      .join('')
                  : '<span style="font-size:12.5px;color:#878787">No brands</span>'
              }
              ${filters.brand ? `<button type="button" class="link-btn" style="font-size:12px;text-align:left;margin-top:4px" data-clear-brand>Clear brand</button>` : ''}
            </div>
          </div>

          <div class="filter-group">
            <div class="filter-title">Price Range</div>
            <div class="price-inputs">
              <input class="input" type="number" min="0" id="filter-min-price" placeholder="Min" value="${esc(filters.min_price || '')}" aria-label="Minimum price" />
              <span style="color:#878787">to</span>
              <input class="input" type="number" min="0" id="filter-max-price" placeholder="Max" value="${esc(filters.max_price || '')}" aria-label="Maximum price" />
            </div>
            <div class="form-hint">Available: ${money(minInput)} – ${money(maxInput)}</div>
            <div class="filter-actions">
              <button type="button" class="btn btn-primary btn-sm" data-action="apply-price">Apply</button>
            </div>
          </div>

          <div class="filter-group">
            <div class="filter-title">Customer Rating</div>
            <div class="filter-list">
              ${[4, 3, 2]
                .map(
                  (r) => `<label class="filter-option"><input type="radio" name="rating" value="${r}" data-filter-rating ${String(ratingValue) === String(r) ? 'checked' : ''} /> ${r}★ &amp; above</label>`
                )
                .join('')}
              ${ratingValue ? `<button type="button" class="link-btn" style="font-size:12px;text-align:left;margin-top:4px" data-clear-rating>Clear rating</button>` : ''}
            </div>
          </div>

          <div class="filter-group">
            <div class="filter-title">Offers</div>
            <label class="filter-option"><input type="checkbox" data-filter-featured ${filters.featured === 'true' ? 'checked' : ''} /> Featured products only</label>
          </div>
        </aside>

        <div class="listing-main">
          <div class="listing-topbar">
            <div>
              <h1 class="listing-title">${esc(heading)}</h1>
              <div class="results-count">Showing ${data.total === 0 ? 0 : (data.page - 1) * data.limit + 1}–${Math.min(data.page * data.limit, data.total)} of ${data.total} product${data.total === 1 ? '' : 's'}</div>
            </div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <button type="button" class="btn btn-outline-gray btn-sm mobile-filter-btn" data-action="toggle-filters">☰ Filters${hasFilters ? ' •' : ''}</button>
              <div class="sort-wrap">
                <label for="sort-select">Sort By</label>
                <select class="sort-select" id="sort-select" aria-label="Sort products">
                  ${SORT_OPTIONS.map((o) => `<option value="${o.value}" ${filters.sort === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
                </select>
              </div>
            </div>
          </div>

          ${
            chips.length
              ? `<div class="active-filters">
                  ${chips
                    .map(
                      (c) => `<span class="filter-chip">${esc(c.label)}<button type="button" data-action="remove-filter" data-filter-key="${c.key}" aria-label="Remove ${esc(c.label)}">✕</button></span>`
                    )
                    .join('')}
                  <button type="button" class="link-btn" style="font-size:12.5px" data-action="clear-all-filters">Clear all</button>
                </div>`
              : ''
          }

          ${
            data.products.length
              ? productGrid(data.products) + paginationHtml(data.page, data.totalPages, filters)
              : `<div class="no-results">
                  <div class="empty-emoji">🔍</div>
                  <h3>No products found</h3>
                  <p>Try changing your filters or search keywords.</p>
                  <button type="button" class="btn btn-primary" data-action="clear-all-filters">Clear Filters</button>
                </div>`
          }
        </div>
      </div>
    </div>`;

  bindListingHandlers(root, filters);
}

function bindListingHandlers(root, filters) {
  const sortSelect = root.querySelector('#sort-select');
  if (sortSelect) {
    sortSelect.addEventListener('change', () => {
      navigate(listingHash(filters, { sort: sortSelect.value, page: '' }));
    });
  }

  root.querySelectorAll('[data-filter-brand]').forEach((input) => {
    input.addEventListener('change', () => navigate(listingHash(filters, { brand: input.value, page: '' })));
  });
  root.querySelectorAll('[data-filter-rating]').forEach((input) => {
    input.addEventListener('change', () => navigate(listingHash(filters, { rating: input.value, page: '' })));
  });
  const featured = root.querySelector('[data-filter-featured]');
  if (featured) {
    featured.addEventListener('change', () => navigate(listingHash(filters, { featured: featured.checked ? 'true' : '', page: '' })));
  }
  const clearBrand = root.querySelector('[data-clear-brand]');
  if (clearBrand) clearBrand.addEventListener('click', () => navigate(listingHash(filters, { brand: '', page: '' })));
  const clearRating = root.querySelector('[data-clear-rating]');
  if (clearRating) clearRating.addEventListener('click', () => navigate(listingHash(filters, { rating: '', page: '' })));

  const applyPrice = root.querySelector('[data-action="apply-price"]');
  if (applyPrice) {
    applyPrice.addEventListener('click', () => {
      const min = (root.querySelector('#filter-min-price') || {}).value || '';
      const max = (root.querySelector('#filter-max-price') || {}).value || '';
      if (min && max && Number(min) > Number(max)) {
        toast('Minimum price cannot be greater than maximum price', 'error');
        return;
      }
      navigate(listingHash(filters, { min_price: min.trim(), max_price: max.trim(), page: '' }));
    });
  }

  const toggle = root.querySelector('[data-action="toggle-filters"]');
  if (toggle) {
    toggle.addEventListener('click', () => {
      const card = root.querySelector('#filters-card');
      if (card) card.classList.toggle('open');
    });
  }
}

/* ============================================================
   Product Detail Page
   ============================================================ */
async function renderProductPage(root, id, query) {
  clearHomeTimers();
  let data;
  try {
    data = await api('/products/' + encodeURIComponent(id));
  } catch (err) {
    root.innerHTML = `
      <div class="container pdp-page">
        <div class="empty-state" style="margin-top:20px">
          <div class="empty-emoji">${err.status === 404 ? '🔍' : '😕'}</div>
          <h3>${err.status === 404 ? 'Product not found' : 'Could not load product'}</h3>
          <p>${esc(err.message)}</p>
          <a class="btn btn-primary" href="#/products">Browse Products</a>
        </div>
      </div>`;
    return;
  }

  const p = data.product;
  const reviews = data.reviews || [];
  const related = data.related || [];
  const breakdown = data.rating_breakdown || {};
  const pct = discountPct(p.price, p.original_price);
  const out = Number(p.stock) <= 0;
  const low = !out && Number(p.stock) < 10;
  const wished = isWished(p.id);
  const gallery = [p.image_url].concat(Array.isArray(p.images) ? p.images : []).filter(Boolean);
  const uniqueGallery = Array.from(new Set(gallery));
  const highlights = Array.isArray(p.highlights) ? p.highlights : [];
  const maxQty = Math.max(1, Math.min(Number(p.stock) || 1, 10));

  setTitle(p.name);
  renderCategoryNav(p.category_slug || '');

  const totalReviews = Object.values(breakdown).reduce((a, b) => a + Number(b || 0), 0);
  const myReview = state.user ? reviews.find((r) => Number(r.user_id) === Number(state.user.id)) : null;

  let breakdownHtml = '';
  for (let star = 5; star >= 1; star--) {
    const count = Number(breakdown[star] || 0);
    const width = totalReviews ? Math.round((count / totalReviews) * 100) : 0;
    breakdownHtml += `
      <div class="rating-bar-row">
        <span style="width:26px">${star}★</span>
        <div class="rating-bar"><div class="rating-bar-fill" style="width:${width}%"></div></div>
        <span style="width:30px;text-align:right">${count}</span>
      </div>`;
  }

  const reviewsHtml = reviews.length
    ? reviews
        .map(
          (r) => `
          <div class="review-item">
            <div class="review-head">
              <div class="review-avatar">${esc(initials(r.user_name))}</div>
              <div class="review-meta">
                <strong>${esc(r.user_name)}</strong>
                ${state.user && Number(r.user_id) === Number(state.user.id) ? '<span class="badge badge-blue">You</span>' : ''}
                <span class="rating-pill">${Number(r.rating)} ★</span>
                <time>${formatDate(r.created_at)}</time>
              </div>
            </div>
            ${r.title ? `<div class="review-title">${esc(r.title)}</div>` : ''}
            ${r.comment ? `<div class="review-comment">${esc(r.comment)}</div>` : ''}
          </div>`
        )
        .join('')
    : `<p style="color:#878787;font-size:13.5px">No reviews yet. Be the first to review this product!</p>`;

  const reviewFormHtml = state.user
    ? `
      <div class="review-form" id="review-form">
        <h4>${myReview ? 'Update your review' : 'Write a review'}</h4>
        <form id="review-form-el">
          <div class="form-group">
            <label>Your rating</label>
            <div class="star-input" role="radiogroup" aria-label="Rating">
              ${[5, 4, 3, 2, 1]
                .map(
                  (n) => `<input type="radio" id="star-${n}" name="rating" value="${n}" ${myReview && Number(myReview.rating) === n ? 'checked' : ''} /><label for="star-${n}" title="${n} star${n > 1 ? 's' : ''}">★</label>`
                )
                .join('')}
            </div>
          </div>
          <div class="form-group">
            <label for="review-title">Title (optional)</label>
            <input class="input" id="review-title" maxlength="140" placeholder="Summarise your experience" value="${esc(myReview ? myReview.title || '' : '')}" />
          </div>
          <div class="form-group">
            <label for="review-comment">Your review</label>
            <textarea class="textarea" id="review-comment" maxlength="2000" placeholder="What did you like or dislike? How was the quality?">${esc(myReview ? myReview.comment || '' : '')}</textarea>
          </div>
          <div class="form-error" id="review-error"></div>
          <button type="submit" class="btn btn-primary">${myReview ? 'Update Review' : 'Submit Review'}</button>
        </form>
      </div>`
    : `
      <div class="login-cta-inline">
        <span>Login to rate and review this product.</span>
        <a class="btn btn-outline btn-sm" href="#/login?redirect=${encodeURIComponent('/product/' + p.id)}">Login to Review</a>
      </div>`;

  root.innerHTML = `
    <div class="container pdp-page">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="#/">Home</a><span class="sep">›</span>
        ${p.category_slug ? `<a href="#/products?category=${encodeURIComponent(p.category_slug)}">${esc(p.category)}</a><span class="sep">›</span>` : ''}
        <span class="current">${esc(p.name)}</span>
      </nav>

      <div class="pdp-card">
        <div class="pdp-layout">
          <div class="pdp-gallery">
            <div class="pdp-image">
              <img id="pdp-main-image" src="${esc(imgUrl(uniqueGallery[0]))}" alt="${esc(p.name)}" onerror="this.onerror=null;this.src='${PLACEHOLDER_IMG}'" />
              <button type="button" class="wish-btn ${wished ? 'active' : ''}" data-action="toggle-wish" data-wish-id="${p.id}" aria-label="${wished ? 'Remove from wishlist' : 'Add to wishlist'}">${wished ? '♥' : '♡'}</button>
            </div>
            ${
              uniqueGallery.length > 1
                ? `<div class="pdp-thumbs">${uniqueGallery
                    .slice(0, 6)
                    .map(
                      (src, i) => `<button type="button" class="pdp-thumb ${i === 0 ? 'active' : ''}" data-pdp-thumb="${esc(src)}" aria-label="View image ${i + 1}"><img src="${esc(src)}" alt="${esc(p.name)} image ${i + 1}" onerror="this.onerror=null;this.src='${PLACEHOLDER_IMG}'" /></button>`
                    )
                    .join('')}</div>`
                : ''
            }
          </div>

          <div class="pdp-info">
            <div class="pdp-brand-line">
              <span class="pdp-brand">${esc(p.brand || '')}</span>
              ${p.category ? `<span class="pdp-category">• ${esc(p.category)}</span>` : ''}
            </div>
            <h1 class="pdp-title">${esc(p.name)}</h1>
            <div class="pdp-rating-line">
              ${ratingPill(p.rating)}
              <span class="rating-count">${Number(p.rating_count || 0).toLocaleString('en-IN')} ratings &amp; ${reviews.length} review${reviews.length === 1 ? '' : 's'}</span>
              ${p.is_featured ? '<span class="badge badge-yellow">★ Featured</span>' : ''}
            </div>

            <div class="pdp-price-block">
              <span class="pdp-price">${money(p.price)}</span>
              ${p.original_price > p.price ? `<span class="pdp-mrp">${money(p.original_price)}</span><span class="pdp-off">${pct}% off</span>` : ''}
            </div>
            <div class="tax-note">Inclusive of all taxes • Prices in INR</div>

            <div class="stock-line">
              ${out ? '<span class="out-stock">✕ Out of Stock</span>' : `<span class="in-stock">✓ In Stock</span>${low ? `<span class="low-stock">Only ${p.stock} left!</span>` : ''}`}
            </div>

            <div class="offer-box">
              <h4>Available Offers</h4>
              <ul class="offer-list">
                <li><b>WELCOME10</b> — Get 10% off up to ₹150 on orders above ₹499</li>
                <li><b>FLAT500</b> — Flat ₹500 off on orders above ₹4,999</li>
                <li><b>MEGA20</b> — Get 20% off up to ₹2,000 on orders above ₹2,999</li>
                <li><b>Free Delivery</b> — On orders above ₹499 • Cash on Delivery available</li>
              </ul>
            </div>

            ${
              highlights.length
                ? `<div class="pdp-highlights"><h4>Highlights</h4><ul>${highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul></div>`
                : ''
            }

            <div class="pdp-buy-row">
              <span class="qty-label">Quantity</span>
              <div class="qty-stepper" aria-label="Quantity selector">
                <button type="button" data-pdp-qty="dec" aria-label="Decrease quantity" ${out ? 'disabled' : ''}>−</button>
                <span id="pdp-qty">1</span>
                <button type="button" data-pdp-qty="inc" aria-label="Increase quantity" ${out ? 'disabled' : ''}>+</button>
              </div>
              <span style="font-size:12px;color:#878787">${out ? '' : `Max ${maxQty} per order`}</span>
            </div>

            <div class="pdp-actions">
              <button type="button" class="btn btn-amber" id="pdp-add-cart" ${out ? 'disabled' : ''}>🛒 Add to Cart</button>
              <button type="button" class="btn btn-accent" id="pdp-buy-now" ${out ? 'disabled' : ''}>⚡ Buy Now</button>
            </div>

            <div class="pincode-box">
              <div style="font-size:12.5px;font-weight:600;color:#4a4a4a;margin-bottom:6px">Check delivery availability</div>
              <div class="pincode-row">
                <input class="input" id="pincode-input" type="text" inputmode="numeric" maxlength="6" placeholder="Enter 6-digit pincode" />
                <button type="button" class="btn btn-outline-gray btn-sm" id="pincode-check">Check</button>
              </div>
              <div class="pincode-result" id="pincode-result"></div>
            </div>

            <div class="pdp-meta">
              <span><strong>Brand:</strong> ${esc(p.brand || '—')}</span>
              <span><strong>Category:</strong> ${esc(p.category || '—')}</span>
              <span><strong>Sold by:</strong> CloudKart Retail</span>
            </div>
          </div>
        </div>
      </div>

      <section class="pdp-section">
        <h3>Product Details</h3>
        <div class="desc-grid">
          <div>
            <p class="pdp-description">${esc(p.description || 'No description available.')}</p>
          </div>
          <div>
            <table class="spec-table">
              <tbody>
                <tr><td>Brand</td><td>${esc(p.brand || '—')}</td></tr>
                <tr><td>Category</td><td>${esc(p.category || '—')}</td></tr>
                <tr><td>Selling Price</td><td>${money(p.price)}</td></tr>
                <tr><td>MRP</td><td>${money(p.original_price)}</td></tr>
                <tr><td>Discount</td><td>${pct ? `${pct}% off` : '—'}</td></tr>
                <tr><td>Customer Rating</td><td>${Number(p.rating).toFixed(1)} ★ (${Number(p.rating_count || 0).toLocaleString('en-IN')} ratings)</td></tr>
                <tr><td>Stock</td><td>${out ? 'Out of stock' : `${p.stock} unit${p.stock === 1 ? '' : 's'} available`}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section class="pdp-section" id="reviews">
        <h3>Ratings &amp; Reviews</h3>
        <div class="pdp-reviews-layout">
          <div class="rating-summary">
            <div class="rating-big">${Number(p.rating).toFixed(1)}<span style="font-size:18px;color:#878787"> / 5</span></div>
            <div class="rating-stars">${starsHtml(p.rating)}</div>
            <p>${Number(p.rating_count || 0).toLocaleString('en-IN')} ratings &amp; ${reviews.length} review${reviews.length === 1 ? '' : 's'}</p>
            <div class="rating-bars">${breakdownHtml}</div>
          </div>
          <div>
            ${reviewFormHtml}
            <div>${reviewsHtml}</div>
          </div>
        </div>
      </section>

      ${
        related.length
          ? `<section class="section" style="margin-top:22px">
              <div class="section-head">
                <div class="section-title-group">
                  <h2 class="section-title">Similar Products</h2>
                  <span class="section-sub">More from ${esc(p.category || 'this category')}</span>
                </div>
                ${p.category_slug ? `<a class="section-link" href="#/products?category=${encodeURIComponent(p.category_slug)}">View All →</a>` : ''}
              </div>
              ${productGrid(related)}
            </section>`
          : ''
      }
    </div>`;

  bindProductHandlers(root, p, maxQty);
}

function bindProductHandlers(root, p, maxQty) {
  let qty = 1;
  const qtyEl = root.querySelector('#pdp-qty');
  const out = Number(p.stock) <= 0;

  root.querySelectorAll('[data-pdp-qty]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (out) return;
      if (btn.getAttribute('data-pdp-qty') === 'inc') qty = Math.min(maxQty, qty + 1);
      else qty = Math.max(1, qty - 1);
      if (qtyEl) qtyEl.textContent = String(qty);
    });
  });

  root.querySelectorAll('[data-pdp-thumb]').forEach((thumb) => {
    thumb.addEventListener('click', () => {
      const src = thumb.getAttribute('data-pdp-thumb');
      const main = root.querySelector('#pdp-main-image');
      if (main && src) main.src = src;
      root.querySelectorAll('.pdp-thumb').forEach((t) => t.classList.toggle('active', t === thumb));
    });
  });

  const addBtn = root.querySelector('#pdp-add-cart');
  if (addBtn) {
    addBtn.addEventListener('click', async () => {
      addBtn.disabled = true;
      try {
        await addToCart(p.id, qty);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        addBtn.disabled = false;
      }
    });
  }

  const buyBtn = root.querySelector('#pdp-buy-now');
  if (buyBtn) {
    buyBtn.addEventListener('click', async () => {
      buyBtn.disabled = true;
      try {
        await addToCart(p.id, qty, { silent: true });
        if (!state.token) {
          toast('Please login to continue to checkout', 'info');
          navigate('#/login?redirect=' + encodeURIComponent('/checkout'));
        } else {
          navigate('#/checkout');
        }
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        buyBtn.disabled = false;
      }
    });
  }

  const pinBtn = root.querySelector('#pincode-check');
  if (pinBtn) {
    pinBtn.addEventListener('click', () => {
      const input = root.querySelector('#pincode-input');
      const result = root.querySelector('#pincode-result');
      const value = (input ? input.value : '').trim();
      if (!/^\d{6}$/.test(value)) {
        if (result) {
          result.className = 'pincode-result error';
          result.textContent = 'Please enter a valid 6-digit pincode.';
        }
        return;
      }
      const days = 2 + (Number(value[5]) % 4);
      const eta = new Date(Date.now() + days * 86400000);
      const etaText = eta.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
      if (result) {
        result.className = 'pincode-result';
        result.innerHTML = `<strong>✓ Delivering to ${esc(value)}</strong> — Estimated delivery by ${esc(etaText)}${Number(p.price) >= 499 ? ' • Free Delivery' : ' • ₹49 delivery fee'}`;
      }
    });
  }

  const form = root.querySelector('#review-form-el');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errorEl = root.querySelector('#review-error');
      const ratingInput = form.querySelector('input[name="rating"]:checked');
      const title = (form.querySelector('#review-title') || {}).value || '';
      const comment = (form.querySelector('#review-comment') || {}).value || '';
      if (!ratingInput) {
        if (errorEl) errorEl.textContent = 'Please select a rating from 1 to 5 stars.';
        return;
      }
      const btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        const res = await api(`/products/${p.id}/reviews`, {
          method: 'POST',
          body: { rating: Number(ratingInput.value), title: title.trim(), comment: comment.trim() },
        });
        toast(res.message || 'Review submitted', 'success');
        await renderProductPage(root, p.id, {});
        const reviewsSection = document.getElementById('reviews');
        if (reviewsSection) reviewsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (err) {
        if (errorEl) errorEl.textContent = err.message;
        toast(err.message, 'error');
        if (btn) btn.disabled = false;
      }
    });
  }
}
