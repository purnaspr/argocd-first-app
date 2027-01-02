'use strict';

/* ============================================================
   CloudKart Frontend — Router & Global Event Handlers
   ============================================================ */

function renderNotFound(root) {
  setTitle('Page Not Found');
  root.innerHTML = `
    <div class="container" style="padding-top:24px">
      <div class="empty-state">
        <div class="empty-emoji">🧭</div>
        <h3>Page not found</h3>
        <p>The page you're looking for doesn't exist or may have been moved.</p>
        <a class="btn btn-accent" href="#/">Back to Home</a>
      </div>
    </div>`;
}

function readListingFilters(query) {
  return {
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
}

async function renderRoute() {
  const root = document.getElementById('app');
  if (!root) return;
  const { path, query } = parseHash();
  state.routeSeq += 1;

  // Reset page-level timers and scroll position
  clearHomeTimers();
  closeModal();
  window.scrollTo(0, 0);

  // Sync header search box
  const searchInput = document.getElementById('search-input');
  if (searchInput) searchInput.value = path === '/products' && query.search ? query.search : '';

  if (path === '/' || path === '') {
    await renderHomePage(root);
    return;
  }
  if (path === '/products') {
    await renderProductsPage(root, query);
    return;
  }
  let m = path.match(/^\/product\/(\d+)$/);
  if (m) {
    await renderProductPage(root, m[1], query);
    return;
  }
  if (path === '/cart') {
    await renderCartPage(root);
    return;
  }
  if (path === '/checkout') {
    await renderCheckoutPage(root, query);
    return;
  }
  if (path === '/orders') {
    await renderOrdersPage(root);
    return;
  }
  m = path.match(/^\/order\/(\d+)$/);
  if (m) {
    await renderOrderDetailPage(root, m[1], query);
    return;
  }
  if (path === '/wishlist') {
    await renderWishlistPage(root);
    return;
  }
  if (path === '/login') {
    await renderLoginPage(root, query);
    return;
  }
  if (path === '/account') {
    await renderAccountPage(root);
    return;
  }
  if (path === '/admin') {
    await renderAdminPage(root, query);
    return;
  }
  renderNotFound(root);
}

/* ---------------------------- Global event delegation ---------------------------- */
function setupGlobalHandlers() {
  document.addEventListener('click', async (e) => {
    const target = e.target.closest('[data-action], [data-scroll-target]');
    if (!target) return;
    const action = target.getAttribute('data-action');

    if (target.hasAttribute('data-scroll-target')) {
      const el = document.getElementById(target.getAttribute('data-scroll-target'));
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    if (action === 'toggle-wish') {
      e.preventDefault();
      const id = target.getAttribute('data-wish-id') || target.getAttribute('data-id');
      if (!id) return;
      await toggleWishlist(id);
      const { path } = parseHash();
      if (path === '/wishlist') await renderRoute();
      return;
    }

    if (action === 'add-cart') {
      e.preventDefault();
      const id = target.getAttribute('data-id');
      if (!id || target.disabled) return;
      target.disabled = true;
      const original = target.textContent;
      try {
        await addToCart(id, 1);
        target.textContent = '✓ Added';
        setTimeout(() => {
          if (document.body.contains(target)) {
            target.disabled = false;
            target.textContent = original;
          }
        }, 900);
      } catch (err) {
        toast(err.message, 'error');
        target.disabled = false;
        target.textContent = original;
      }
      return;
    }

    if (action === 'buy-now') {
      e.preventDefault();
      const id = target.getAttribute('data-id');
      if (!id || target.disabled) return;
      target.disabled = true;
      try {
        await addToCart(id, 1, { silent: true });
        if (!state.token) {
          toast('Please login to continue to checkout', 'info');
          navigate('#/login?redirect=' + encodeURIComponent('/checkout'));
        } else {
          navigate('#/checkout');
        }
      } catch (err) {
        toast(err.message, 'error');
        target.disabled = false;
      }
      return;
    }

    if (action === 'listing-page') {
      e.preventDefault();
      const page = parseInt(target.getAttribute('data-page'), 10);
      if (!page || target.disabled) return;
      const { query } = parseHash();
      const filters = readListingFilters(query);
      navigate(listingHash(filters, { page: page > 1 ? String(page) : '' }));
      return;
    }

    if (action === 'remove-filter') {
      e.preventDefault();
      const key = target.getAttribute('data-filter-key');
      const { query } = parseHash();
      const filters = readListingFilters(query);
      const overrides = { page: '' };
      if (key === 'category') overrides.category = '';
      if (key === 'search') overrides.search = '';
      if (key === 'brand') overrides.brand = '';
      if (key === 'rating') overrides.rating = '';
      if (key === 'min_price') overrides.min_price = '';
      if (key === 'max_price') overrides.max_price = '';
      if (key === 'featured') overrides.featured = '';
      navigate(listingHash(filters, overrides));
      return;
    }

    if (action === 'clear-all-filters') {
      e.preventDefault();
      const { query } = parseHash();
      const filters = readListingFilters(query);
      navigate(
        listingHash({
          search: filters.search,
          sort: filters.sort,
        })
      );
      return;
    }

    if (action === 'reload') {
      e.preventDefault();
      await renderRoute();
      return;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
}

/* ---------------------------- Boot ---------------------------- */
async function initApp() {
  await loadCategories();
  renderCategoryNav();

  const searchForm = document.getElementById('search-form');
  const searchInput = document.getElementById('search-input');
  if (searchForm && searchInput) {
    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = searchInput.value.trim();
      navigate(q ? '#/products?search=' + encodeURIComponent(q) : '#/products');
    });
  }

  setupGlobalHandlers();
  window.addEventListener('hashchange', renderRoute);

  if (state.token) {
    await Promise.all([loadCart(), loadWishlist()]);
  }
  updateHeader();
  await renderRoute();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
