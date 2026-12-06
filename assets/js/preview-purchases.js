/**
 * ============================================================================
 * VastraFlow – Interactive Preview Module 7: Purchase Management
 * File: assets/js/preview-purchases.js
 * Mirrors:
 *   - modules/purchases/index.php
 *   - modules/purchases/create.php
 *   - modules/purchases/view.php
 *   - assets/js/purchases.js
 * ============================================================================
 */

(function (window) {
  'use strict';

  const state = {
    mode: 'list', // 'list' | 'create' | 'view'
    supplierFilter: 0,
    statusFilter: 'all',
    viewingPurchaseId: null,
    draftRows: [],
  };

  function sizeRank(size) {
    return { S: 1, M: 2, L: 3, XL: 4, XXL: 5 }[size] || 9;
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(String(dateStr).slice(0, 10) + 'T00:00:00');
    if (Number.isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function getActiveVariants(db) {
    const activeMap = new Map(
      db.products.filter((p) => p.status === 'active').map((p) => [p.id, p])
    );
    return db.product_variants
      .filter((v) => activeMap.has(v.product_id))
      .map((v) => {
        const p = activeMap.get(v.product_id);
        return {
          ...v,
          product_name: p.name,
          purchase_price: Number(p.purchase_price || 0),
        };
      })
      .sort(
        (a, b) =>
          a.product_name.localeCompare(b.product_name) ||
          sizeRank(a.size) - sizeRank(b.size) ||
          a.colour.localeCompare(b.colour)
      );
  }

  function renderList(container, db, onMutate) {
    const esc = window.VastraFlow.escapeHTML;
    const fmt = window.VastraFlow.formatINR;

    const supplierMap = new Map(db.suppliers.map((s) => [s.id, s]));
    const piecesMap = new Map();
    let totalUnitsReceived = 0;

    db.purchase_items.forEach((pi) => {
      const qty = Number(pi.quantity || 0);
      totalUnitsReceived += qty;
      piecesMap.set(pi.purchase_id, (piecesMap.get(pi.purchase_id) || 0) + qty);
    });

    const totalOrders = db.purchases.length;
    const totalSpend = db.purchases.reduce((sum, p) => sum + Number(p.total_amount || 0), 0);
    const unpaidOrders = db.purchases.filter((p) => p.payment_status !== 'Paid').length;

    const filtered = db.purchases
      .filter((po) => {
        if (state.supplierFilter > 0 && Number(po.supplier_id) !== state.supplierFilter) {
          return false;
        }
        if (state.statusFilter !== 'all' && po.payment_status !== state.statusFilter) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          String(b.purchase_date || '').localeCompare(String(a.purchase_date || '')) ||
          Number(b.id) - Number(a.id)
      );

    const supplierOptions = [...db.suppliers]
      .sort((a, b) => a.company_name.localeCompare(b.company_name))
      .map(
        (s) =>
          `<option value="${s.id}" ${state.supplierFilter === s.id ? 'selected' : ''}>${esc(s.company_name)}</option>`
      )
      .join('');

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">Purchase Management</h2>
          <p class="vf-page-subtitle">
            Record wholesale stock purchases from suppliers and automatically replenish size &amp; colour variant inventory.
          </p>
        </div>
        <button type="button" class="btn vf-btn-primary btn-sm" id="vfPreviewNewPoBtn">
          Record Stock Purchase
        </button>
      </div>

      <section class="vf-kpi-grid mb-4" aria-label="Purchase summary">
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Purchase Orders</div>
          <div class="vf-kpi-value">${totalOrders}</div>
          <div class="vf-kpi-meta">Recorded stock shipments</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Total Procurement Cost</div>
          <div class="vf-kpi-value">${esc(fmt(totalSpend))}</div>
          <div class="vf-kpi-meta">Includes wholesale input GST</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Garments Received</div>
          <div class="vf-kpi-value">${totalUnitsReceived}</div>
          <div class="vf-kpi-meta">Units added to variant stock</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Partial / Pending POs</div>
          <div class="vf-kpi-value ${unpaidOrders > 0 ? 'vf-status-warn' : 'vf-status-ok'}">${unpaidOrders}</div>
          <div class="vf-kpi-meta">Require payment follow-up</div>
        </div>
      </section>

      <section class="vf-card mb-4">
        <div class="vf-card-body py-3">
          <div class="row g-2 align-items-end">
            <div class="col-md-5">
              <label for="vfPreviewPoSupplierFilter" class="form-label">Filter by Supplier</label>
              <select class="form-select" id="vfPreviewPoSupplierFilter">
                <option value="0">All Suppliers</option>
                ${supplierOptions}
              </select>
            </div>
            <div class="col-md-3">
              <label for="vfPreviewPoStatusFilter" class="form-label">Payment Status</label>
              <select class="form-select" id="vfPreviewPoStatusFilter">
                <option value="all" ${state.statusFilter === 'all' ? 'selected' : ''}>All Statuses</option>
                <option value="Paid" ${state.statusFilter === 'Paid' ? 'selected' : ''}>Paid</option>
                <option value="Partial" ${state.statusFilter === 'Partial' ? 'selected' : ''}>Partial</option>
                <option value="Pending" ${state.statusFilter === 'Pending' ? 'selected' : ''}>Pending</option>
              </select>
            </div>
            <div class="col-md-4 d-flex gap-2">
              <button type="button" class="btn vf-btn-secondary flex-grow-1" id="vfPreviewPoResetFilter">
                Reset Filters
              </button>
            </div>
          </div>
        </div>
      </section>

      <section class="vf-card">
        <div class="vf-card-header">
          <h3 class="vf-card-title">Stock Purchase History</h3>
          <span class="small text-muted vf-mono">${filtered.length} order(s)</span>
        </div>
        <div class="vf-table-wrap">
          <table class="vf-table">
            <thead>
              <tr>
                <th>Purchase No</th>
                <th>Supplier</th>
                <th>Bill Ref</th>
                <th>Date</th>
                <th class="text-end">Pieces</th>
                <th>Payment</th>
                <th class="text-end">Total Cost</th>
                <th class="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length === 0
                  ? '<tr><td colspan="8" class="vf-empty-state">No stock purchases match the selected filters.</td></tr>'
                  : filtered
                      .map((po) => {
                        const sp = supplierMap.get(po.supplier_id);
                        const pieces = piecesMap.get(po.id) || 0;
                        const stCls =
                          po.payment_status === 'Paid'
                            ? 'vf-status-ok'
                            : po.payment_status === 'Pending'
                              ? 'vf-status-danger'
                              : 'vf-status-warn';
                        return `
                          <tr>
                            <td class="vf-mono fw-medium">${esc(po.purchase_no)}</td>
                            <td>${esc(sp ? sp.company_name : 'Unknown Supplier')}</td>
                            <td class="vf-mono text-muted">${esc(po.supplier_invoice_no || '—')}</td>
                            <td class="vf-mono text-muted">${esc(formatDate(po.purchase_date))}</td>
                            <td class="text-end vf-mono">${pieces}</td>
                            <td class="${stCls}">${esc(po.payment_status)}</td>
                            <td class="text-end vf-mono fw-medium">${esc(fmt(po.total_amount))}</td>
                            <td class="text-end">
                              <button type="button" class="btn vf-btn-secondary btn-sm py-0 px-2" data-view-po="${po.id}">
                                View Details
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
    `;

    document.getElementById('vfPreviewNewPoBtn')?.addEventListener('click', () => {
      const variants = getActiveVariants(db);
      const lowVariant =
        variants.find((v) => Number(v.stock_quantity) <= Number(v.low_stock_threshold || 5)) ||
        variants[0];
      state.draftRows = [
        {
          variant_id: lowVariant ? lowVariant.id : 0,
          quantity: 10,
          unit_cost: lowVariant ? lowVariant.purchase_price : 0,
        },
      ];
      state.mode = 'create';
      render(container, db, onMutate);
    });

    document.getElementById('vfPreviewPoSupplierFilter')?.addEventListener('change', (e) => {
      state.supplierFilter = Number(e.target.value) || 0;
      render(container, db, onMutate);
    });

    document.getElementById('vfPreviewPoStatusFilter')?.addEventListener('change', (e) => {
      state.statusFilter = e.target.value;
      render(container, db, onMutate);
    });

    document.getElementById('vfPreviewPoResetFilter')?.addEventListener('click', () => {
      state.supplierFilter = 0;
      state.statusFilter = 'all';
      render(container, db, onMutate);
    });

    container.querySelectorAll('[data-view-po]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.viewingPurchaseId = Number(btn.getAttribute('data-view-po'));
        state.mode = 'view';
        render(container, db, onMutate);
      });
    });
  }

  function renderCreate(container, db, onMutate) {
    const esc = window.VastraFlow.escapeHTML;
    const fmt = window.VastraFlow.formatINR;
    const settings = db.shop_settings[0] || { default_gst_rate: 12 };
    const variants = getActiveVariants(db);
    const today = new Date().toISOString().slice(0, 10);

    const supplierOptions = [...db.suppliers]
      .sort((a, b) => a.company_name.localeCompare(b.company_name))
      .map((s) => `<option value="${s.id}">${esc(s.company_name)} (${esc(s.city || 'India')})</option>`)
      .join('');

    function buildVariantOptions(selectedId) {
      return (
        '<option value="">Select Garment Variant...</option>' +
        variants
          .map(
            (v) =>
              `<option value="${v.id}" data-cost="${v.purchase_price.toFixed(2)}" ${
                Number(selectedId) === v.id ? 'selected' : ''
              }>${esc(v.product_name)} — ${esc(v.size)} / ${esc(v.colour)} (In stock: ${v.stock_quantity})</option>`
          )
          .join('')
      );
    }

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">Record New Stock Purchase</h2>
          <p class="vf-page-subtitle">
            Add incoming garments from a supplier; variant inventory increases automatically upon saving.
          </p>
        </div>
        <button type="button" class="btn vf-btn-secondary btn-sm" id="vfPreviewPoBackBtn">
          Back to Purchases
        </button>
      </div>

      <form id="vfPreviewPoForm">
        <section class="vf-card mb-4">
          <div class="vf-card-header"><h3 class="vf-card-title">Purchase Order Details</h3></div>
          <div class="vf-card-body">
            <div class="row g-3">
              <div class="col-md-4">
                <label for="vfPoSupplier" class="form-label">Supplier *</label>
                <select class="form-select" id="vfPoSupplier" required>
                  <option value="">Select Supplier</option>
                  ${supplierOptions}
                </select>
              </div>
              <div class="col-md-3">
                <label for="vfPoBillRef" class="form-label">Supplier Bill / Invoice Ref</label>
                <input type="text" class="form-control vf-mono" id="vfPoBillRef" placeholder="e.g., STG-9045">
              </div>
              <div class="col-md-2">
                <label for="vfPoDate" class="form-label">Purchase Date *</label>
                <input type="date" class="form-control vf-mono" id="vfPoDate" value="${esc(today)}" required>
              </div>
              <div class="col-md-3">
                <label for="vfPoPayStatus" class="form-label">Payment Status</label>
                <select class="form-select" id="vfPoPayStatus">
                  <option value="Paid" selected>Paid</option>
                  <option value="Partial">Partial</option>
                  <option value="Pending">Pending</option>
                </select>
              </div>
              <div class="col-md-3">
                <label for="vfPoTaxRate" class="form-label">Input GST / Tax (%)</label>
                <input type="number" step="0.5" min="0" max="28" class="form-control vf-mono text-end" id="vfPoTaxRate" value="${Number(settings.default_gst_rate || 12).toFixed(2)}">
              </div>
              <div class="col-md-9">
                <label for="vfPoNotes" class="form-label">Shipment Notes</label>
                <input type="text" class="form-control" id="vfPoNotes" placeholder="e.g., Restock for low-inventory M and L sizes">
              </div>
            </div>
          </div>
        </section>

        <section class="vf-card">
          <div class="vf-card-header">
            <div>
              <h3 class="vf-card-title">Purchased Garment Variants</h3>
              <div class="small text-muted">Each line item atomically increases the variant's stock quantity in <span class="vf-mono">product_variants</span>.</div>
            </div>
            <button type="button" class="btn vf-btn-secondary btn-sm" id="vfPreviewAddPoRow">+ Add Item Row</button>
          </div>
          <div class="vf-table-wrap">
            <table class="vf-table">
              <thead>
                <tr>
                  <th>Product Variant (Size / Colour / Current Stock)</th>
                  <th style="width: 110px;" class="text-end">Qty</th>
                  <th style="width: 150px;" class="text-end">Unit Cost (₹)</th>
                  <th style="width: 150px;" class="text-end">Line Total</th>
                  <th style="width: 54px;"></th>
                </tr>
              </thead>
              <tbody id="vfPreviewPoRows">
                ${state.draftRows
                  .map(
                    (row) => `
                    <tr class="vf-po-row">
                      <td>
                        <select class="form-select form-select-sm vf-po-variant-select" required>
                          ${buildVariantOptions(row.variant_id)}
                        </select>
                      </td>
                      <td>
                        <input type="number" min="1" class="form-control form-control-sm text-end vf-mono vf-po-qty" value="${row.quantity}" required>
                      </td>
                      <td>
                        <input type="number" step="0.01" min="0" class="form-control form-control-sm text-end vf-mono vf-po-cost" value="${Number(row.unit_cost).toFixed(2)}" required>
                      </td>
                      <td class="text-end vf-mono fw-medium vf-po-line-total">${esc(fmt(row.quantity * row.unit_cost))}</td>
                      <td class="text-end">
                        <button type="button" class="btn vf-btn-danger-outline btn-sm py-1 px-2 vf-remove-po-row" aria-label="Remove row">&times;</button>
                      </td>
                    </tr>
                  `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
          <div class="vf-card-body border-top" style="background: var(--vf-surface-subtle);">
            <div class="row justify-content-end">
              <div class="col-md-5">
                <div class="vf-bill-summary border-0 pt-0">
                  <div class="vf-bill-row">
                    <span class="text-muted">Purchase Subtotal</span>
                    <span class="vf-mono" id="vfPreviewPoSub">₹0.00</span>
                  </div>
                  <div class="vf-bill-row">
                    <span class="text-muted">Input GST (<span id="vfPreviewPoTaxLbl">12.00</span>%)</span>
                    <span class="vf-mono" id="vfPreviewPoTax">₹0.00</span>
                  </div>
                  <div class="vf-bill-row vf-bill-grand">
                    <span>Total Purchase Cost</span>
                    <span class="vf-mono" id="vfPreviewPoGrand">₹0.00</span>
                  </div>
                </div>
                <button type="submit" class="btn vf-btn-primary w-100 py-2 mt-3">
                  Save Purchase &amp; Restock Inventory
                </button>
              </div>
            </div>
          </div>
        </section>
      </form>
    `;

    // Pre-select first supplier for faster testing
    const supplierSelect = document.getElementById('vfPoSupplier');
    if (supplierSelect && db.suppliers.length > 0) {
      supplierSelect.value = String(db.suppliers[0].id);
    }

    const tbody = document.getElementById('vfPreviewPoRows');
    const taxInput = document.getElementById('vfPoTaxRate');

    function recalc() {
      let subtotal = 0;
      tbody.querySelectorAll('.vf-po-row').forEach((tr) => {
        const qty = Math.max(0, Number(tr.querySelector('.vf-po-qty')?.value) || 0);
        const cost = Math.max(0, Number(tr.querySelector('.vf-po-cost')?.value) || 0);
        const line = Math.round(qty * cost * 100) / 100;
        subtotal = Math.round((subtotal + line) * 100) / 100;
        const cell = tr.querySelector('.vf-po-line-total');
        if (cell) cell.textContent = fmt(line);
      });

      const rate = Math.min(28, Math.max(0, Number(taxInput?.value) || 0));
      const tax = Math.round(subtotal * (rate / 100) * 100) / 100;
      const grand = Math.round((subtotal + tax) * 100) / 100;

      const subEl = document.getElementById('vfPreviewPoSub');
      const taxLblEl = document.getElementById('vfPreviewPoTaxLbl');
      const taxEl = document.getElementById('vfPreviewPoTax');
      const grandEl = document.getElementById('vfPreviewPoGrand');
      if (subEl) subEl.textContent = fmt(subtotal);
      if (taxLblEl) taxLblEl.textContent = rate.toFixed(2);
      if (taxEl) taxEl.textContent = fmt(tax);
      if (grandEl) grandEl.textContent = fmt(grand);
    }

    function bindRowEvents(tr) {
      tr.querySelector('.vf-po-variant-select')?.addEventListener('change', (e) => {
        const opt = e.target.options[e.target.selectedIndex];
        const defaultCost = opt ? opt.getAttribute('data-cost') : null;
        const costInput = tr.querySelector('.vf-po-cost');
        if (defaultCost && costInput) {
          costInput.value = defaultCost;
        }
        recalc();
      });
      tr.querySelector('.vf-po-qty')?.addEventListener('input', recalc);
      tr.querySelector('.vf-po-cost')?.addEventListener('input', recalc);
      tr.querySelector('.vf-remove-po-row')?.addEventListener('click', () => {
        if (tbody.querySelectorAll('.vf-po-row').length <= 1) {
          window.VastraFlow.toast('A purchase order requires at least one garment row.', 'warning');
          return;
        }
        tr.remove();
        recalc();
      });
    }

    tbody.querySelectorAll('.vf-po-row').forEach(bindRowEvents);
    taxInput?.addEventListener('input', recalc);
    recalc();

    document.getElementById('vfPreviewAddPoRow')?.addEventListener('click', () => {
      const tr = document.createElement('tr');
      tr.className = 'vf-po-row';
      tr.innerHTML = `
        <td>
          <select class="form-select form-select-sm vf-po-variant-select" required>
            ${buildVariantOptions(0)}
          </select>
        </td>
        <td>
          <input type="number" min="1" class="form-control form-control-sm text-end vf-mono vf-po-qty" value="10" required>
        </td>
        <td>
          <input type="number" step="0.01" min="0" class="form-control form-control-sm text-end vf-mono vf-po-cost" value="0.00" required>
        </td>
        <td class="text-end vf-mono fw-medium vf-po-line-total">₹0.00</td>
        <td class="text-end">
          <button type="button" class="btn vf-btn-danger-outline btn-sm py-1 px-2 vf-remove-po-row" aria-label="Remove row">&times;</button>
        </td>
      `;
      tbody.appendChild(tr);
      bindRowEvents(tr);
      recalc();
    });

    document.getElementById('vfPreviewPoBackBtn')?.addEventListener('click', () => {
      state.mode = 'list';
      render(container, db, onMutate);
    });

    document.getElementById('vfPreviewPoForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const supplierId = Number(document.getElementById('vfPoSupplier')?.value) || 0;
      const billRef = (document.getElementById('vfPoBillRef')?.value || '').trim();
      const purchaseDate = document.getElementById('vfPoDate')?.value || today;
      const paymentStatus = document.getElementById('vfPoPayStatus')?.value || 'Paid';
      const taxRate = Math.min(28, Math.max(0, Number(taxInput?.value) || 0));
      const notes = (document.getElementById('vfPoNotes')?.value || '').trim();

      if (supplierId <= 0) {
        window.VastraFlow.toast('Please select a supplier.', 'danger');
        return;
      }

      const lines = [];
      let subtotal = 0;
      let hasError = false;

      tbody.querySelectorAll('.vf-po-row').forEach((tr) => {
        const vid = Number(tr.querySelector('.vf-po-variant-select')?.value) || 0;
        const qty = parseInt(tr.querySelector('.vf-po-qty')?.value, 10) || 0;
        const costRaw = String(tr.querySelector('.vf-po-cost')?.value ?? '').trim();
        const cost = Number(costRaw);

        if (vid <= 0) return;
        if (qty <= 0 || costRaw === '' || Number.isNaN(cost) || cost < 0) {
          hasError = true;
          return;
        }
        const lineTotal = Math.round(qty * cost * 100) / 100;
        subtotal = Math.round((subtotal + lineTotal) * 100) / 100;
        lines.push({
          variant_id: vid,
          quantity: qty,
          unit_cost: Math.round(cost * 100) / 100,
          line_total: lineTotal,
        });
      });

      if (hasError || lines.length === 0) {
        window.VastraFlow.toast('Select at least one valid garment variant with quantity >= 1.', 'danger');
        return;
      }

      const taxAmount = Math.round(subtotal * (taxRate / 100) * 100) / 100;
      const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100;

      const nextPoId = db.purchases.reduce((m, p) => Math.max(m, Number(p.id)), 0) + 1;
      const datePart = purchaseDate.replace(/-/g, '');
      const poNumber = `PO-${datePart}-${String(nextPoId).padStart(3, '0')}`;

      // 1. Insert purchase header
      db.purchases.push({
        id: nextPoId,
        purchase_no: poNumber,
        supplier_id: supplierId,
        supplier_invoice_no: billRef || null,
        purchase_date: purchaseDate,
        subtotal,
        tax_amount: taxAmount,
        total_amount: totalAmount,
        payment_status: paymentStatus,
        notes: notes || null,
      });

      // 2. Insert purchase_items & 3. Atomically increment product_variants.stock_quantity
      let nextItemId = db.purchase_items.reduce((m, pi) => Math.max(m, Number(pi.id)), 0) + 1;
      let totalPiecesAdded = 0;

      lines.forEach((line) => {
        db.purchase_items.push({
          id: nextItemId++,
          purchase_id: nextPoId,
          variant_id: line.variant_id,
          quantity: line.quantity,
          unit_cost: line.unit_cost,
          line_total: line.line_total,
        });
        const variant = db.product_variants.find((v) => v.id === line.variant_id);
        if (variant) {
          variant.stock_quantity = Number(variant.stock_quantity || 0) + line.quantity;
        }
        totalPiecesAdded += line.quantity;
      });

      onMutate();
      window.VastraFlow.toast(
        `${poNumber} saved — +${totalPiecesAdded} garment unit(s) added to variant inventory.`
      );
      state.viewingPurchaseId = nextPoId;
      state.mode = 'view';
      render(container, db, onMutate);
    });
  }

  function renderView(container, db, onMutate) {
    const esc = window.VastraFlow.escapeHTML;
    const fmt = window.VastraFlow.formatINR;

    const po = db.purchases.find((p) => p.id === state.viewingPurchaseId);
    if (!po) {
      state.mode = 'list';
      render(container, db, onMutate);
      return;
    }

    const supplier = db.suppliers.find((s) => s.id === po.supplier_id) || {};
    const admin = db.admins[0] || { full_name: 'Aarav Kulkarni' };
    const items = db.purchase_items
      .filter((pi) => pi.purchase_id === po.id)
      .map((pi) => {
        const v = db.product_variants.find((vr) => vr.id === pi.variant_id) || {};
        const p = db.products.find((pr) => pr.id === v.product_id) || {};
        return {
          ...pi,
          product_name: p.name || 'Garment',
          sku_variant: v.sku_variant || '—',
          size: v.size || '—',
          colour: v.colour || '—',
          current_stock: v.stock_quantity ?? 0,
        };
      });

    const stCls =
      po.payment_status === 'Paid'
        ? 'vf-status-ok'
        : po.payment_status === 'Pending'
          ? 'vf-status-danger'
          : 'vf-status-warn';

    container.innerHTML = `
      <div class="vf-page-header vf-no-print">
        <div>
          <h2 class="vf-page-title">Purchase Order <span class="vf-mono">${esc(po.purchase_no)}</span></h2>
          <p class="vf-page-subtitle">Recorded by ${esc(admin.full_name)} on ${esc(formatDate(po.purchase_date))}</p>
        </div>
        <div class="d-flex gap-2">
          <button type="button" class="btn vf-btn-secondary btn-sm" id="vfPreviewPoListBack">All Purchases</button>
          ${
            po.payment_status !== 'Paid'
              ? '<button type="button" class="btn vf-btn-secondary btn-sm" id="vfPreviewMarkPoPaid">Mark as Paid</button>'
              : ''
          }
          <button type="button" class="btn vf-btn-primary btn-sm" id="vfPreviewPrintPo">Print PO</button>
        </div>
      </div>

      <section class="vf-card vf-invoice-sheet">
        <div class="vf-card-body p-4">
          <div class="row pb-4 mb-4 border-bottom">
            <div class="col-md-7">
              <div class="small text-muted fw-semibold mb-1">Supplier</div>
              <h3 class="h5 fw-bold mb-1">${esc(supplier.company_name || 'Unknown Supplier')}</h3>
              <div class="small text-secondary">${esc(supplier.contact_person || '—')} &middot; <span class="vf-mono">${esc(supplier.phone || '—')}</span></div>
              <div class="small text-secondary">${esc(supplier.address || supplier.city || '—')}</div>
              ${
                supplier.gstin
                  ? `<div class="small fw-medium mt-1">GSTIN: <span class="vf-mono">${esc(supplier.gstin)}</span></div>`
                  : ''
              }
            </div>
            <div class="col-md-5 text-md-end mt-3 mt-md-0">
              <div class="small text-muted fw-semibold">PURCHASE RECEIPT</div>
              <div class="h5 vf-mono fw-bold mt-1 mb-2">${esc(po.purchase_no)}</div>
              <div class="small text-secondary">Supplier Bill Ref: <span class="vf-mono">${esc(po.supplier_invoice_no || '—')}</span></div>
              <div class="small text-secondary">Payment Status: <strong class="${stCls}">${esc(po.payment_status)}</strong></div>
            </div>
          </div>

          <div class="vf-table-wrap border rounded mb-4">
            <table class="vf-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Garment &amp; Variant</th>
                  <th>Size / Colour</th>
                  <th class="text-end">Qty Added</th>
                  <th class="text-end">Unit Cost</th>
                  <th class="text-end">Line Total</th>
                </tr>
              </thead>
              <tbody>
                ${items
                  .map(
                    (it, idx) => `
                    <tr>
                      <td class="vf-mono text-muted">${idx + 1}</td>
                      <td>
                        <div class="fw-medium">${esc(it.product_name)}</div>
                        <div class="small text-muted vf-mono">${esc(it.sku_variant)} &middot; Now in stock: ${it.current_stock}</div>
                      </td>
                      <td><span class="vf-mono fw-medium">${esc(it.size)}</span> &middot; ${esc(it.colour)}</td>
                      <td class="text-end vf-mono vf-status-ok">+${it.quantity}</td>
                      <td class="text-end vf-mono">${esc(fmt(it.unit_cost))}</td>
                      <td class="text-end vf-mono fw-medium">${esc(fmt(it.line_total))}</td>
                    </tr>
                  `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>

          <div class="row justify-content-between align-items-end">
            <div class="col-md-6 small text-muted">
              ${po.notes ? `<strong>Notes:</strong> ${esc(po.notes)}` : ''}
            </div>
            <div class="col-md-5">
              <div class="vf-bill-summary">
                <div class="vf-bill-row">
                  <span class="text-muted">Subtotal</span>
                  <span class="vf-mono">${esc(fmt(po.subtotal))}</span>
                </div>
                <div class="vf-bill-row">
                  <span class="text-muted">Tax / Input GST</span>
                  <span class="vf-mono">${esc(fmt(po.tax_amount))}</span>
                </div>
                <div class="vf-bill-row vf-bill-grand">
                  <span>Total Cost (INR)</span>
                  <span class="vf-mono">${esc(fmt(po.total_amount))}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    `;

    document.getElementById('vfPreviewPoListBack')?.addEventListener('click', () => {
      state.mode = 'list';
      render(container, db, onMutate);
    });

    document.getElementById('vfPreviewMarkPoPaid')?.addEventListener('click', () => {
      po.payment_status = 'Paid';
      onMutate();
      window.VastraFlow.toast(`${po.purchase_no} marked as Paid.`);
      render(container, db, onMutate);
    });

    document.getElementById('vfPreviewPrintPo')?.addEventListener('click', () => {
      window.print();
    });
  }

  function render(container, db, onMutate) {
    if (!container) return;
    if (state.mode === 'create') {
      renderCreate(container, db, onMutate);
    } else if (state.mode === 'view') {
      renderView(container, db, onMutate);
    } else {
      renderList(container, db, onMutate);
    }
  }

  window.VastraFlowPreviewPurchases = {
    render,
    resetToList() {
      state.mode = 'list';
      state.viewingPurchaseId = null;
    },
  };
})(window);
