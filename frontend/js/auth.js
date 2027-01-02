'use strict';

/* ============================================================
   CloudKart Frontend — Login / Register & Account
   ============================================================ */

function afterAuthRedirect(query) {
  const redirect = query && query.redirect ? String(query.redirect) : '/';
  const safe = redirect.startsWith('/') ? redirect : '/' + redirect;
  navigate('#' + safe);
}

async function onAuthSuccess(res, query, greeting) {
  saveAuth(res.token, res.user);
  // Merge guest cart into the user's DB cart
  const guestItems = getGuestCart();
  if (guestItems.length) {
    try {
      await api('/cart/merge', { method: 'POST', body: { items: guestItems } });
      localStorage.removeItem('ck_guest_cart');
    } catch (err) {
      /* ignore merge errors */
    }
  }
  await Promise.all([loadCart(), loadWishlist()]);
  updateHeader();
  toast(greeting || `Welcome, ${res.user.name}!`, 'success');
  afterAuthRedirect(query);
}

function loginRedirectHash(redirect) {
  return '#/login' + (redirect ? '?redirect=' + encodeURIComponent(redirect) : '');
}

async function renderLoginPage(root, query) {
  setTitle('Login');
  clearHomeTimers();
  renderCategoryNav('');

  if (state.token && state.user) {
    afterAuthRedirect(query);
    return;
  }

  root.innerHTML = `
    <div class="container auth-page">
      <div class="auth-panel">
        <div class="auth-brand-side">
          <span class="auth-brand-badge">CloudKart Store</span>
          <h2>Looks like you're new here!</h2>
          <p>Sign up or login to get access to your Orders, Wishlist, saved addresses and personalised recommendations.</p>
          <ul>
            <li>✓ Track your orders in real time</li>
            <li>✓ Save favourites to your wishlist</li>
            <li>✓ Apply coupons &amp; get free delivery above ₹499</li>
            <li>✓ Secure payments — UPI, Cards, Net Banking &amp; COD</li>
          </ul>
        </div>
        <div class="auth-form-side">
          <div class="auth-tabs" role="tablist">
            <a href="#" class="auth-tab active" id="tab-login" data-auth-tab="login" role="tab">Login</a>
            <a href="#" class="auth-tab" id="tab-register" data-auth-tab="register" role="tab">Create Account</a>
          </div>

          <div id="auth-panel-login">
            <h2 class="auth-heading">Login</h2>
            <p class="auth-sub">Get access to your Orders, Wishlist and Recommendations</p>
            <form id="login-form" novalidate>
              <div class="form-group">
                <label for="login-email">Email</label>
                <input class="input" id="login-email" name="email" type="email" placeholder="Enter your email" autocomplete="email" required />
              </div>
              <div class="form-group">
                <label for="login-password">Password</label>
                <input class="input" id="login-password" name="password" type="password" placeholder="Enter your password" autocomplete="current-password" required />
              </div>
              <div class="form-error" id="login-error"></div>
              <button type="submit" class="btn btn-accent btn-block btn-lg" id="login-submit">Login</button>
            </form>
            <div class="demo-creds">
              <p><b>Demo accounts</b> (click to login instantly):</p>
              <div class="demo-cred-btns">
                <button type="button" class="demo-cred-btn" data-demo-email="demo@cloudkart.com" data-demo-pass="Demo@123">👤 Customer Demo</button>
                <button type="button" class="demo-cred-btn" data-demo-email="admin@cloudkart.com" data-demo-pass="Admin@123">⚙️ Admin Demo</button>
              </div>
              <p style="margin:8px 0 0">Customer: demo@cloudkart.com / Demo@123 &nbsp;•&nbsp; Admin: admin@cloudkart.com / Admin@123</p>
            </div>
          </div>

          <div id="auth-panel-register" style="display:none">
            <h2 class="auth-heading">Create Account</h2>
            <p class="auth-sub">Join CloudKart and start shopping in seconds</p>
            <form id="register-form" novalidate>
              <div class="form-group">
                <label for="reg-name">Full Name</label>
                <input class="input" id="reg-name" name="name" placeholder="Enter your full name" autocomplete="name" required />
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label for="reg-email">Email</label>
                  <input class="input" id="reg-email" name="email" type="email" placeholder="you@example.com" autocomplete="email" required />
                </div>
                <div class="form-group">
                  <label for="reg-phone">Phone (optional)</label>
                  <input class="input" id="reg-phone" name="phone" placeholder="9876543210" inputmode="tel" autocomplete="tel" />
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label for="reg-password">Password</label>
                  <input class="input" id="reg-password" name="password" type="password" placeholder="Minimum 6 characters" autocomplete="new-password" required />
                </div>
                <div class="form-group">
                  <label for="reg-confirm">Confirm Password</label>
                  <input class="input" id="reg-confirm" name="confirm" type="password" placeholder="Re-enter password" autocomplete="new-password" required />
                </div>
              </div>
              <div class="form-error" id="register-error"></div>
              <button type="submit" class="btn btn-accent btn-block btn-lg" id="register-submit">Create Account</button>
            </form>
          </div>

          <div class="auth-switch">
            <span id="auth-switch-text">New to CloudKart?</span>
            <a href="#" class="link-btn" id="auth-switch-link" data-auth-tab="register">Create an account</a>
          </div>
        </div>
      </div>
    </div>`;

  const loginPanel = root.querySelector('#auth-panel-login');
  const registerPanel = root.querySelector('#auth-panel-register');
  const tabLogin = root.querySelector('#tab-login');
  const tabRegister = root.querySelector('#tab-register');
  const switchText = root.querySelector('#auth-switch-text');
  const switchLink = root.querySelector('#auth-switch-link');

  function showTab(tab) {
    const isLogin = tab === 'login';
    loginPanel.style.display = isLogin ? '' : 'none';
    registerPanel.style.display = isLogin ? 'none' : '';
    tabLogin.classList.toggle('active', isLogin);
    tabRegister.classList.toggle('active', !isLogin);
    switchText.textContent = isLogin ? 'New to CloudKart?' : 'Already have an account?';
    switchLink.textContent = isLogin ? 'Create an account' : 'Login';
    switchLink.setAttribute('data-auth-tab', isLogin ? 'register' : 'login');
  }
  tabLogin.addEventListener('click', (e) => {
    e.preventDefault();
    showTab('login');
  });
  tabRegister.addEventListener('click', (e) => {
    e.preventDefault();
    showTab('register');
  });
  switchLink.addEventListener('click', (e) => {
    e.preventDefault();
    showTab(switchLink.getAttribute('data-auth-tab'));
  });

  const loginForm = root.querySelector('#login-form');
  const loginError = root.querySelector('#login-error');
  const loginSubmit = root.querySelector('#login-submit');

  async function doLogin(email, password) {
    loginError.textContent = '';
    if (!email || !password) {
      loginError.textContent = 'Please enter your email and password.';
      return;
    }
    loginSubmit.disabled = true;
    loginSubmit.textContent = 'Logging in...';
    try {
      const res = await api('/auth/login', { method: 'POST', body: { email, password }, skipAuthReset: true });
      await onAuthSuccess(res, query, `Welcome back, ${res.user.name}!`);
    } catch (err) {
      loginError.textContent = err.message;
      loginSubmit.disabled = false;
      loginSubmit.textContent = 'Login';
    }
  }

  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    doLogin(
      (root.querySelector('#login-email').value || '').trim(),
      root.querySelector('#login-password').value || ''
    );
  });

  root.querySelectorAll('.demo-cred-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      root.querySelector('#login-email').value = btn.getAttribute('data-demo-email');
      root.querySelector('#login-password').value = btn.getAttribute('data-demo-pass');
      doLogin(btn.getAttribute('data-demo-email'), btn.getAttribute('data-demo-pass'));
    });
  });

  const registerForm = root.querySelector('#register-form');
  const registerError = root.querySelector('#register-error');
  const registerSubmit = root.querySelector('#register-submit');
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    registerError.textContent = '';
    const name = (root.querySelector('#reg-name').value || '').trim();
    const email = (root.querySelector('#reg-email').value || '').trim();
    const phone = (root.querySelector('#reg-phone').value || '').trim();
    const password = root.querySelector('#reg-password').value || '';
    const confirm = root.querySelector('#reg-confirm').value || '';

    if (name.length < 2) return (registerError.textContent = 'Please enter your full name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return (registerError.textContent = 'Please enter a valid email address.');
    if (password.length < 6) return (registerError.textContent = 'Password must be at least 6 characters.');
    if (password !== confirm) return (registerError.textContent = 'Passwords do not match.');

    registerSubmit.disabled = true;
    registerSubmit.textContent = 'Creating account...';
    try {
      const res = await api('/auth/register', { method: 'POST', body: { name, email, phone, password }, skipAuthReset: true });
      await onAuthSuccess(res, query, `Account created — welcome to CloudKart, ${res.user.name}!`);
    } catch (err) {
      registerError.textContent = err.message;
      registerSubmit.disabled = false;
      registerSubmit.textContent = 'Create Account';
    }
  });
}

/* ---------------------------- Account Page ---------------------------- */
async function renderAccountPage(root) {
  setTitle('My Account');
  clearHomeTimers();
  renderCategoryNav('');

  if (!state.token) {
    navigate(loginRedirectHash('/account'));
    return;
  }

  root.innerHTML = loaderHtml('Loading your account...');

  let addresses = [];
  let orderCount = 0;
  try {
    const [addrRes, ordersRes, meRes] = await Promise.all([api('/addresses'), api('/orders'), api('/auth/me')]);
    addresses = addrRes.addresses || [];
    orderCount = (ordersRes.orders || []).length;
    if (meRes.user) {
      state.user = meRes.user;
      localStorage.setItem('ck_user', JSON.stringify(meRes.user));
      updateHeader();
    }
  } catch (err) {
    if (err.status === 401) return;
    root.innerHTML = `<div class="container account-page"><div class="empty-state"><div class="empty-emoji">😕</div><h3>Could not load account</h3><p>${esc(err.message)}</p><button class="btn btn-primary" data-action="reload">Retry</button></div></div>`;
    return;
  }
  state.addresses = addresses;
  const user = state.user;

  root.innerHTML = `
    <div class="container account-page">
      <h1 class="page-title">My Account</h1>
      <div class="page-sub">Manage your profile, addresses and account settings</div>

      <div class="account-layout">
        <aside class="account-sidebar">
          <div class="profile-mini">
            <div class="avatar-lg">${esc(initials(user.name))}</div>
            <div>
              <strong>${esc(user.name)}</strong>
              <span>${esc(user.email)}</span>
            </div>
          </div>
          <nav class="account-nav">
            <button type="button" data-scroll-target="account-profile">👤 Profile Details</button>
            <button type="button" data-scroll-target="account-addresses">📍 Saved Addresses <span class="badge badge-gray" style="margin-left:auto">${addresses.length}</span></button>
            <a href="#/orders">📦 My Orders <span class="badge badge-gray" style="margin-left:auto">${orderCount}</span></a>
            <a href="#/wishlist">♡ My Wishlist</a>
            ${isAdmin() ? '<a href="#/admin">⚙️ Admin Dashboard</a>' : ''}
            <button type="button" class="logout-btn" id="account-logout-btn">🚪 Logout</button>
          </nav>
        </aside>

        <div>
          <section class="account-section" id="account-profile">
            <h3>Profile Details</h3>
            <form id="profile-form" novalidate>
              <div class="form-row">
                <div class="form-group">
                  <label for="acc-name">Full Name</label>
                  <input class="input" id="acc-name" value="${esc(user.name || '')}" required />
                </div>
                <div class="form-group">
                  <label for="acc-phone">Phone Number</label>
                  <input class="input" id="acc-phone" value="${esc(user.phone || '')}" placeholder="10-digit mobile number" inputmode="tel" />
                </div>
              </div>
              <div class="form-group">
                <label for="acc-email">Email</label>
                <input class="input" id="acc-email" value="${esc(user.email || '')}" disabled style="background:#f5f6f8;color:#878787" />
                <div class="form-hint">Email cannot be changed. Member since ${formatDate(user.created_at)}</div>
              </div>
              <div class="form-error" id="profile-error"></div>
              <button type="submit" class="btn btn-primary" id="profile-save-btn">Save Changes</button>
            </form>
          </section>

          <section class="account-section" id="account-addresses">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:14px">
              <h3 style="margin-bottom:0">Saved Addresses</h3>
              <button type="button" class="btn btn-outline btn-sm" id="account-add-address-btn">+ Add New Address</button>
            </div>
            <div class="address-grid" id="address-grid">
              ${
                addresses.length
                  ? addresses
                      .map(
                        (a) => `
                        <div class="address-card ${a.is_default ? 'default' : ''}" data-address-card="${a.id}">
                          <div class="address-name">
                            ${esc(a.full_name)}
                            <span class="badge badge-gray">${esc(a.address_type || 'Home')}</span>
                            ${a.is_default ? '<span class="badge badge-blue">Default</span>' : ''}
                          </div>
                          <div class="address-text">${esc([a.line1, a.line2, a.city, a.state, a.pincode].filter(Boolean).join(', '))}</div>
                          <div class="address-phone">📞 ${esc(a.phone)}</div>
                          <div class="address-actions">
                            <button type="button" class="link-btn" data-addr-edit="${a.id}">Edit</button>
                            ${a.is_default ? '' : `<button type="button" class="link-btn" data-addr-default="${a.id}">Set as Default</button>`}
                            <button type="button" class="link-btn link-danger" data-addr-delete="${a.id}">Delete</button>
                          </div>
                        </div>`
                      )
                      .join('')
                  : '<p style="color:#878787;font-size:13.5px">No saved addresses yet. Add one for faster checkout.</p>'
              }
            </div>
          </section>
        </div>
      </div>
    </div>`;

  // Profile form
  const profileForm = root.querySelector('#profile-form');
  const profileError = root.querySelector('#profile-error');
  const profileBtn = root.querySelector('#profile-save-btn');
  profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    profileError.textContent = '';
    const name = (root.querySelector('#acc-name').value || '').trim();
    const phone = (root.querySelector('#acc-phone').value || '').trim();
    if (name.length < 2) {
      profileError.textContent = 'Please enter your full name.';
      return;
    }
    profileBtn.disabled = true;
    try {
      const res = await api('/auth/me', { method: 'PUT', body: { name, phone } });
      state.user = res.user;
      localStorage.setItem('ck_user', JSON.stringify(res.user));
      updateHeader();
      toast('Profile updated successfully', 'success');
      await renderAccountPage(root);
    } catch (err) {
      profileError.textContent = err.message;
      profileBtn.disabled = false;
    }
  });

  // Add address
  root.querySelector('#account-add-address-btn').addEventListener('click', () => {
    openAddressModal({
      onSaved: async () => {
        await renderAccountPage(root);
      },
    });
  });

  // Address card actions
  root.querySelectorAll('[data-addr-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const addr = addresses.find((a) => String(a.id) === btn.getAttribute('data-addr-edit'));
      if (!addr) return;
      openAddressModal({
        address: addr,
        onSaved: async () => {
          await renderAccountPage(root);
        },
      });
    });
  });

  root.querySelectorAll('[data-addr-default]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const addr = addresses.find((a) => String(a.id) === btn.getAttribute('data-addr-default'));
      if (!addr) return;
      try {
        await api(`/addresses/${addr.id}`, {
          method: 'PUT',
          body: {
            full_name: addr.full_name,
            phone: addr.phone,
            line1: addr.line1,
            line2: addr.line2 || '',
            city: addr.city,
            state: addr.state,
            pincode: addr.pincode,
            address_type: addr.address_type || 'Home',
            is_default: true,
          },
        });
        toast('Default address updated', 'success');
        await renderAccountPage(root);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });

  root.querySelectorAll('[data-addr-delete]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const addr = addresses.find((a) => String(a.id) === btn.getAttribute('data-addr-delete'));
      if (!addr) return;
      openModal({
        title: 'Delete Address',
        body: `<p style="font-size:14px;color:#4a4a4a;line-height:1.6">Delete the address for <b>${esc(addr.full_name)}</b> — ${esc([addr.line1, addr.city, addr.pincode].filter(Boolean).join(', '))}?</p>`,
        footer: `
          <button type="button" class="btn btn-outline-gray" data-modal-close>Cancel</button>
          <button type="button" class="btn btn-danger" id="confirm-delete-address">Delete Address</button>`,
        onMount(modalRoot) {
          const confirmBtn = modalRoot.querySelector('#confirm-delete-address');
          confirmBtn.addEventListener('click', async () => {
            confirmBtn.disabled = true;
            try {
              await api(`/addresses/${addr.id}`, { method: 'DELETE' });
              closeModal();
              toast('Address deleted', 'success');
              await renderAccountPage(root);
            } catch (err) {
              closeModal();
              toast(err.message, 'error');
            }
          });
        },
      });
    });
  });

  // Logout
  root.querySelector('#account-logout-btn').addEventListener('click', () => {
    clearAuth();
    toast('Logged out successfully', 'info');
    navigate('#/');
  });
}
