/**
 * ============================================================================
 * VastraFlow – Interactive HTML Preview Controller
 * File: assets/js/preview-shell.js
 * Complete Preview Suite:
 *   - Stage 1: Foundation, Design System & 13-Table MySQL Schema Inspector
 *   - Modules 1–10: Auth, Dashboard, Inventory, POS, Customers, Suppliers,
 *     Purchases, Returns & Exchanges, Business Reports, and Settings
 * ============================================================================
 */

(function (window, document) {
  'use strict';

  const STAGE_MODULES = [
    { key: 'foundation', title: 'Stage 1: Foundation & MySQL Schema', stage: 1, built: true,  files: 'config/database.php, config/app.php, includes/*, assets/*, database/vastraflow_db.sql' },
    { key: 'auth',       title: 'Module 1: Admin Authentication',     stage: 2, built: true,  files: 'auth/login.php, auth/logout.php, includes/auth_check.php' },
    { key: 'dashboard',  title: 'Module 2: Dashboard',                stage: 3, built: true,  files: 'modules/dashboard/index.php, assets/js/dashboard.js' },
    { key: 'inventory',  title: 'Module 3: Inventory & Variants',     stage: 4, built: true,  files: 'modules/inventory/index.php, form.php, categories.php, assets/js/inventory.js' },
    { key: 'pos',        title: 'Module 4: Billing & POS',            stage: 5, built: true,  files: 'modules/pos/index.php, checkout.php, invoice.php, assets/js/pos.js' },
    { key: 'customers',  title: 'Module 5: Customer Management',      stage: 6, built: true,  files: 'modules/customers/index.php, form.php, view.php' },
    { key: 'suppliers',  title: 'Module 6: Supplier Management',      stage: 7, built: true,  files: 'modules/suppliers/index.php, form.php, view.php' },
    { key: 'purchases',  title: 'Module 7: Purchase Management',      stage: 8, built: true,  files: 'modules/purchases/index.php, create.php, view.php, assets/js/purchases.js' },
    { key: 'returns',    title: 'Module 8: Returns & Exchanges',      stage: 9, built: true,  files: 'modules/returns/index.php, create.php, assets/js/returns.js' },
    { key: 'reports',    title: 'Module 9: Business Reports',         stage: 10, built: true,  files: 'modules/reports/index.php, assets/js/reports.js' },
    { key: 'settings',   title: 'Module 10: Settings',                stage: 11, built: true,  files: 'modules/settings/index.php' },
  ];

  // In-memory preview auth session (never persists auth tokens in localStorage)
  const previewAuth = {
    admin: null,
    sessionId: '',
    csrfToken: '',
    signedInAt: null,
    failedAttempts: 0,
    lockedUntil: 0,
    flash: null,
    demoPassword: 'password',
  };

  let db = window.VastraFlowDB.load();
  let activeView = 'dashboard';
  let activeTable = 'product_variants';
  let tableSearch = '';

  function generateHexToken(bytes) {
    const arr = new Uint8Array(bytes);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function nowTimestamp() {
    return new Date().toISOString().slice(0, 19).replace('T', ' ');
  }

  function formatDisplayDate(isoString) {
    if (!isoString) return '—';
    const dt = new Date(isoString.replace(' ', 'T'));
    if (Number.isNaN(dt.getTime())) return isoString;
    return dt.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function setActiveSidebarLink(key) {
    document.querySelectorAll('.vf-nav-link[data-preview-module]').forEach((el) => {
      const match = el.getAttribute('data-preview-module') === key;
      el.classList.toggle('is-active', match);
      if (match) {
        el.setAttribute('aria-current', 'page');
      } else {
        el.removeAttribute('aria-current');
      }
    });
  }

  function updateTopbarMeta() {
    const shop = db.shop_settings[0] || { shop_name: 'StoreTrack Apparel' };
    const shopEl = document.getElementById('vfBreadcrumbShop');
    const adminEl = document.getElementById('vfTopbarAdminMeta');
    const esc = window.VastraFlow.escapeHTML;

    if (shopEl) shopEl.textContent = shop.shop_name;
    if (adminEl && previewAuth.admin) {
      adminEl.innerHTML = `
        <span class="vf-admin-name">${esc(previewAuth.admin.full_name)}</span>
        <span class="vf-meta-sep" aria-hidden="true">&middot;</span>
        <span class="vf-admin-role">${esc(previewAuth.admin.role)}</span>
      `;
    }
  }

  function startSessionForAdmin(adminRecord) {
    previewAuth.failedAttempts = 0;
    previewAuth.lockedUntil = 0;
    previewAuth.sessionId = generateHexToken(16);
    previewAuth.csrfToken = generateHexToken(16);
    previewAuth.signedInAt = nowTimestamp();
    adminRecord.last_login_at = previewAuth.signedInAt;
    window.VastraFlowDB.save(db);
    previewAuth.admin = adminRecord;

    const authRoot = document.getElementById('vfAuthRoot');
    const appShell = document.getElementById('vfAppShell');
    if (authRoot) authRoot.hidden = true;
    if (appShell) appShell.hidden = false;
    updateTopbarMeta();
  }

  // --------------------------------------------------------------------------
  // Module 1: Full Admin Login Screen (mirrors auth/login.php)
  // --------------------------------------------------------------------------
  function renderLoginScreen(errorMessage = '', emailValue = '') {
    const authRoot = document.getElementById('vfAuthRoot');
    const appShell = document.getElementById('vfAppShell');
    if (!authRoot || !appShell) return;

    if (window.VastraFlowDashboard) window.VastraFlowDashboard.destroy();
    if (window.VastraFlowReports) window.VastraFlowReports.destroy();

    const shop = db.shop_settings[0] || { shop_name: 'StoreTrack Apparel', city: 'Pune' };
    const esc = window.VastraFlow.escapeHTML;

    appShell.hidden = true;
    authRoot.hidden = false;

    const flashHtml = previewAuth.flash
      ? `<div class="alert vf-alert vf-alert-${esc(previewAuth.flash.type)} mb-3" role="alert">${esc(previewAuth.flash.message)}</div>`
      : '';
    previewAuth.flash = null;

    const errorHtml = errorMessage
      ? `<div class="alert vf-alert vf-alert-danger mb-3" role="alert">${esc(errorMessage)}</div>`
      : '';

    authRoot.innerHTML = `
      <div class="vf-auth-layout">
        <section class="vf-auth-brand-panel" aria-label="StoreTrack Overview">
          <div>
            <div class="vf-brand-link mb-5">
              <span class="vf-brand-mark" aria-hidden="true">ST</span>
              <span class="vf-brand-name">StoreTrack</span>
            </div>
            <h1 class="vf-auth-hero-title">Smart Clothing Shop Management</h1>
            <p class="vf-auth-hero-copy">
              Unified size-and-colour inventory tracking, GST counter billing, supplier restocks, size exchanges, and live profitability analytics.
            </p>
          </div>

          <div class="vf-auth-highlights">
            <div class="vf-auth-highlight-row">
              <span class="vf-auth-highlight-label">Inventory Accuracy</span>
              <span class="vf-auth-highlight-desc">Variant-level S–XXL &amp; colour stock with zero negative counts.</span>
            </div>
            <div class="vf-auth-highlight-row">
              <span class="vf-auth-highlight-label">GST Counter POS</span>
              <span class="vf-auth-highlight-desc">Instant INR invoices with configurable GST and atomic stock updates.</span>
            </div>
            <div class="vf-auth-highlight-row">
              <span class="vf-auth-highlight-label">Store Profile</span>
              <span class="vf-auth-highlight-desc">${esc(shop.shop_name)} &middot; ${esc(shop.city || 'Pune')}</span>
            </div>
          </div>
        </section>

        <main class="vf-auth-form-panel">
          <div class="vf-auth-card">
            <div class="mb-4">
              <h2 class="vf-auth-title">Administrator Sign In</h2>
              <p class="vf-auth-subtitle">Enter your store credentials to access the management dashboard.</p>
            </div>

            ${flashHtml}
            ${errorHtml}

            <form id="vfPreviewLoginForm" novalidate>
              <div class="mb-3">
                <label for="vfLoginEmail" class="form-label">Email Address</label>
                <input
                  type="email"
                  class="form-control"
                  id="vfLoginEmail"
                  value="${esc(emailValue)}"
                  placeholder="admin@storetrack.in"
                  autocomplete="username"
                  required
                >
              </div>

              <div class="mb-4">
                <div class="d-flex justify-content-between align-items-center mb-1">
                  <label for="vfLoginPassword" class="form-label mb-0">Password</label>
                  <button type="button" class="vf-text-action" id="vfPreviewTogglePwd">Show</button>
                </div>
                <input
                  type="password"
                  class="form-control"
                  id="vfLoginPassword"
                  placeholder="Enter your password"
                  autocomplete="current-password"
                  required
                >
              </div>

              <button type="submit" class="btn vf-btn-primary w-100 py-2">
                Sign In to Dashboard
              </button>
            </form>

            <div class="d-flex align-items-center justify-content-between mt-3 pt-3 border-top">
              <span class="small text-muted">
                Seeded demo: <span class="vf-mono">${esc((db.admins[0] && db.admins[0].email) || 'admin@storetrack.in')}</span> / <span class="vf-mono">${esc(previewAuth.demoPassword || 'password')}</span>
              </span>
              <button type="button" class="vf-text-action" id="vfFillDemoCreds">Fill</button>
            </div>

            <div class="vf-auth-footnote mt-3">
              Mirrors <span class="vf-mono">auth/login.php</span> — CSRF protection, PDO lookup, bcrypt verification, session regeneration, and 5-attempt lockout.
            </div>
          </div>
        </main>
      </div>
    `;

    const toggleBtn = document.getElementById('vfPreviewTogglePwd');
    const pwdInput = document.getElementById('vfLoginPassword');
    const emailInput = document.getElementById('vfLoginEmail');
    const fillBtn = document.getElementById('vfFillDemoCreds');
    const form = document.getElementById('vfPreviewLoginForm');

    if (toggleBtn && pwdInput) {
      toggleBtn.addEventListener('click', () => {
        const hidden = pwdInput.type === 'password';
        pwdInput.type = hidden ? 'text' : 'password';
        toggleBtn.textContent = hidden ? 'Hide' : 'Show';
      });
    }

    if (fillBtn && emailInput && pwdInput) {
      fillBtn.addEventListener('click', () => {
        emailInput.value = (db.admins[0] && db.admins[0].email) || 'admin@storetrack.in';
        pwdInput.value = previewAuth.demoPassword || 'password';
        emailInput.focus();
      });
    }

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const email = (emailInput ? emailInput.value : '').trim().toLowerCase();
        const pwd = pwdInput ? pwdInput.value : '';
        const nowSec = Math.floor(Date.now() / 1000);

        if (previewAuth.lockedUntil > nowSec) {
          const remaining = previewAuth.lockedUntil - nowSec;
          renderLoginScreen(
            `Too many failed login attempts. Please wait ${remaining} seconds before trying again.`,
            email
          );
          return;
        }

        if (!email || !email.includes('@')) {
          renderLoginScreen('Please enter a valid administrator email address.', email);
          return;
        }

        if (!pwd) {
          renderLoginScreen('Please enter your password.', email);
          return;
        }

        const matched = db.admins.find(
          (a) => a.email.toLowerCase() === email && Number(a.is_active) === 1
        );

        if (matched && pwd === previewAuth.demoPassword) {
          startSessionForAdmin(matched);
          window.VastraFlow.toast('Welcome back, ' + matched.full_name + '.');
          navigateTo('dashboard');
        } else {
          previewAuth.failedAttempts += 1;
          if (previewAuth.failedAttempts >= 5) {
            previewAuth.lockedUntil = nowSec + 180;
            renderLoginScreen(
              'Too many failed attempts. Login has been temporarily locked for 3 minutes.',
              email
            );
          } else {
            const left = 5 - previewAuth.failedAttempts;
            renderLoginScreen(`Invalid email or password. ${left} attempt(s) remaining.`, email);
          }
        }
      });
    }
  }

  function signOut() {
    previewAuth.admin = null;
    previewAuth.sessionId = '';
    previewAuth.csrfToken = '';
    previewAuth.signedInAt = null;
    previewAuth.flash = { type: 'success', message: 'You have been signed out securely.' };
    if (window.VastraFlow.closeSidebar) window.VastraFlow.closeSidebar();
    renderLoginScreen();
  }

  // --------------------------------------------------------------------------
  // Module 2: Executive Dashboard (Live Calculations + Chart.js)
  // --------------------------------------------------------------------------
  function renderDashboardView() {
    const container = document.getElementById('vfStageContent');
    const crumb = document.getElementById('vfBreadcrumbTitle');
    if (!container) return;

    if (crumb) crumb.textContent = 'Dashboard';
    setActiveSidebarLink('dashboard');

    const esc = window.VastraFlow.escapeHTML;
    const fmt = window.VastraFlow.formatINR;
    const settings = db.shop_settings[0] || { default_gst_rate: 12, invoice_prefix: 'ST' };

    const activeProducts = db.products.filter((p) => p.status === 'active');
    const activeProductIds = new Set(activeProducts.map((p) => p.id));
    const activeVariants = db.product_variants.filter((v) => activeProductIds.has(v.product_id));

    const totalProducts = activeProducts.length;
    const totalVariants = activeVariants.length;
    const totalInventoryUnits = activeVariants.reduce((sum, v) => sum + Number(v.stock_quantity), 0);

    const lowStockVariants = activeVariants
      .filter((v) => Number(v.stock_quantity) <= Number(v.low_stock_threshold))
      .map((v) => {
        const product = db.products.find((p) => p.id === v.product_id) || {};
        return { ...v, product_name: product.name || 'Unknown' };
      })
      .sort((a, b) => Number(a.stock_quantity) - Number(b.stock_quantity));

    const totalCustomers = db.customers.length;

    const todayStr = new Date().toISOString().slice(0, 10);
    const currentMonthStr = todayStr.slice(0, 7);

    let todayRevenue = 0;
    let todayOrders = 0;
    let monthlyRevenue = 0;
    let monthlyOrders = 0;
    let lifetimeRevenue = 0;

    db.sales.forEach((s) => {
      const amount = Number(s.grand_total) || 0;
      const day = String(s.sale_date || '').slice(0, 10);
      lifetimeRevenue += amount;
      if (day === todayStr) {
        todayRevenue += amount;
        todayOrders += 1;
      }
      if (day.slice(0, 7) === currentMonthStr) {
        monthlyRevenue += amount;
        monthlyOrders += 1;
      }
    });

    // Build 30-day continuous daily revenue series
    const dayMap = {};
    db.sales.forEach((s) => {
      const day = String(s.sale_date || '').slice(0, 10);
      if (!dayMap[day]) dayMap[day] = { revenue: 0, orders: 0 };
      dayMap[day].revenue += Number(s.grand_total) || 0;
      dayMap[day].orders += 1;
    });

    const trend30 = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      trend30.push({
        date: iso,
        label,
        revenue: dayMap[iso] ? dayMap[iso].revenue : 0,
        orders: dayMap[iso] ? dayMap[iso].orders : 0,
      });
    }

    // Category revenue breakdown & best-selling products aggregation
    const categoryStats = {};
    db.categories.forEach((c) => {
      categoryStats[c.id] = { name: c.name, revenue: 0, units: 0 };
    });

    const productSalesMap = {};
    db.sale_items.forEach((si) => {
      const variant = db.product_variants.find((v) => v.id === si.variant_id);
      if (!variant) return;
      const product = db.products.find((p) => p.id === variant.product_id);
      if (!product) return;

      const qty = Number(si.quantity) || 0;
      const lineTotal = Number(si.line_total) || 0;

      if (categoryStats[product.category_id]) {
        categoryStats[product.category_id].revenue += lineTotal;
        categoryStats[product.category_id].units += qty;
      }

      if (!productSalesMap[product.id]) {
        const cat = db.categories.find((c) => c.id === product.category_id);
        productSalesMap[product.id] = {
          product_code: product.product_code,
          product_name: product.name,
          category_name: cat ? cat.name : 'Apparel',
          units_sold: 0,
          total_revenue: 0,
        };
      }
      productSalesMap[product.id].units_sold += qty;
      productSalesMap[product.id].total_revenue += lineTotal;
    });

    const bestSellers = Object.values(productSalesMap)
      .sort((a, b) => b.units_sold - a.units_sold || b.total_revenue - a.total_revenue)
      .slice(0, 6);

    const recentSales = [...db.sales]
      .sort((a, b) => String(b.sale_date).localeCompare(String(a.sale_date)) || b.id - a.id)
      .slice(0, 5)
      .map((s) => {
        const cust = db.customers.find((c) => c.id === s.customer_id);
        return { ...s, customer_name: cust ? cust.full_name : 'Walk-in Customer' };
      });

    const monthHeading = new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">Store Overview</h2>
          <p class="vf-page-subtitle">
            Live sales, inventory health, and variant performance computed dynamically from <span class="vf-mono">vastraflow_db</span>.
          </p>
        </div>
        <div class="d-flex align-items-center gap-2">
          <button type="button" class="btn vf-btn-secondary btn-sm" data-dash-nav="foundation">
            Inspect SQL Tables
          </button>
          <button type="button" class="btn vf-btn-primary btn-sm" data-dash-nav="pos">
            Open Billing POS
          </button>
        </div>
      </div>

      <section class="vf-kpi-grid mb-3" aria-label="Revenue overview">
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Today's Revenue</div>
          <div class="vf-kpi-value">${esc(fmt(todayRevenue))}</div>
          <div class="vf-kpi-meta">${todayOrders} invoice(s) billed today</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Monthly Revenue</div>
          <div class="vf-kpi-value">${esc(fmt(monthlyRevenue))}</div>
          <div class="vf-kpi-meta">${monthlyOrders} orders in ${esc(monthHeading)}</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Total Sales</div>
          <div class="vf-kpi-value">${db.sales.length}</div>
          <div class="vf-kpi-meta">Lifetime ${esc(fmt(lifetimeRevenue))}</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Total Customers</div>
          <div class="vf-kpi-value">${totalCustomers}</div>
          <div class="vf-kpi-meta">Registered retail directory</div>
        </div>
      </section>

      <section class="vf-kpi-grid mb-4" aria-label="Inventory overview">
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Total Products</div>
          <div class="vf-kpi-value">${totalProducts}</div>
          <div class="vf-kpi-meta">${totalVariants} active size &amp; colour variants</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Total Inventory Units</div>
          <div class="vf-kpi-value">${totalInventoryUnits}</div>
          <div class="vf-kpi-meta">Available pieces across all sizes</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Low-Stock Alerts</div>
          <div class="vf-kpi-value ${lowStockVariants.length > 0 ? 'vf-status-warn' : 'vf-status-ok'}">${lowStockVariants.length}</div>
          <div class="vf-kpi-meta">Variants at or below reorder threshold</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Configured GST Rate</div>
          <div class="vf-kpi-value">${Number(settings.default_gst_rate).toFixed(2)}%</div>
          <div class="vf-kpi-meta">Invoice prefix <span class="vf-mono">${esc(settings.invoice_prefix)}</span></div>
        </div>
      </section>

      <div class="row g-4 mb-4">
        <div class="col-lg-8">
          <section class="vf-card h-100">
            <div class="vf-card-header flex-wrap">
              <div>
                <h3 class="vf-card-title">Sales Revenue Trend</h3>
                <div class="small text-muted">Daily billed revenue in INR (incl. GST)</div>
              </div>
              <div class="vf-segmented" role="group" aria-label="Chart range">
                <button type="button" class="vf-segmented-btn is-active" data-dashboard-range="14">14 Days</button>
                <button type="button" class="vf-segmented-btn" data-dashboard-range="30">30 Days</button>
                <button type="button" class="vf-segmented-btn" data-dashboard-range="7">7 Days</button>
              </div>
            </div>
            <div class="vf-card-body">
              <div class="vf-chart-box">
                <canvas id="vfSalesTrendChart" aria-label="Daily sales revenue chart"></canvas>
              </div>
            </div>
          </section>
        </div>

        <div class="col-lg-4">
          <section class="vf-card h-100">
            <div class="vf-card-header">
              <div>
                <h3 class="vf-card-title">Revenue by Category</h3>
                <div class="small text-muted">Apparel category contribution</div>
              </div>
            </div>
            <div class="vf-card-body">
              <div class="vf-chart-box">
                <canvas id="vfCategoryChart" aria-label="Revenue by clothing category chart"></canvas>
              </div>
            </div>
          </section>
        </div>
      </div>

      <div class="row g-4 mb-4">
        <div class="col-lg-6">
          <section class="vf-card h-100">
            <div class="vf-card-header">
              <h3 class="vf-card-title">Best-Selling Products</h3>
              <span class="small text-muted">Ranked by units sold</span>
            </div>
            <div class="vf-table-wrap">
              <table class="vf-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th class="text-end">Units</th>
                    <th class="text-end">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  ${
                    bestSellers.length === 0
                      ? '<tr><td colspan="4" class="vf-empty-state">No sales recorded yet.</td></tr>'
                      : bestSellers
                          .map(
                            (item) => `
                            <tr>
                              <td>
                                <div class="fw-medium">${esc(item.product_name)}</div>
                                <div class="small text-muted vf-mono">${esc(item.product_code)}</div>
                              </td>
                              <td class="text-muted">${esc(item.category_name)}</td>
                              <td class="text-end vf-mono">${item.units_sold}</td>
                              <td class="text-end vf-mono fw-medium">${esc(fmt(item.total_revenue))}</td>
                            </tr>
                          `
                          )
                          .join('')
                  }
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div class="col-lg-6">
          <section class="vf-card h-100">
            <div class="vf-card-header">
              <h3 class="vf-card-title">Low-Stock Products</h3>
              <span class="small vf-status-warn">${lowStockVariants.length} variants need restock</span>
            </div>
            <div class="vf-table-wrap">
              <table class="vf-table">
                <thead>
                  <tr>
                    <th>Garment &amp; Variant</th>
                    <th>Size / Colour</th>
                    <th class="text-end">In Stock</th>
                    <th class="text-end">Min</th>
                  </tr>
                </thead>
                <tbody>
                  ${
                    lowStockVariants.length === 0
                      ? '<tr><td colspan="4" class="vf-empty-state">All active variants are healthy.</td></tr>'
                      : lowStockVariants
                          .slice(0, 8)
                          .map((v) => {
                            const isOut = Number(v.stock_quantity) === 0;
                            return `
                              <tr>
                                <td>
                                  <div class="fw-medium">${esc(v.product_name)}</div>
                                  <div class="small text-muted vf-mono">${esc(v.sku_variant)}</div>
                                </td>
                                <td>
                                  <span class="vf-mono fw-medium">${esc(v.size)}</span>
                                  <span class="text-muted" aria-hidden="true">&middot;</span>
                                  <span class="vf-swatch" style="background:${esc(v.colour_hex)};"></span>
                                  <span>${esc(v.colour)}</span>
                                </td>
                                <td class="text-end vf-mono ${isOut ? 'vf-status-danger' : 'vf-status-warn'}">${v.stock_quantity}</td>
                                <td class="text-end vf-mono text-muted">${v.low_stock_threshold}</td>
                              </tr>
                            `;
                          })
                          .join('')
                  }
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>

      <section class="vf-card">
        <div class="vf-card-header">
          <h3 class="vf-card-title">Recent Sales Invoices</h3>
          <span class="small text-muted">Latest 5 bills</span>
        </div>
        <div class="vf-table-wrap">
          <table class="vf-table">
            <thead>
              <tr>
                <th>Invoice No</th>
                <th>Customer</th>
                <th>Date</th>
                <th>Payment</th>
                <th>Status</th>
                <th class="text-end">Grand Total</th>
              </tr>
            </thead>
            <tbody>
              ${
                recentSales.length === 0
                  ? '<tr><td colspan="6" class="vf-empty-state">No sales invoices recorded yet. Open Billing &amp; POS to create your first bill.</td></tr>'
                  : recentSales
                      .map((s) => {
                        const statusClass =
                          s.payment_status === 'Paid'
                            ? 'vf-status-ok'
                            : s.payment_status === 'Refunded'
                              ? 'vf-status-danger'
                              : 'vf-status-warn';
                        return `
                          <tr>
                            <td class="vf-mono fw-medium">${esc(s.invoice_no)}</td>
                            <td>${esc(s.customer_name)}</td>
                            <td class="vf-mono text-muted">${esc(formatDisplayDate(s.sale_date))}</td>
                            <td>${esc(s.payment_method)}</td>
                            <td class="${statusClass}">${esc(s.payment_status)}</td>
                            <td class="text-end vf-mono fw-medium">${esc(fmt(s.grand_total))}</td>
                          </tr>
                        `;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </section>
    `;

    container.querySelectorAll('[data-dash-nav]').forEach((btn) => {
      btn.addEventListener('click', () => navigateTo(btn.getAttribute('data-dash-nav')));
    });

    if (window.VastraFlowDashboard) {
      window.VastraFlowDashboard.mount(
        {
          trend30,
          categories: Object.values(categoryStats),
        },
        14
      );
    }
  }

  // --------------------------------------------------------------------------
  // Authenticated Module 1 View: Active Session & Security Audit Card
  // --------------------------------------------------------------------------
  function renderAuthModuleView() {
    const container = document.getElementById('vfStageContent');
    const crumb = document.getElementById('vfBreadcrumbTitle');
    if (!container) return;

    if (window.VastraFlowDashboard) window.VastraFlowDashboard.destroy();
    if (crumb) crumb.textContent = 'Admin Authentication';
    setActiveSidebarLink('auth');

    const esc = window.VastraFlow.escapeHTML;
    const admin = previewAuth.admin;

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">Module 1: Admin Authentication &amp; Session Guard</h2>
          <p class="vf-page-subtitle">
            Verified PHP authentication flow (<span class="vf-mono">auth/login.php</span>, <span class="vf-mono">auth/logout.php</span>, <span class="vf-mono">includes/auth_check.php</span>).
          </p>
        </div>
        <div class="d-flex align-items-center gap-2">
          <button type="button" class="btn vf-btn-secondary btn-sm" id="vfViewDbBtn">
            Inspect admins Table
          </button>
          <button type="button" class="btn vf-btn-danger-outline" id="vfTestLogoutBtn">
            Test Secure Sign Out
          </button>
        </div>
      </div>

      <section class="vf-kpi-grid mb-4">
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Signed-In Admin</div>
          <div class="vf-kpi-value" style="font-size: 18px; font-family: var(--vf-font-display);">${esc(admin.full_name)}</div>
          <div class="vf-kpi-meta">${esc(admin.email)} &middot; ${esc(admin.role)}</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Session Status</div>
          <div class="vf-kpi-value vf-status-ok" style="font-size: 18px;">Authenticated</div>
          <div class="vf-kpi-meta">Idle timeout: 60 min &middot; HttpOnly Strict</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Password Algorithm</div>
          <div class="vf-kpi-value" style="font-size: 18px;">PASSWORD_BCRYPT</div>
          <div class="vf-kpi-meta">Verified via PHP password_verify()</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Last Login Recorded</div>
          <div class="vf-kpi-value" style="font-size: 15px;">${esc(admin.last_login_at)}</div>
          <div class="vf-kpi-meta">Synced to MySQL admins.last_login_at</div>
        </div>
      </section>

      <div class="row g-4">
        <div class="col-lg-7">
          <section class="vf-card h-100">
            <div class="vf-card-header">
              <h3 class="vf-card-title">Security Controls Implemented in Module 1</h3>
              <span class="small text-muted">Core PHP + PDO</span>
            </div>
            <div class="vf-table-wrap">
              <table class="vf-table">
                <thead>
                  <tr>
                    <th>Control</th>
                    <th>Implementation Detail</th>
                    <th class="text-end">File</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td class="fw-medium">Prepared Lookup</td>
                    <td class="text-muted">Named PDO query <span class="vf-mono">WHERE email = :email LIMIT 1</span></td>
                    <td class="text-end vf-mono">auth/login.php</td>
                  </tr>
                  <tr>
                    <td class="fw-medium">Bcrypt Hashing</td>
                    <td class="text-muted">Constant-time <span class="vf-mono">password_verify()</span> + auto rehash</td>
                    <td class="text-end vf-mono">auth/login.php</td>
                  </tr>
                  <tr>
                    <td class="fw-medium">Fixation Prevention</td>
                    <td class="text-muted"><span class="vf-mono">session_regenerate_id(true)</span> on every login</td>
                    <td class="text-end vf-mono">auth/login.php</td>
                  </tr>
                  <tr>
                    <td class="fw-medium">Brute-Force Guard</td>
                    <td class="text-muted">5 consecutive failed attempts trigger 3-minute lockout</td>
                    <td class="text-end vf-mono">auth/login.php</td>
                  </tr>
                  <tr>
                    <td class="fw-medium">CSRF + Cookie Wipe</td>
                    <td class="text-muted">POST CSRF verification, cookie expiry, <span class="vf-mono">session_destroy()</span></td>
                    <td class="text-end vf-mono">auth/logout.php</td>
                  </tr>
                  <tr>
                    <td class="fw-medium">Route Protection</td>
                    <td class="text-muted"><span class="vf-mono">no-store</span> cache headers + live active-status check</td>
                    <td class="text-end vf-mono">includes/auth_check.php</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div class="col-lg-5">
          <section class="vf-card h-100">
            <div class="vf-card-header">
              <h3 class="vf-card-title">Active Preview Session</h3>
              <span class="small vf-status-ok">Protected</span>
            </div>
            <div class="vf-card-body">
              <div class="mb-3">
                <div class="small text-muted mb-1">Regenerated Session ID (Preview)</div>
                <div class="vf-mono small p-2 rounded border bg-light text-break">${esc(previewAuth.sessionId)}</div>
              </div>
              <div class="mb-3">
                <div class="small text-muted mb-1">Per-Session CSRF Token</div>
                <div class="vf-mono small p-2 rounded border bg-light text-break">${esc(previewAuth.csrfToken)}</div>
              </div>
              <button type="button" class="btn vf-btn-secondary btn-sm w-100" id="vfOpenDashBtn">
                Return to Executive Dashboard
              </button>
            </div>
          </section>
        </div>
      </div>
    `;

    const logoutBtn = document.getElementById('vfTestLogoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', signOut);

    const viewDbBtn = document.getElementById('vfViewDbBtn');
    if (viewDbBtn) {
      viewDbBtn.addEventListener('click', () => {
        activeTable = 'admins';
        navigateTo('foundation');
      });
    }

    const dashBtn = document.getElementById('vfOpenDashBtn');
    if (dashBtn) dashBtn.addEventListener('click', () => navigateTo('dashboard'));
  }

  // --------------------------------------------------------------------------
  // Stage 1 View: Relational Schema & Seed Data Inspector
  // --------------------------------------------------------------------------
  function renderSchemaInspector() {
    const container = document.getElementById('vfStageContent');
    const crumb = document.getElementById('vfBreadcrumbTitle');
    if (!container) return;

    if (window.VastraFlowDashboard) window.VastraFlowDashboard.destroy();
    if (crumb) crumb.textContent = 'Database & Foundation';
    setActiveSidebarLink('foundation');

    const esc = window.VastraFlow.escapeHTML;
    const fmt = window.VastraFlow.formatINR;

    const rows = Array.isArray(db[activeTable]) ? db[activeTable] : [];
    const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
    const q = tableSearch.trim().toLowerCase();
    const filteredRows = q
      ? rows.filter((row) =>
          columns.some((col) => String(row[col] ?? '').toLowerCase().includes(q))
        )
      : rows;

    const activeMeta =
      window.VastraFlowDB.tableMeta.find((t) => t.key === activeTable) || {
        label: activeTable,
        fk: '',
      };

    const tableButtonsHtml = window.VastraFlowDB.tableMeta
      .map((t) => {
        const count = (db[t.key] || []).length;
        const isActive = t.key === activeTable;
        return `
          <button
            type="button"
            class="vf-segmented-btn ${isActive ? 'is-active' : ''}"
            data-table-key="${esc(t.key)}"
          >
            ${esc(t.label)} <span class="vf-mono opacity-75">(${count})</span>
          </button>
        `;
      })
      .join('');

    const tableHeadHtml = columns
      .map((col) => {
        const isNumeric = /(price|amount|total|subtotal|rate|cost|quantity|threshold|difference|id)$/i.test(col);
        return `<th class="${isNumeric ? 'text-end' : ''}">${esc(col)}</th>`;
      })
      .join('');

    const tableBodyHtml =
      filteredRows.length === 0
        ? `<tr><td colspan="${Math.max(columns.length, 1)}" class="vf-empty-state">${
            rows.length === 0
              ? `No records in <strong>${esc(activeTable)}</strong> yet.`
              : `No matching records in <strong>${esc(activeTable)}</strong>.`
          }</td></tr>`
        : filteredRows
            .map((row) => {
              const cells = columns
                .map((col) => {
                  const val = row[col];
                  const isMoney = /(price|amount|total|subtotal|cost|difference)$/i.test(col);
                  const isNumeric = /(quantity|threshold|rate|id)$/i.test(col);

                  if (col === 'colour_hex' && val) {
                    return `<td class="vf-mono"><span class="vf-swatch" style="background:${esc(val)}"></span>${esc(val)}</td>`;
                  }
                  if (col === 'stock_quantity') {
                    const low = Number(val) <= Number(row.low_stock_threshold ?? 5);
                    const cls = Number(val) === 0 ? 'vf-status-danger' : low ? 'vf-status-warn' : 'vf-status-ok';
                    return `<td class="text-end vf-mono ${cls}">${esc(val)}</td>`;
                  }
                  if (isMoney && val !== null && val !== undefined) {
                    return `<td class="text-end vf-mono">${esc(fmt(val))}</td>`;
                  }
                  if (isNumeric) {
                    return `<td class="text-end vf-mono">${val === null ? '—' : esc(val)}</td>`;
                  }
                  return `<td>${val === null || val === '' ? '<span class="text-muted">—</span>' : esc(val)}</td>`;
                })
                .join('');
              return `<tr>${cells}</tr>`;
            })
            .join('');

    const completedCount = STAGE_MODULES.filter((m) => m.built).length;

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">Database &amp; Foundation Inspector</h2>
          <p class="vf-page-subtitle">
            All 13 relational tables in <span class="vf-mono">vastraflow_db.sql</span> with live build progression.
          </p>
        </div>
        <div class="d-flex align-items-center gap-2">
          <button type="button" class="btn vf-btn-secondary btn-sm" id="vfResetSeedBtn">
            Reset Demo Seed Data
          </button>
        </div>
      </div>

      <section class="vf-card mb-4">
        <div class="vf-card-header flex-wrap">
          <div>
            <h3 class="vf-card-title">Interactive Relational Table Inspector (<span class="vf-mono">vastraflow_db</span>)</h3>
            <div class="small text-muted mt-1">
              Viewing <strong class="vf-mono text-dark">${esc(activeMeta.label)}</strong>
              <span aria-hidden="true">&middot;</span>
              <span>${esc(activeMeta.fk)}</span>
              <span aria-hidden="true">&middot;</span>
              <span class="vf-mono">${filteredRows.length} rows</span>
            </div>
          </div>
          <div style="min-width: 240px;">
            <input
              type="search"
              class="form-control form-control-sm"
              id="vfTableSearchInput"
              placeholder="Filter rows in ${esc(activeTable)}..."
              value="${esc(tableSearch)}"
            >
          </div>
        </div>

        <div class="p-3 border-bottom" style="background: var(--vf-surface-subtle);">
          <div class="d-flex flex-wrap gap-1" id="vfTableSwitcher">
            ${tableButtonsHtml}
          </div>
        </div>

        <div class="vf-table-wrap">
          <table class="vf-table">
            <thead>
              <tr>${tableHeadHtml}</tr>
            </thead>
            <tbody>
              ${tableBodyHtml}
            </tbody>
          </table>
        </div>
      </section>

      <section class="vf-card">
        <div class="vf-card-header">
          <h3 class="vf-card-title">Module-by-Module Build Progress</h3>
          <span class="small text-muted">${completedCount} of ${STAGE_MODULES.length} stages completed</span>
        </div>
        <div class="vf-table-wrap">
          <table class="vf-table">
            <thead>
              <tr>
                <th>Stage</th>
                <th>Module</th>
                <th>PHP &amp; MySQL Deliverable</th>
                <th class="text-end">Status</th>
              </tr>
            </thead>
            <tbody>
              ${STAGE_MODULES.map(
                (mod) => `
                  <tr>
                    <td class="vf-mono">Stage ${mod.stage}</td>
                    <td class="fw-medium">${esc(mod.title)}</td>
                    <td class="text-muted">${esc(mod.files)}</td>
                    <td class="text-end ${mod.built ? 'vf-status-ok' : 'text-muted'}">
                      ${mod.built ? 'Completed' : 'Queued'}
                    </td>
                  </tr>
                `
              ).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;

    const switcher = document.getElementById('vfTableSwitcher');
    if (switcher) {
      switcher.querySelectorAll('[data-table-key]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeTable = btn.getAttribute('data-table-key');
          tableSearch = '';
          renderSchemaInspector();
        });
      });
    }

    const searchInput = document.getElementById('vfTableSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        tableSearch = e.target.value;
        renderSchemaInspector();
        const restored = document.getElementById('vfTableSearchInput');
        if (restored) {
          restored.focus();
          restored.setSelectionRange(tableSearch.length, tableSearch.length);
        }
      });
    }

    const resetBtn = document.getElementById('vfResetSeedBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        db = window.VastraFlowDB.reset();
        if (db.admins && db.admins[0]) {
          previewAuth.admin = db.admins[0];
        }
        if (window.VastraFlowPreviewPOS && window.VastraFlowPreviewPOS.resetGstToDefault) {
          window.VastraFlowPreviewPOS.resetGstToDefault();
        }
        updateTopbarMeta();
        window.VastraFlow.toast('Demo dataset reset to vastraflow_db.sql seed state.');
        renderSchemaInspector();
      });
    }
  }

  function navigateTo(key, updateHash = true) {
    if (!previewAuth.admin) {
      previewAuth.flash = { type: 'warning', message: 'Please sign in to access StoreTrack.' };
      renderLoginScreen();
      return;
    }

    const validKeys = new Set(STAGE_MODULES.map((m) => m.key));
    const targetKey = validKeys.has(key) ? key : 'dashboard';
    activeView = targetKey;
    if (updateHash && window.location.hash !== '#' + targetKey) {
      try {
        window.history.replaceState(null, '', '#' + targetKey);
      } catch (_) {
        // Ignore restricted history API in sandboxed frames
      }
    }
    if (window.VastraFlow.closeSidebar) window.VastraFlow.closeSidebar();
    if (window.VastraFlowReports) window.VastraFlowReports.destroy();
    key = targetKey;

    if (key === 'dashboard') {
      renderDashboardView();
      return;
    }
    if (key === 'inventory') {
      if (window.VastraFlowDashboard) window.VastraFlowDashboard.destroy();
      const crumb = document.getElementById('vfBreadcrumbTitle');
      if (crumb) crumb.textContent = 'Inventory Management';
      setActiveSidebarLink('inventory');
      if (window.VastraFlowPreviewInventory) {
        window.VastraFlowPreviewInventory.resetToList();
        window.VastraFlowPreviewInventory.render(
          document.getElementById('vfStageContent'),
          db,
          () => window.VastraFlowDB.save(db)
        );
      }
      return;
    }
    if (key === 'pos') {
      if (window.VastraFlowDashboard) window.VastraFlowDashboard.destroy();
      const crumb = document.getElementById('vfBreadcrumbTitle');
      if (crumb) crumb.textContent = 'Billing & POS';
      setActiveSidebarLink('pos');
      if (window.VastraFlowPreviewPOS) {
        window.VastraFlowPreviewPOS.resetToPos();
        window.VastraFlowPreviewPOS.render(
          document.getElementById('vfStageContent'),
          db,
          () => window.VastraFlowDB.save(db)
        );
      }
      return;
    }
    if (key === 'customers') {
      if (window.VastraFlowDashboard) window.VastraFlowDashboard.destroy();
      const crumb = document.getElementById('vfBreadcrumbTitle');
      if (crumb) crumb.textContent = 'Customer Management';
      setActiveSidebarLink('customers');
      if (window.VastraFlowPreviewCustomers) {
        window.VastraFlowPreviewCustomers.resetToList();
        window.VastraFlowPreviewCustomers.render(
          document.getElementById('vfStageContent'),
          db,
          () => window.VastraFlowDB.save(db),
          (saleId) => {
            activeView = 'pos';
            try {
              window.history.replaceState(null, '', '#pos');
            } catch (_) {
              // Ignore restricted history API in sandboxed frames
            }
            const crumbEl = document.getElementById('vfBreadcrumbTitle');
            if (crumbEl) crumbEl.textContent = 'Tax Invoice';
            setActiveSidebarLink('pos');
            window.VastraFlowPreviewPOS.openInvoice(saleId);
            window.VastraFlowPreviewPOS.render(
              document.getElementById('vfStageContent'),
              db,
              () => window.VastraFlowDB.save(db)
            );
          }
        );
      }
      return;
    }
    if (key === 'suppliers') {
      if (window.VastraFlowDashboard) window.VastraFlowDashboard.destroy();
      const crumb = document.getElementById('vfBreadcrumbTitle');
      if (crumb) crumb.textContent = 'Supplier Management';
      setActiveSidebarLink('suppliers');
      if (window.VastraFlowPreviewSuppliers) {
        window.VastraFlowPreviewSuppliers.resetToList();
        window.VastraFlowPreviewSuppliers.render(
          document.getElementById('vfStageContent'),
          db,
          () => window.VastraFlowDB.save(db)
        );
      }
      return;
    }
    if (key === 'purchases') {
      if (window.VastraFlowDashboard) window.VastraFlowDashboard.destroy();
      const crumb = document.getElementById('vfBreadcrumbTitle');
      if (crumb) crumb.textContent = 'Purchase Management';
      setActiveSidebarLink('purchases');
      if (window.VastraFlowPreviewPurchases) {
        window.VastraFlowPreviewPurchases.resetToList();
        window.VastraFlowPreviewPurchases.render(
          document.getElementById('vfStageContent'),
          db,
          () => window.VastraFlowDB.save(db)
        );
      }
      return;
    }
    if (key === 'returns') {
      if (window.VastraFlowDashboard) window.VastraFlowDashboard.destroy();
      const crumb = document.getElementById('vfBreadcrumbTitle');
      if (crumb) crumb.textContent = 'Returns & Exchanges';
      setActiveSidebarLink('returns');
      if (window.VastraFlowPreviewReturns) {
        window.VastraFlowPreviewReturns.resetToList();
        window.VastraFlowPreviewReturns.render(
          document.getElementById('vfStageContent'),
          db,
          () => window.VastraFlowDB.save(db),
          (saleId) => {
            activeView = 'pos';
            try {
              window.history.replaceState(null, '', '#pos');
            } catch (_) {
              // Ignore restricted history API in sandboxed frames
            }
            const crumbEl = document.getElementById('vfBreadcrumbTitle');
            if (crumbEl) crumbEl.textContent = 'Tax Invoice';
            setActiveSidebarLink('pos');
            window.VastraFlowPreviewPOS.openInvoice(saleId);
            window.VastraFlowPreviewPOS.render(
              document.getElementById('vfStageContent'),
              db,
              () => window.VastraFlowDB.save(db)
            );
          }
        );
      }
      return;
    }
    if (key === 'reports') {
      if (window.VastraFlowDashboard) window.VastraFlowDashboard.destroy();
      const crumb = document.getElementById('vfBreadcrumbTitle');
      if (crumb) crumb.textContent = 'Business Reports';
      setActiveSidebarLink('reports');
      if (window.VastraFlowPreviewReports) {
        window.VastraFlowPreviewReports.render(
          document.getElementById('vfStageContent'),
          db,
          () => navigateTo('purchases')
        );
      }
      return;
    }
    if (key === 'settings') {
      if (window.VastraFlowDashboard) window.VastraFlowDashboard.destroy();
      const crumb = document.getElementById('vfBreadcrumbTitle');
      if (crumb) crumb.textContent = 'Settings';
      setActiveSidebarLink('settings');
      if (window.VastraFlowPreviewSettings) {
        window.VastraFlowPreviewSettings.render(
          document.getElementById('vfStageContent'),
          db,
          previewAuth,
          () => window.VastraFlowDB.save(db),
          updateTopbarMeta
        );
      }
      return;
    }
    if (key === 'auth') {
      renderAuthModuleView();
      return;
    }
    if (key === 'foundation') {
      renderSchemaInspector();
      return;
    }

    const target = STAGE_MODULES.find((m) => m.key === key);
    const label = target ? target.title : 'Module';
    window.VastraFlow.toast(label + ' ready.');
  }

  function bindGlobalHandlers() {
    document.querySelectorAll('[data-preview-module]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        navigateTo(link.getAttribute('data-preview-module'));
      });
    });

    const signOutBtn = document.getElementById('vfPreviewSignOutBtn');
    if (signOutBtn) {
      signOutBtn.addEventListener('click', signOut);
    }
    window.addEventListener('hashchange', () => {
      const hashKey = String(window.location.hash || '').replace(/^#/, '');
      if (hashKey && hashKey !== activeView && previewAuth.admin) {
        navigateTo(hashKey, false);
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindGlobalHandlers();
    // Initialize authenticated preview session directly on Executive Dashboard
    // (or the requested hash route; Sign Out still opens Module 1 Admin Login)
    const defaultAdmin = db.admins[0];
    if (defaultAdmin) {
      startSessionForAdmin(defaultAdmin);
      const initialHash = String(window.location.hash || '').replace(/^#/, '');
      const validKeys = new Set(STAGE_MODULES.map((m) => m.key));
      navigateTo(validKeys.has(initialHash) ? initialHash : 'dashboard', false);
    } else {
      renderLoginScreen();
    }
  });
})(window, document);
