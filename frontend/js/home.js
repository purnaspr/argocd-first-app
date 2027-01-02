'use strict';

/* ============================================================
   CloudKart Frontend — Home Page
   ============================================================ */

const HOME_SLIDES = [
  {
    tag: 'Big Savings Days',
    title: 'Up to 70% Off on Top Brands',
    sub: 'Mobiles, fashion, electronics & more — lowest prices of the season.',
    cta: 'Shop Now',
    href: '#/products?sort=discount',
    img: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1600&q=80',
  },
  {
    tag: 'Fashion Fest',
    title: 'Trending Styles from ₹299',
    sub: 'Fresh arrivals in ethnic wear, sneakers, watches and everyday fashion.',
    cta: 'Explore Fashion',
    href: '#/products?category=fashion',
    img: 'https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=1600&q=80',
  },
  {
    tag: 'Gadget Carnival',
    title: 'Smartphones & Laptops, Unbeatable Deals',
    sub: 'No-cost EMI, instant bank offers and free delivery on top tech.',
    cta: 'Shop Electronics',
    href: '#/products?category=electronics',
    img: 'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=1600&q=80',
  },
  {
    tag: 'Payday Sale',
    title: 'Extra 10% Off with WELCOME10',
    sub: 'Use code WELCOME10 on orders above ₹499. Limited period offer!',
    cta: 'Grab the Deal',
    href: '#/products?featured=true',
    img: 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?auto=format&fit=crop&w=1600&q=80',
  },
];

const HOME_PROMOS = [
  {
    cls: 'orange',
    emoji: '🔥',
    title: 'Deals of the Day',
    text: 'Hand-picked discounts refreshed daily. Grab them before they are gone!',
    href: '#/products?sort=discount',
    link: 'View Deals →',
  },
  {
    cls: 'blue',
    emoji: '📱',
    title: 'Mobiles & Tablets',
    text: 'Latest 5G smartphones with flagship cameras at the best prices.',
    href: '#/products?category=mobiles',
    link: 'Shop Mobiles →',
  },
  {
    cls: 'green',
    emoji: '🏠',
    title: 'Home & Kitchen',
    text: 'Make your home smarter with appliances, furniture and decor.',
    href: '#/products?category=home-furniture',
    link: 'Browse Home →',
  },
];

function clearHomeTimers() {
  if (state.heroTimer) {
    clearInterval(state.heroTimer);
    state.heroTimer = null;
  }
  if (state.countdownTimer) {
    clearInterval(state.countdownTimer);
    state.countdownTimer = null;
  }
}

function startDealCountdown() {
  const els = document.querySelectorAll('[data-deal-countdown]');
  if (!els.length) return;
  function tick() {
    const now = new Date();
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    let diff = Math.max(0, Math.floor((end - now) / 1000));
    const h = String(Math.floor(diff / 3600)).padStart(2, '0');
    diff %= 3600;
    const m = String(Math.floor(diff / 60)).padStart(2, '0');
    const s = String(diff % 60).padStart(2, '0');
    els.forEach((el) => {
      el.textContent = `${h} : ${m} : ${s}`;
    });
  }
  tick();
  if (state.countdownTimer) clearInterval(state.countdownTimer);
  state.countdownTimer = setInterval(tick, 1000);
}

function initHeroSlider() {
  const hero = document.querySelector('[data-hero]');
  if (!hero) return;
  const slides = Array.from(hero.querySelectorAll('.hero-slide'));
  const dots = Array.from(hero.querySelectorAll('.hero-dot'));
  if (slides.length <= 1) return;
  let index = 0;

  function go(next) {
    index = (next + slides.length) % slides.length;
    slides.forEach((s, i) => s.classList.toggle('active', i === index));
    dots.forEach((d, i) => d.classList.toggle('active', i === index));
  }

  hero.querySelectorAll('[data-hero-prev]').forEach((btn) => btn.addEventListener('click', () => go(index - 1)));
  hero.querySelectorAll('[data-hero-next]').forEach((btn) => btn.addEventListener('click', () => go(index + 1)));
  dots.forEach((dot, i) => dot.addEventListener('click', () => go(i)));

  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduced) {
    if (state.heroTimer) clearInterval(state.heroTimer);
    state.heroTimer = setInterval(() => go(index + 1), 5500);
  }
}

function compactNumber(value) {
  const n = Number(value) || 0;
  if (n >= 10000000) return (n / 10000000).toFixed(1).replace(/\.0$/, '') + ' Cr';
  if (n >= 100000) return (n / 100000).toFixed(1).replace(/\.0$/, '') + ' L';
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(n);
}

async function renderHomePage(root) {
  setTitle('');
  clearHomeTimers();
  renderCategoryNav('');

  root.innerHTML = loaderHtml('Loading the store...');

  let deals = [];
  let featured = [];
  let newest = [];
  let topRated = [];
  try {
    const [dealsRes, featuredRes, newestRes, topRes] = await Promise.all([
      api('/products?sort=discount&limit=10'),
      api('/products?featured=true&limit=8'),
      api('/products?sort=newest&limit=8'),
      api('/products?sort=rating&limit=8'),
    ]);
    deals = dealsRes.products || [];
    featured = featuredRes.products || [];
    newest = newestRes.products || [];
    topRated = topRes.products || [];
  } catch (err) {
    root.innerHTML = `
      <div class="container">
        <div class="empty-state" style="margin-top:20px">
          <div class="empty-emoji">😕</div>
          <h3>Could not load the store</h3>
          <p>${esc(err.message || 'Please try again in a moment.')}</p>
          <button class="btn btn-primary" data-action="reload">Retry</button>
        </div>
      </div>`;
    return;
  }

  const categoriesHtml = state.categories
    .map(
      (c) => `
        <a class="category-tile" href="#/products?category=${encodeURIComponent(c.slug)}">
          <span class="cat-icon">${esc(c.icon || CATEGORY_EMOJI[c.slug] || '🛍️')}</span>
          <span class="cat-name">${esc(c.name)}</span>
        </a>`
    )
    .join('');

  const slidesHtml = HOME_SLIDES.map(
    (s, i) => `
      <div class="hero-slide ${i === 0 ? 'active' : ''}" style="background-image:url('${s.img}')">
        <div class="hero-content">
          <span class="hero-tag">${esc(s.tag)}</span>
          <h1 class="hero-title">${esc(s.title)}</h1>
          <p class="hero-sub">${esc(s.sub)}</p>
          <a class="hero-cta" href="${s.href}">${esc(s.cta)} →</a>
        </div>
      </div>`
  ).join('');

  const dotsHtml = HOME_SLIDES.map(
    (s, i) => `<button type="button" class="hero-dot ${i === 0 ? 'active' : ''}" aria-label="Slide ${i + 1}"></button>`
  ).join('');

  root.innerHTML = `
    <div class="container home-page">
      <section class="hero" data-hero aria-label="Featured offers">
        ${slidesHtml}
        <button type="button" class="hero-arrow left" data-hero-prev aria-label="Previous slide">‹</button>
        <button type="button" class="hero-arrow right" data-hero-next aria-label="Next slide">›</button>
        <div class="hero-dots">${dotsHtml}</div>
      </section>

      <section class="category-strip" aria-label="Shop by category">
        ${categoriesHtml}
      </section>

      <section class="promo-grid" aria-label="Featured collections">
        ${HOME_PROMOS.map(
          (p) => `
            <a class="promo-card ${p.cls}" href="${p.href}">
              <span class="promo-emoji">${p.emoji}</span>
              <h3>${esc(p.title)}</h3>
              <p>${esc(p.text)}</p>
              <span class="promo-link">${esc(p.link)}</span>
            </a>`
        ).join('')}
      </section>

      <section class="section">
        <div class="section-head">
          <div class="section-title-group">
            <h2 class="section-title">🔥 Deals of the Day</h2>
            <span class="deal-timer">Ends in <span data-deal-countdown>00 : 00 : 00</span></span>
          </div>
          <a class="section-link" href="#/products?sort=discount">View All →</a>
        </div>
        ${productGrid(deals)}
      </section>

      <section class="section">
        <div class="section-head">
          <div class="section-title-group">
            <h2 class="section-title">⭐ Featured Picks</h2>
            <span class="section-sub">Hand-picked favourites from our catalog</span>
          </div>
          <a class="section-link" href="#/products?featured=true">View All →</a>
        </div>
        ${productGrid(featured)}
      </section>

      <section class="section">
        <div class="section-head">
          <div class="section-title-group">
            <h2 class="section-title">🆕 New Arrivals</h2>
            <span class="section-sub">Freshly added to CloudKart</span>
          </div>
          <a class="section-link" href="#/products?sort=newest">View All →</a>
        </div>
        ${productGrid(newest)}
      </section>

      <section class="section">
        <div class="section-head">
          <div class="section-title-group">
            <h2 class="section-title">🏆 Top Rated</h2>
            <span class="section-sub">Loved by thousands of customers</span>
          </div>
          <a class="section-link" href="#/products?sort=rating">View All →</a>
        </div>
        ${productGrid(topRated)}
      </section>

      <section class="trust-grid" aria-label="Why shop with CloudKart">
        <div class="trust-item">
          <span class="trust-icon">🚚</span>
          <div><strong>Free Delivery</strong><span>On orders above ₹499</span></div>
        </div>
        <div class="trust-item">
          <span class="trust-icon">↩️</span>
          <div><strong>Easy Returns</strong><span>7-day hassle-free returns</span></div>
        </div>
        <div class="trust-item">
          <span class="trust-icon">🔒</span>
          <div><strong>Secure Payments</strong><span>UPI, Cards, Net Banking &amp; COD</span></div>
        </div>
        <div class="trust-item">
          <span class="trust-icon">🏷️</span>
          <div><strong>Best Prices</strong><span>Coupons &amp; daily deals</span></div>
        </div>
      </section>
    </div>`;

  initHeroSlider();
  startDealCountdown();
}
