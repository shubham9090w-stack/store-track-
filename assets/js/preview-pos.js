/**
 * ============================================================================
 * VastraFlow – Interactive HTML Preview: Module 4 (Billing, POS & Invoice)
 * File: assets/js/preview-pos.js
 * Purpose: Complete POS cart, variant selector, discount & configurable GST
 *          calculator, atomic stock deduction, and printable GST tax invoice.
 * ============================================================================
 */

(function (window, document) {
  'use strict';

  const SIZE_ORDER = { S: 1, M: 2, L: 3, XL: 4, XXL: 5 };

  const state = {
    mode: 'pos', // 'pos' | 'invoice'
    activeInvoiceId: null,
    search: '',
    categoryId: 0,
    customerId: '',
    discountType: 'flat',
    discountValue: 0,
    gstRate: null,
    paymentMethod: 'UPI',
    cart: new Map(), // variant_id -> { variant_id, quantity }
    error: '',
  };

  function nextId(rows) {
    return rows.reduce((max, r) => Math.max(max, Number(r.id) || 0), 0) + 1;
  }

  function formatDateTime(iso) {
    const dt = new Date(String(iso || '').replace(' ', 'T'));
    if (Number.isNaN(dt.getTime())) return String(iso || '—');
    return dt.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function calculateBill(db) {
    let subtotal = 0;
    const lines = [];

    state.cart.forEach((qty, vid) => {
      const variant = db.product_variants.find((v) => v.id === vid);
      if (!variant) return;
      const product = db.products.find((p) => p.id === variant.product_id);
      if (!product) return;
      const lineTotal = Math.round(Number(product.selling_price) * qty * 100) / 100;
      subtotal = Math.round((subtotal + lineTotal) * 100) / 100;
      lines.push({
        variant,
        product,
        quantity: qty,
        unit_price: Number(product.selling_price),
        cost_price_snapshot: Number(product.purchase_price),
        line_total: lineTotal,
      });
    });

    const dVal = Math.max(0, Number(state.discountValue) || 0);
    let discountAmount = 0;
    if (state.discountType === 'percent') {
      discountAmount = Math.round(subtotal * (Math.min(100, dVal) / 100) * 100) / 100;
    } else {
      discountAmount = Math.round(Math.min(subtotal, dVal) * 100) / 100;
    }

    const defaultGst = Number((db.shop_settings[0] || {}).default_gst_rate ?? 12);
    const gstRate = state.gstRate !== null ? Math.max(0, Math.min(28, Number(state.gstRate) || 0)) : defaultGst;
    const taxable = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
    const gstAmount = Math.round(taxable * (gstRate / 100) * 100) / 100;
    const grandTotal = Math.round((taxable + gstAmount) * 100) / 100;

    return { lines, subtotal, discountAmount, taxable, gstRate, gstAmount, grandTotal };
  }

  function renderInvoiceView(container, db, rerender) {
    const esc = window.VastraFlow.escapeHTML;
    const fmt = window.VastraFlow.formatINR;
    const shop = db.shop_settings[0] || {};
    const sale = db.sales.find((s) => s.id === state.activeInvoiceId);

    if (!sale) {
      state.mode = 'pos';
      rerender();
      return;
    }

    const customer = db.customers.find((c) => c.id === sale.customer_id);
    const admin = db.admins[0] || { full_name: 'Administrator' };
    const items = db.sale_items
      .filter((si) => si.sale_id === sale.id)
      .map((si) => {
        const variant = db.product_variants.find((v) => v.id === si.variant_id) || {};
        const product = db.products.find((p) => p.id === variant.product_id) || {};
        return { ...si, variant, product };
      });

    const taxableValue = Math.max(0, Number(sale.subtotal) - Number(sale.discount_amount));

    container.innerHTML = `
      <div class="vf-page-header vf-no-print">
        <div>
          <h2 class="vf-page-title">Tax Invoice <span class="vf-mono">${esc(sale.invoice_no)}</span></h2>
          <p class="vf-page-subtitle">Generated on ${esc(formatDateTime(sale.sale_date))} &middot; Stock updated automatically</p>
        </div>
        <div class="d-flex gap-2">
          <button type="button" class="btn vf-btn-secondary btn-sm" id="vfInvNewSaleBtn">New Sale (POS)</button>
          <button type="button" class="btn vf-btn-primary btn-sm" id="vfInvPrintBtn">Print Invoice</button>
        </div>
      </div>

      <section class="vf-card vf-invoice-sheet">
        <div class="vf-card-body p-4 p-md-5">
          <div class="row pb-4 mb-4 border-bottom align-items-start">
            <div class="col-md-7">
              <h2 class="h4 fw-bold mb-1">${esc(shop.shop_name || 'StoreTrack Apparel')}</h2>
              ${shop.tagline ? `<div class="small text-muted mb-2">${esc(shop.tagline)}</div>` : ''}
              <div class="small text-secondary">
                ${esc(shop.address || '')}, ${esc(shop.city || '')}, ${esc(shop.state || '')} &ndash; ${esc(shop.pincode || '')}
              </div>
              <div class="small text-secondary">
                Phone: ${esc(shop.phone || '')} &middot; Email: ${esc(shop.email || '')}
              </div>
              ${shop.gstin ? `<div class="small fw-medium mt-1">GSTIN: <span class="vf-mono">${esc(shop.gstin)}</span></div>` : ''}
            </div>

            <div class="col-md-5 text-md-end mt-3 mt-md-0">
              <div class="small text-muted fw-semibold">TAX INVOICE</div>
              <div class="h5 vf-mono fw-bold mt-1 mb-2">${esc(sale.invoice_no)}</div>
              <div class="small text-secondary">Date: <span class="vf-mono">${esc(formatDateTime(sale.sale_date))}</span></div>
              <div class="small text-secondary">Payment: <strong>${esc(sale.payment_method)}</strong> &middot; ${esc(sale.payment_status)}</div>
              <div class="small text-secondary">Billed by: ${esc(admin.full_name)}</div>
            </div>
          </div>

          <div class="mb-4">
            <div class="small text-muted fw-semibold mb-1">Billed To</div>
            <div class="fw-semibold">${esc(customer ? customer.full_name : 'Walk-in Customer')}</div>
            ${customer && customer.mobile ? `<div class="small text-secondary">Mobile: <span class="vf-mono">${esc(customer.mobile)}</span></div>` : ''}
            ${customer && customer.city ? `<div class="small text-secondary">${esc(customer.city)}</div>` : ''}
          </div>

          <div class="vf-table-wrap border rounded mb-4">
            <table class="vf-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Garment Description</th>
                  <th>Size / Colour</th>
                  <th class="text-end">Qty</th>
                  <th class="text-end">Unit Price</th>
                  <th class="text-end">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${items
                  .map(
                    (it, idx) => `
                    <tr>
                      <td class="vf-mono text-muted">${idx + 1}</td>
                      <td>
                        <div class="fw-medium">${esc(it.product.name || 'Garment')}</div>
                        <div class="small text-muted vf-mono">${esc(it.variant.sku_variant || '')}</div>
                      </td>
                      <td>
                        <span class="vf-mono fw-medium">${esc(it.variant.size || '')}</span>
                        <span class="text-muted">&middot;</span>
                        <span>${esc(it.variant.colour || '')}</span>
                      </td>
                      <td class="text-end vf-mono">${it.quantity}</td>
                      <td class="text-end vf-mono">${esc(fmt(it.unit_price))}</td>
                      <td class="text-end vf-mono fw-medium">${esc(fmt(it.line_total))}</td>
                    </tr>
                  `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>

          <div class="row justify-content-end">
            <div class="col-md-5">
              <div class="vf-bill-summary">
                <div class="vf-bill-row">
                  <span class="text-muted">Subtotal</span>
                  <span class="vf-mono">${esc(fmt(sale.subtotal))}</span>
                </div>
                ${
                  Number(sale.discount_amount) > 0
                    ? `
                      <div class="vf-bill-row">
                        <span class="text-muted">Discount ${sale.discount_type === 'percent' ? '(' + Number(sale.discount_value).toFixed(1) + '%)' : ''}</span>
                        <span class="vf-mono">-${esc(fmt(sale.discount_amount))}</span>
                      </div>
                    `
                    : ''
                }
                <div class="vf-bill-row">
                  <span class="text-muted">Taxable Value</span>
                  <span class="vf-mono">${esc(fmt(taxableValue))}</span>
                </div>
                <div class="vf-bill-row">
                  <span class="text-muted">GST (${Number(sale.gst_rate).toFixed(2)}%)</span>
                  <span class="vf-mono">${esc(fmt(sale.gst_amount))}</span>
                </div>
                <div class="vf-bill-row vf-bill-grand">
                  <span>Grand Total (INR)</span>
                  <span class="vf-mono">${esc(fmt(sale.grand_total))}</span>
                </div>
              </div>
            </div>
          </div>

          ${
            shop.receipt_footer
              ? `<div class="mt-5 pt-3 border-top small text-muted text-center">${esc(shop.receipt_footer)}</div>`
              : ''
          }
        </div>
      </section>
    `;

    document.getElementById('vfInvNewSaleBtn')?.addEventListener('click', () => {
      state.mode = 'pos';
      state.activeInvoiceId = null;
      rerender();
    });

    document.getElementById('vfInvPrintBtn')?.addEventListener('click', () => {
      window.print();
    });
  }

  function renderPosView(container, db, saveDb, rerender) {
    const esc = window.VastraFlow.escapeHTML;
    const fmt = window.VastraFlow.formatINR;
    const bill = calculateBill(db);

    const activeProducts = db.products.filter((p) => p.status === 'active');
    const q = state.search.trim().toLowerCase();

    const filteredProducts = activeProducts.filter((prod) => {
      if (state.categoryId > 0 && Number(prod.category_id) !== state.categoryId) return false;
      const pVars = db.product_variants.filter((v) => v.product_id === prod.id);
      if (pVars.length === 0) return false;
      if (!q) return true;
      const cat = db.categories.find((c) => c.id === prod.category_id);
      const hay = `${prod.name} ${prod.product_code} ${prod.brand || ''} ${cat ? cat.name : ''}`.toLowerCase();
      const vMatch = pVars.some((v) => `${v.sku_variant} ${v.size} ${v.colour}`.toLowerCase().includes(q));
      return hay.includes(q) || vMatch;
    });

    const recentSales = [...db.sales]
      .sort((a, b) => b.id - a.id)
      .slice(0, 6);

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">Billing &amp; Point of Sale (POS)</h2>
          <p class="vf-page-subtitle">
            Pick size &amp; colour variants, apply discounts and configurable GST, deduct inventory automatically, and print tax invoices.
          </p>
        </div>
      </div>

      <div class="row g-4 align-items-start">
        <div class="col-lg-7">
          <section class="vf-card mb-4">
            <div class="vf-card-body py-3 border-bottom">
              <div class="row g-2">
                <div class="col-md-7">
                  <input
                    type="search"
                    class="form-control"
                    id="vfPrevPosSearch"
                    value="${esc(state.search)}"
                    placeholder="Search garment name, code, colour, or variant SKU..."
                  >
                </div>
                <div class="col-md-5">
                  <select class="form-select" id="vfPrevPosCat">
                    <option value="0">All Clothing Categories</option>
                    ${db.categories
                      .map(
                        (c) =>
                          `<option value="${c.id}" ${state.categoryId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`
                      )
                      .join('')}
                  </select>
                </div>
              </div>
            </div>

            <div class="vf-card-body">
              ${
                filteredProducts.length === 0
                  ? '<div class="vf-empty-state">No matching clothing items found.</div>'
                  : filteredProducts
                      .map((prod) => {
                        const cat = db.categories.find((c) => c.id === prod.category_id);
                        const variants = db.product_variants
                          .filter((v) => v.product_id === prod.id)
                          .sort((a, b) => (SIZE_ORDER[a.size] || 9) - (SIZE_ORDER[b.size] || 9));

                        return `
                          <div class="vf-pos-product-item">
                            <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                              <div>
                                <div class="fw-semibold">${esc(prod.name)}</div>
                                <div class="small text-muted">
                                  <span class="vf-mono">${esc(prod.product_code)}</span>
                                  <span aria-hidden="true">&middot;</span>
                                  <span>${esc(cat ? cat.name : '')}</span>
                                </div>
                              </div>
                              <div class="vf-mono fw-semibold text-nowrap">${esc(fmt(prod.selling_price))}</div>
                            </div>
                            <div class="d-flex flex-wrap gap-2">
                              ${variants
                                .map((v) => {
                                  const inCart = state.cart.get(v.id) || 0;
                                  const remaining = Math.max(0, Number(v.stock_quantity) - inCart);
                                  const disabled = remaining <= 0;
                                  return `
                                    <button
                                      type="button"
                                      class="vf-pos-variant-btn ${disabled ? 'is-disabled' : ''}"
                                      data-pos-add="${v.id}"
                                      ${disabled ? 'disabled' : ''}
                                    >
                                      <span class="vf-mono fw-semibold">${esc(v.size)}</span>
                                      <span class="vf-swatch m-0" style="background:${esc(v.colour_hex)};"></span>
                                      <span>${esc(v.colour)}</span>
                                      <span class="vf-mono small ${remaining <= 3 ? 'vf-status-warn' : 'text-muted'}">(${remaining})</span>
                                    </button>
                                  `;
                                })
                                .join('')}
                            </div>
                          </div>
                        `;
                      })
                      .join('')
              }
            </div>
          </section>

          <section class="vf-card">
            <div class="vf-card-header">
              <h3 class="vf-card-title">Recent Invoices</h3>
              <span class="small text-muted">Click View / Print to inspect</span>
            </div>
            <div class="vf-table-wrap">
              <table class="vf-table">
                <thead>
                  <tr>
                    <th>Invoice No</th>
                    <th>Customer</th>
                    <th>Payment</th>
                    <th class="text-end">Total</th>
                    <th class="text-end">Invoice</th>
                  </tr>
                </thead>
                <tbody>
                  ${
                    recentSales.length === 0
                      ? '<tr><td colspan="5" class="vf-empty-state">No invoices generated yet. Complete a sale on the right to issue your first bill.</td></tr>'
                      : recentSales
                          .map((s) => {
                            const cust = db.customers.find((c) => c.id === s.customer_id);
                            return `
                              <tr>
                                <td class="vf-mono fw-medium">${esc(s.invoice_no)}</td>
                                <td>${esc(cust ? cust.full_name : 'Walk-in Customer')}</td>
                                <td class="text-muted">${esc(s.payment_method)}</td>
                                <td class="text-end vf-mono">${esc(fmt(s.grand_total))}</td>
                                <td class="text-end">
                                  <button type="button" class="btn vf-btn-secondary btn-sm py-0 px-2" data-view-inv="${s.id}">
                                    View / Print
                                  </button>
                                </td>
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

        <div class="col-lg-5">
          <section class="vf-card vf-pos-cart-card">
            <div class="vf-card-header">
              <h3 class="vf-card-title">Current Bill Cart</h3>
              <button type="button" class="vf-text-action" id="vfPrevClearCart">Clear Cart</button>
            </div>

            <div class="vf-card-body border-bottom py-3">
              <label for="vfPrevPosCustomer" class="form-label">Customer</label>
              <select class="form-select form-select-sm" id="vfPrevPosCustomer">
                <option value="">Walk-in Customer (No profile)</option>
                ${db.customers
                  .map(
                    (c) =>
                      `<option value="${c.id}" ${String(state.customerId) === String(c.id) ? 'selected' : ''}>${esc(c.full_name)} (${esc(c.mobile)})</option>`
                  )
                  .join('')}
              </select>
            </div>

            <div class="vf-pos-cart-list">
              ${
                bill.lines.length === 0
                  ? '<div class="vf-empty-state py-4">Select a garment size &amp; colour on the left to start billing.</div>'
                  : bill.lines
                      .map(
                        (line) => `
                        <div class="vf-pos-cart-row">
                          <div class="min-w-0">
                            <div class="fw-medium text-truncate">${esc(line.product.name)}</div>
                            <div class="small text-muted">
                              <span class="vf-mono">${esc(line.variant.size)}</span>
                              &middot;
                              <span class="vf-swatch" style="background:${esc(line.variant.colour_hex)};"></span>${esc(line.variant.colour)}
                              &middot;
                              <span class="vf-mono">${esc(fmt(line.unit_price))}</span>
                            </div>
                          </div>
                          <div class="d-flex align-items-center gap-2 flex-shrink-0">
                            <div class="vf-qty-stepper">
                              <button type="button" data-cart-dec="${line.variant.id}">&minus;</button>
                              <span class="vf-mono">${line.quantity}</span>
                              <button type="button" data-cart-inc="${line.variant.id}">+</button>
                            </div>
                            <div class="vf-mono fw-medium text-end" style="min-width:82px;">${esc(fmt(line.line_total))}</div>
                            <button type="button" class="btn vf-btn-danger-outline btn-sm py-0 px-2" data-cart-rem="${line.variant.id}">&times;</button>
                          </div>
                        </div>
                      `
                      )
                      .join('')
              }
            </div>

            <div class="vf-card-body border-top" style="background: var(--vf-surface-subtle);">
              <div class="row g-2 mb-3">
                <div class="col-6">
                  <label for="vfPrevDiscType" class="form-label">Discount Type</label>
                  <select class="form-select form-select-sm" id="vfPrevDiscType">
                    <option value="flat" ${state.discountType === 'flat' ? 'selected' : ''}>Flat (₹)</option>
                    <option value="percent" ${state.discountType === 'percent' ? 'selected' : ''}>Percent (%)</option>
                  </select>
                </div>
                <div class="col-6">
                  <label for="vfPrevDiscVal" class="form-label">Discount Value</label>
                  <input type="number" step="0.01" min="0" class="form-control form-control-sm vf-mono text-end" id="vfPrevDiscVal" value="${state.discountValue}">
                </div>
                <div class="col-6">
                  <label for="vfPrevGstRate" class="form-label">GST Rate (%)</label>
                  <input type="number" step="0.5" min="0" max="28" class="form-control form-control-sm vf-mono text-end" id="vfPrevGstRate" value="${bill.gstRate.toFixed(2)}">
                </div>
                <div class="col-6">
                  <label for="vfPrevPayMethod" class="form-label">Payment Method</label>
                  <select class="form-select form-select-sm" id="vfPrevPayMethod">
                    ${['UPI', 'Cash', 'Card', 'Split']
                      .map((m) => `<option value="${m}" ${state.paymentMethod === m ? 'selected' : ''}>${m}</option>`)
                      .join('')}
                  </select>
                </div>
              </div>

              <div class="vf-bill-summary">
                <div class="vf-bill-row">
                  <span class="text-muted">Subtotal</span>
                  <span class="vf-mono" id="vfPrevBillSub">${esc(fmt(bill.subtotal))}</span>
                </div>
                <div class="vf-bill-row">
                  <span class="text-muted">Discount</span>
                  <span class="vf-mono vf-status-ok" id="vfPrevBillDisc">-${esc(fmt(bill.discountAmount))}</span>
                </div>
                <div class="vf-bill-row">
                  <span class="text-muted">GST (<span id="vfPrevBillGstLbl">${bill.gstRate.toFixed(2)}</span>%)</span>
                  <span class="vf-mono" id="vfPrevBillGst">${esc(fmt(bill.gstAmount))}</span>
                </div>
                <div class="vf-bill-row vf-bill-grand">
                  <span>Grand Total</span>
                  <span class="vf-mono" id="vfPrevBillGrand">${esc(fmt(bill.grandTotal))}</span>
                </div>
              </div>

              ${state.error ? `<div class="alert vf-alert vf-alert-danger mt-3 mb-0">${esc(state.error)}</div>` : ''}

              <button type="button" class="btn vf-btn-primary w-100 py-2 mt-3" id="vfPrevCheckoutBtn" ${bill.lines.length === 0 ? 'disabled' : ''}>
                Complete Sale &amp; Generate Invoice
              </button>
            </div>
          </section>
        </div>
      </div>
    `;

    // Bind search & filter
    const searchEl = document.getElementById('vfPrevPosSearch');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        state.search = e.target.value;
        rerender();
        const restored = document.getElementById('vfPrevPosSearch');
        if (restored) {
          restored.focus();
          restored.setSelectionRange(state.search.length, state.search.length);
        }
      });
    }

    document.getElementById('vfPrevPosCat')?.addEventListener('change', (e) => {
      state.categoryId = Number(e.target.value) || 0;
      rerender();
    });

    // Add variant to cart
    container.querySelectorAll('[data-pos-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vid = Number(btn.getAttribute('data-pos-add'));
        const variant = db.product_variants.find((v) => v.id === vid);
        if (!variant) return;
        const current = state.cart.get(vid) || 0;
        if (current >= Number(variant.stock_quantity)) {
          window.VastraFlow.toast(`Only ${variant.stock_quantity} unit(s) in stock.`);
          return;
        }
        state.error = '';
        state.cart.set(vid, current + 1);
        rerender();
      });
    });

    // Stepper & remove controls
    container.querySelectorAll('[data-cart-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vid = Number(btn.getAttribute('data-cart-dec'));
        const cur = state.cart.get(vid) || 0;
        if (cur <= 1) state.cart.delete(vid);
        else state.cart.set(vid, cur - 1);
        rerender();
      });
    });

    container.querySelectorAll('[data-cart-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vid = Number(btn.getAttribute('data-cart-inc'));
        const variant = db.product_variants.find((v) => v.id === vid);
        const cur = state.cart.get(vid) || 0;
        if (!variant || cur >= Number(variant.stock_quantity)) {
          window.VastraFlow.toast('Stock limit reached.');
          return;
        }
        state.cart.set(vid, cur + 1);
        rerender();
      });
    });

    container.querySelectorAll('[data-cart-rem]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.cart.delete(Number(btn.getAttribute('data-cart-rem')));
        rerender();
      });
    });

    document.getElementById('vfPrevClearCart')?.addEventListener('click', () => {
      state.cart.clear();
      state.error = '';
      rerender();
    });

    document.getElementById('vfPrevPosCustomer')?.addEventListener('change', (e) => {
      state.customerId = e.target.value;
    });

    function syncLiveTotals() {
      const live = calculateBill(db);
      const subEl = document.getElementById('vfPrevBillSub');
      const discEl = document.getElementById('vfPrevBillDisc');
      const gstLblEl = document.getElementById('vfPrevBillGstLbl');
      const gstEl = document.getElementById('vfPrevBillGst');
      const grandEl = document.getElementById('vfPrevBillGrand');
      if (subEl) subEl.textContent = fmt(live.subtotal);
      if (discEl) discEl.textContent = '-' + fmt(live.discountAmount);
      if (gstLblEl) gstLblEl.textContent = live.gstRate.toFixed(2);
      if (gstEl) gstEl.textContent = fmt(live.gstAmount);
      if (grandEl) grandEl.textContent = fmt(live.grandTotal);
    }

    document.getElementById('vfPrevDiscType')?.addEventListener('change', (e) => {
      state.discountType = e.target.value;
      syncLiveTotals();
    });

    document.getElementById('vfPrevDiscVal')?.addEventListener('input', (e) => {
      state.discountValue = Math.max(0, parseFloat(e.target.value) || 0);
      syncLiveTotals();
    });

    document.getElementById('vfPrevGstRate')?.addEventListener('input', (e) => {
      const parsed = parseFloat(e.target.value);
      state.gstRate = Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(28, parsed));
      syncLiveTotals();
    });

    document.getElementById('vfPrevPayMethod')?.addEventListener('change', (e) => {
      state.paymentMethod = e.target.value;
    });

    // View existing invoice
    container.querySelectorAll('[data-view-inv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeInvoiceId = Number(btn.getAttribute('data-view-inv'));
        state.mode = 'invoice';
        rerender();
      });
    });

    // Complete Sale & Deduct Inventory Atomically
    document.getElementById('vfPrevCheckoutBtn')?.addEventListener('click', () => {
      const liveBill = calculateBill(db);
      if (liveBill.lines.length === 0) return;

      // Verify all variants have enough stock before mutating anything (mirrors SQL transaction)
      for (const line of liveBill.lines) {
        if (Number(line.variant.stock_quantity) < line.quantity) {
          state.error = `Insufficient stock for ${line.product.name} (${line.variant.size} / ${line.variant.colour}).`;
          rerender();
          return;
        }
      }

      const shop = db.shop_settings[0] || { invoice_prefix: 'ST' };
      const prefix = String(shop.invoice_prefix || 'ST').toUpperCase();
      const todayCompact = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const saleId = nextId(db.sales);
      const seq = String(saleId).padStart(4, '0');
      const invoiceNo = `${prefix}-${todayCompact}-${seq}`;
      const nowStr = new Date().toISOString().slice(0, 19).replace('T', ' ');
      const validCustomerId =
        state.customerId && db.customers.some((c) => Number(c.id) === Number(state.customerId))
          ? Number(state.customerId)
          : null;
      const storedDiscountVal =
        state.discountType === 'percent' ? Math.min(100, Math.max(0, Number(state.discountValue) || 0)) : liveBill.discountAmount;

      db.sales.push({
        id: saleId,
        invoice_no: invoiceNo,
        customer_id: validCustomerId,
        subtotal: liveBill.subtotal,
        discount_type: state.discountType,
        discount_value: storedDiscountVal,
        discount_amount: liveBill.discountAmount,
        gst_rate: liveBill.gstRate,
        gst_amount: liveBill.gstAmount,
        grand_total: liveBill.grandTotal,
        payment_method: state.paymentMethod,
        payment_status: 'Paid',
        sale_date: nowStr,
      });

      liveBill.lines.forEach((line) => {
        db.sale_items.push({
          id: nextId(db.sale_items),
          sale_id: saleId,
          variant_id: line.variant.id,
          quantity: line.quantity,
          unit_price: line.unit_price,
          cost_price_snapshot: line.cost_price_snapshot,
          line_total: line.line_total,
        });
        line.variant.stock_quantity = Number(line.variant.stock_quantity) - line.quantity;
      });

      saveDb();
      state.cart.clear();
      state.discountValue = 0;
      state.gstRate = null;
      state.error = '';
      state.activeInvoiceId = saleId;
      state.mode = 'invoice';
      window.VastraFlow.toast(`Invoice ${invoiceNo} generated & stock deducted.`);
      rerender();
    });
  }

  window.VastraFlowPreviewPOS = {
    resetToPos() {
      state.mode = 'pos';
      state.gstRate = null;
    },
    resetGstToDefault() {
      state.gstRate = null;
    },
    openInvoice(saleId) {
      state.activeInvoiceId = Number(saleId);
      state.mode = 'invoice';
    },
    render(container, db, saveDb) {
      const rerender = () => this.render(container, db, saveDb);
      if (state.mode === 'invoice' && state.activeInvoiceId) {
        renderInvoiceView(container, db, rerender);
      } else {
        renderPosView(container, db, saveDb, rerender);
      }
    },
  };
})(window, document);
