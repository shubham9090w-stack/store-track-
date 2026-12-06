/**
 * ============================================================================
 * VastraFlow – Interactive Preview Module 8: Returns & Exchanges
 * File: assets/js/preview-returns.js
 * Mirrors:
 *   - modules/returns/index.php
 *   - modules/returns/create.php
 *   - assets/js/returns.js
 * ============================================================================
 */

(function (window) {
  'use strict';

  const state = {
    mode: 'list', // 'list' | 'create'
    typeFilter: 'all',
    search: '',
    selectedSaleId: 0,
    returnType: 'Return',
  };

  function sizeRank(size) {
    return { S: 1, M: 2, L: 3, XL: 4, XXL: 5 }[size] || 9;
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(String(dateStr).replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function alreadyReturnedForSaleItem(db, saleItemId) {
    return db.return_items
      .filter((ri) => Number(ri.sale_item_id) === Number(saleItemId))
      .reduce((sum, ri) => sum + Number(ri.quantity || 0), 0);
  }

  function renderList(container, db, onMutate, onOpenInvoice) {
    const esc = window.VastraFlow.escapeHTML;
    const fmt = window.VastraFlow.formatINR;

    const saleMap = new Map(db.sales.map((s) => [s.id, s]));
    const custMap = new Map(db.customers.map((c) => [c.id, c]));
    const varMap = new Map(db.product_variants.map((v) => [v.id, v]));
    const prodMap = new Map(db.products.map((p) => [p.id, p]));

    const totalRecords = db.returns.length;
    const totalReturns = db.returns.filter((r) => r.return_type === 'Return').length;
    const totalExchanges = db.returns.filter((r) => r.return_type === 'Exchange').length;
    const totalRefunded = db.returns.reduce((s, r) => s + Number(r.refund_amount || 0), 0);
    const restockedUnits = db.return_items
      .filter((ri) => ri.item_condition === 'Resalable')
      .reduce((s, ri) => s + Number(ri.quantity || 0), 0);
    const damagedUnits = db.return_items
      .filter((ri) => ri.item_condition === 'Damaged')
      .reduce((s, ri) => s + Number(ri.quantity || 0), 0);

    const q = state.search.trim().toLowerCase();
    const filtered = db.returns
      .map((r) => {
        const sale = saleMap.get(r.sale_id) || {};
        const cust = sale.customer_id ? custMap.get(sale.customer_id) : null;
        return {
          ...r,
          invoice_no: sale.invoice_no || '—',
          customer_name: cust ? cust.full_name : 'Walk-in Customer',
        };
      })
      .filter((r) => {
        if (state.typeFilter !== 'all' && r.return_type !== state.typeFilter) return false;
        if (q) {
          const hay = `${r.return_no} ${r.invoice_no} ${r.customer_name} ${r.reason}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          String(b.return_date || '').localeCompare(String(a.return_date || '')) ||
          Number(b.id) - Number(a.id)
      );

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">Returns &amp; Exchanges</h2>
          <p class="vf-page-subtitle">
            Process garment returns, size/colour exchanges, customer refunds, and condition-aware inventory updates.
          </p>
        </div>
        <button type="button" class="btn vf-btn-primary btn-sm" id="vfPreviewNewReturnBtn">
          Process Return / Exchange
        </button>
      </div>

      <section class="vf-kpi-grid mb-4" aria-label="Returns summary">
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Total Processed</div>
          <div class="vf-kpi-value">${totalRecords}</div>
          <div class="vf-kpi-meta">${totalReturns} returns &middot; ${totalExchanges} exchanges</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Total Refunded</div>
          <div class="vf-kpi-value">${esc(fmt(totalRefunded))}</div>
          <div class="vf-kpi-meta">Issued against customer invoices</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Restocked (Resalable)</div>
          <div class="vf-kpi-value vf-status-ok">${restockedUnits}</div>
          <div class="vf-kpi-meta">Units returned to sellable stock</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Damaged Write-Offs</div>
          <div class="vf-kpi-value ${damagedUnits > 0 ? 'vf-status-warn' : ''}">${damagedUnits}</div>
          <div class="vf-kpi-meta">Excluded from sellable stock</div>
        </div>
      </section>

      <section class="vf-card mb-4">
        <div class="vf-card-body py-3">
          <div class="row g-2 align-items-end">
            <div class="col-md-5">
              <label for="vfPreviewRetSearch" class="form-label">Search Return / Invoice / Customer</label>
              <input type="search" class="form-control" id="vfPreviewRetSearch" value="${esc(state.search)}" placeholder="e.g., RET-2026, ST-2026, customer name...">
            </div>
            <div class="col-md-3">
              <label for="vfPreviewRetType" class="form-label">Transaction Type</label>
              <select class="form-select" id="vfPreviewRetType">
                <option value="all" ${state.typeFilter === 'all' ? 'selected' : ''}>All Types</option>
                <option value="Return" ${state.typeFilter === 'Return' ? 'selected' : ''}>Return (Refund)</option>
                <option value="Exchange" ${state.typeFilter === 'Exchange' ? 'selected' : ''}>Size / Colour Exchange</option>
              </select>
            </div>
            <div class="col-md-4 d-flex gap-2">
              <button type="button" class="btn vf-btn-secondary flex-grow-1" id="vfPreviewRetReset">Reset Filters</button>
            </div>
          </div>
        </div>
      </section>

      <section class="vf-card">
        <div class="vf-card-header">
          <h3 class="vf-card-title">Return &amp; Exchange Ledger</h3>
          <span class="small text-muted vf-mono">${filtered.length} record(s)</span>
        </div>
        <div class="vf-table-wrap">
          <table class="vf-table">
            <thead>
              <tr>
                <th>Return No</th>
                <th>Invoice &amp; Customer</th>
                <th>Type</th>
                <th>Garment Movement &amp; Condition</th>
                <th>Reason</th>
                <th class="text-end">Refund / Diff</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length === 0
                  ? '<tr><td colspan="7" class="vf-empty-state">No returns or exchanges match the current filter.</td></tr>'
                  : filtered
                      .map((ret) => {
                        const isExchange = ret.return_type === 'Exchange';
                        const lines = db.return_items.filter((ri) => ri.return_id === ret.id);
                        const linesHtml = lines
                          .map((ln) => {
                            const ov = varMap.get(ln.original_variant_id) || {};
                            const op = prodMap.get(ov.product_id) || {};
                            const ev = ln.exchange_variant_id ? varMap.get(ln.exchange_variant_id) : null;
                            const ep = ev ? prodMap.get(ev.product_id) : null;
                            return `
                              <div class="small mb-1">
                                <span class="fw-medium">${esc(op.name || 'Garment')}</span>
                                <span class="vf-mono text-muted">(${esc(ov.size || '—')} / ${esc(ov.colour || '—')} &times; ${ln.quantity})</span>
                                ${
                                  ev
                                    ? `<span class="text-muted">&rarr;</span>
                                       <span class="fw-medium">${esc(ep ? ep.name : 'Garment')}</span>
                                       <span class="vf-mono vf-status-ok">(${esc(ev.size)} / ${esc(ev.colour)})</span>`
                                    : ''
                                }
                                <span class="text-muted">&middot;</span>
                                <span class="${ln.item_condition === 'Resalable' ? 'vf-status-ok' : 'vf-status-danger'}">
                                  ${esc(ln.item_condition)}
                                </span>
                              </div>
                            `;
                          })
                          .join('');

                        const diff = Number(ret.exchange_difference || 0);
                        const amountHtml = isExchange
                          ? diff === 0
                            ? 'Even Swap'
                            : `${diff > 0 ? '+' : ''}${esc(fmt(diff))}`
                          : `<span class="vf-status-danger">-${esc(fmt(ret.refund_amount))}</span>`;

                        return `
                          <tr>
                            <td class="vf-mono fw-medium">${esc(ret.return_no)}</td>
                            <td>
                              <button type="button" class="vf-text-action vf-mono p-0" data-open-sale-inv="${ret.sale_id}">
                                ${esc(ret.invoice_no)}
                              </button>
                              <div class="small text-muted">${esc(ret.customer_name)}</div>
                            </td>
                            <td class="${isExchange ? 'vf-status-ok' : 'vf-status-warn'}">${esc(ret.return_type)}</td>
                            <td>${linesHtml || '<span class="text-muted">—</span>'}</td>
                            <td class="small text-muted">${esc(ret.reason)}</td>
                            <td class="text-end vf-mono fw-medium">${amountHtml}</td>
                            <td class="vf-mono small text-muted">${esc(formatDate(ret.return_date))}</td>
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

    document.getElementById('vfPreviewNewReturnBtn')?.addEventListener('click', () => {
      const sortedSales = [...db.sales].sort((a, b) => Number(b.id) - Number(a.id));
      state.selectedSaleId = sortedSales.length > 0 ? sortedSales[0].id : 0;
      state.returnType = 'Return';
      state.mode = 'create';
      render(container, db, onMutate, onOpenInvoice);
    });

    const searchInput = document.getElementById('vfPreviewRetSearch');
    searchInput?.addEventListener('input', (e) => {
      state.search = e.target.value;
      render(container, db, onMutate, onOpenInvoice);
      const restored = document.getElementById('vfPreviewRetSearch');
      if (restored) {
        restored.focus();
        restored.setSelectionRange(state.search.length, state.search.length);
      }
    });

    document.getElementById('vfPreviewRetType')?.addEventListener('change', (e) => {
      state.typeFilter = e.target.value;
      render(container, db, onMutate, onOpenInvoice);
    });

    document.getElementById('vfPreviewRetReset')?.addEventListener('click', () => {
      state.search = '';
      state.typeFilter = 'all';
      render(container, db, onMutate, onOpenInvoice);
    });

    container.querySelectorAll('[data-open-sale-inv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = Number(btn.getAttribute('data-open-sale-inv'));
        if (onOpenInvoice && sid > 0) onOpenInvoice(sid);
      });
    });
  }

  function renderCreate(container, db, onMutate, onOpenInvoice) {
    const esc = window.VastraFlow.escapeHTML;
    const fmt = window.VastraFlow.formatINR;

    const custMap = new Map(db.customers.map((c) => [c.id, c]));
    const prodMap = new Map(db.products.map((p) => [p.id, p]));
    const varMap = new Map(db.product_variants.map((v) => [v.id, v]));

    const sortedSales = [...db.sales].sort(
      (a, b) => String(b.sale_date || '').localeCompare(String(a.sale_date || '')) || Number(b.id) - Number(a.id)
    );
    const sale = sortedSales.find((s) => s.id === state.selectedSaleId) || null;

    const activeInStockVariants = db.product_variants
      .filter((v) => {
        const p = prodMap.get(v.product_id);
        return p && p.status === 'active' && Number(v.stock_quantity) > 0;
      })
      .map((v) => {
        const p = prodMap.get(v.product_id);
        return { ...v, product_name: p.name, selling_price: Number(p.selling_price || 0) };
      })
      .sort(
        (a, b) =>
          a.product_name.localeCompare(b.product_name) ||
          sizeRank(a.size) - sizeRank(b.size) ||
          a.colour.localeCompare(b.colour)
      );

    let saleSectionHtml = '';
    if (sale) {
      const cust = sale.customer_id ? custMap.get(sale.customer_id) : null;
      const subtotal = Number(sale.subtotal || 0);
      const discAmt = Number(sale.discount_amount || 0);
      const gstRate = Number(sale.gst_rate || 12);
      const discFactor = subtotal > 0 ? Math.max(0, (subtotal - discAmt) / subtotal) : 1;

      const items = db.sale_items
        .filter((si) => si.sale_id === sale.id)
        .map((si) => {
          const v = varMap.get(si.variant_id) || {};
          const p = prodMap.get(v.product_id) || {};
          const returned = alreadyReturnedForSaleItem(db, si.id);
          const remaining = Math.max(0, Number(si.quantity) - returned);
          const netUnit = Math.round(Number(si.unit_price) * discFactor * (1 + gstRate / 100) * 100) / 100;
          return {
            ...si,
            product_id: v.product_id,
            product_name: p.name || 'Garment',
            size: v.size || '—',
            colour: v.colour || '—',
            remaining,
            netUnit,
          };
        });

      const isExch = state.returnType === 'Exchange';

      saleSectionHtml = `
        <form id="vfPreviewReturnForm">
          <section class="vf-card">
            <div class="vf-card-header flex-wrap">
              <div>
                <h3 class="vf-card-title">Step 2: Configure Return / Size Exchange</h3>
                <div class="small text-muted">
                  Invoice <span class="vf-mono fw-medium">${esc(sale.invoice_no)}</span> &middot;
                  Customer: <strong>${esc(cust ? cust.full_name : 'Walk-in Customer')}</strong> &middot;
                  GST ${gstRate.toFixed(2)}%
                </div>
              </div>
              <div class="vf-segmented" role="group" aria-label="Return type">
                <button type="button" class="vf-segmented-btn ${!isExch ? 'is-active' : ''}" data-set-ret-type="Return">Return (Refund)</button>
                <button type="button" class="vf-segmented-btn ${isExch ? 'is-active' : ''}" data-set-ret-type="Exchange">Size / Colour Exchange</button>
              </div>
            </div>

            <div class="vf-table-wrap">
              <table class="vf-table">
                <thead>
                  <tr>
                    <th>Original Garment Variant</th>
                    <th class="text-end">Billed</th>
                    <th class="text-end">Returnable</th>
                    <th style="width: 105px;" class="text-end">Qty</th>
                    <th style="width: 165px;">Condition</th>
                    <th class="${isExch ? '' : 'd-none'}">Replacement Variant (Exchange)</th>
                  </tr>
                </thead>
                <tbody>
                  ${items
                    .map((it) => {
                      const replOptions = activeInStockVariants
                        .slice()
                        .sort((a, b) => (a.product_id === it.product_id ? -1 : 1) - (b.product_id === it.product_id ? -1 : 1))
                        .map((ev) => {
                          const same = ev.product_id === it.product_id;
                          const replNet = Math.round(ev.selling_price * (1 + gstRate / 100) * 100) / 100;
                          return `<option value="${ev.id}" data-repl-net="${replNet.toFixed(2)}">${
                            same ? '[Same Garment] ' : ''
                          }${esc(ev.product_name)} — ${esc(ev.size)} / ${esc(ev.colour)} (Stock: ${ev.stock_quantity})</option>`;
                        })
                        .join('');

                      return `
                        <tr class="vf-prev-ret-row" data-si-id="${it.id}" data-orig-vid="${it.variant_id}" data-net-unit="${it.netUnit.toFixed(2)}" data-remaining="${it.remaining}">
                          <td>
                            <div class="fw-medium">${esc(it.product_name)}</div>
                            <div class="small text-muted vf-mono">${esc(it.size)} / ${esc(it.colour)} &middot; Net ${esc(fmt(it.netUnit))}/unit</div>
                          </td>
                          <td class="text-end vf-mono">${it.quantity}</td>
                          <td class="text-end vf-mono ${it.remaining > 0 ? 'vf-status-ok' : 'text-muted'}">${it.remaining}</td>
                          <td>
                            <input type="number" min="0" max="${it.remaining}" class="form-control form-control-sm text-end vf-mono vf-prev-ret-qty" value="0" ${it.remaining === 0 ? 'disabled' : ''}>
                          </td>
                          <td>
                            <select class="form-select form-select-sm vf-prev-ret-cond" ${it.remaining === 0 ? 'disabled' : ''}>
                              <option value="Resalable">Resalable (+Stock)</option>
                              <option value="Damaged">Damaged (No Restock)</option>
                            </select>
                          </td>
                          <td class="${isExch ? '' : 'd-none'}">
                            <select class="form-select form-select-sm vf-prev-ret-exch" ${it.remaining === 0 ? 'disabled' : ''}>
                              <option value="">Select Replacement Size / Colour...</option>
                              ${replOptions}
                            </select>
                          </td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>

            <div class="vf-card-body border-top" style="background: var(--vf-surface-subtle);">
              <div class="row g-3 align-items-end">
                <div class="col-md-7">
                  <label for="vfPreviewRetReason" class="form-label">Return / Exchange Reason *</label>
                  <input type="text" class="form-control" id="vfPreviewRetReason" placeholder="e.g., Size exchange from M to L for better shoulder fit" required>
                </div>
                <div class="col-md-5">
                  <div class="vf-bill-summary border-0 pt-0 mb-2">
                    <div class="vf-bill-row vf-bill-grand">
                      <span>${isExch ? 'Net Exchange Difference' : 'Estimated Refund (INR)'}</span>
                      <span class="vf-mono" id="vfPreviewRetTotal">₹0.00</span>
                    </div>
                  </div>
                  <button type="submit" class="btn vf-btn-primary w-100 py-2">
                    Confirm &amp; Update Inventory
                  </button>
                </div>
              </div>
            </div>
          </section>
        </form>
      `;
    }

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">Process Return or Size Exchange</h2>
          <p class="vf-page-subtitle">
            Resalable returns restock inventory automatically; damaged items are logged without restocking; exchanges deduct replacement variant stock.
          </p>
        </div>
        <button type="button" class="btn vf-btn-secondary btn-sm" id="vfPreviewRetBackBtn">Back to Returns</button>
      </div>

      <section class="vf-card mb-4">
        <div class="vf-card-header"><h3 class="vf-card-title">Step 1: Select Original Sales Invoice</h3></div>
        <div class="vf-card-body">
          <label for="vfPreviewRetSaleSel" class="form-label">Sales Invoice</label>
          <select class="form-select" id="vfPreviewRetSaleSel">
            <option value="0">Choose an invoice...</option>
            ${sortedSales
              .map((s) => {
                const c = s.customer_id ? custMap.get(s.customer_id) : null;
                return `<option value="${s.id}" ${s.id === state.selectedSaleId ? 'selected' : ''}>${esc(s.invoice_no)} — ${esc(
                  c ? c.full_name : 'Walk-in Customer'
                )} (${esc(formatDate(s.sale_date))} &middot; ${esc(fmt(s.grand_total))} &middot; ${esc(s.payment_status)})</option>`;
              })
              .join('')}
          </select>
        </div>
      </section>

      ${saleSectionHtml}
    `;

    document.getElementById('vfPreviewRetBackBtn')?.addEventListener('click', () => {
      state.mode = 'list';
      render(container, db, onMutate, onOpenInvoice);
    });

    document.getElementById('vfPreviewRetSaleSel')?.addEventListener('change', (e) => {
      state.selectedSaleId = Number(e.target.value) || 0;
      render(container, db, onMutate, onOpenInvoice);
    });

    container.querySelectorAll('[data-set-ret-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.returnType = btn.getAttribute('data-set-ret-type');
        render(container, db, onMutate, onOpenInvoice);
      });
    });

    function recalcPreviewTotal() {
      const totalEl = document.getElementById('vfPreviewRetTotal');
      if (!totalEl) return;
      let total = 0;
      container.querySelectorAll('.vf-prev-ret-row').forEach((tr) => {
        const qty = Math.max(0, parseInt(tr.querySelector('.vf-prev-ret-qty')?.value, 10) || 0);
        if (qty <= 0) return;
        const origNet = Number(tr.getAttribute('data-net-unit')) || 0;
        if (state.returnType === 'Return') {
          total = Math.round((total + origNet * qty) * 100) / 100;
        } else {
          const sel = tr.querySelector('.vf-prev-ret-exch');
          const opt = sel ? sel.options[sel.selectedIndex] : null;
          const replNet = opt ? Number(opt.getAttribute('data-repl-net')) || 0 : 0;
          if (replNet > 0) {
            total = Math.round((total + (replNet - origNet) * qty) * 100) / 100;
          }
        }
      });
      if (state.returnType === 'Exchange' && total === 0) {
        totalEl.textContent = '₹0.00 (Even Swap)';
      } else {
        totalEl.textContent = (state.returnType === 'Exchange' && total > 0 ? '+' : '') + fmt(total);
      }
    }

    container.querySelectorAll('.vf-prev-ret-qty, .vf-prev-ret-exch').forEach((el) => {
      el.addEventListener('input', recalcPreviewTotal);
      el.addEventListener('change', recalcPreviewTotal);
    });

    document.getElementById('vfPreviewReturnForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!sale) return;

      const reason = (document.getElementById('vfPreviewRetReason')?.value || '').trim();
      if (reason.length < 4) {
        window.VastraFlow.toast('Please enter a brief return or exchange reason.', 'danger');
        return;
      }

      const lines = [];
      let totalRefund = 0;
      let exchangeDiff = 0;
      const requestedExchangeByVar = new Map();

      for (const tr of container.querySelectorAll('.vf-prev-ret-row')) {
        const siId = Number(tr.getAttribute('data-si-id'));
        const origVid = Number(tr.getAttribute('data-orig-vid'));
        const origNet = Number(tr.getAttribute('data-net-unit')) || 0;
        const remaining = Number(tr.getAttribute('data-remaining')) || 0;
        const qty = parseInt(tr.querySelector('.vf-prev-ret-qty')?.value, 10) || 0;
        if (qty <= 0) continue;

        if (qty > remaining) {
          window.VastraFlow.toast(`Return quantity cannot exceed remaining returnable units (${remaining}).`, 'danger');
          return;
        }

        const condition = tr.querySelector('.vf-prev-ret-cond')?.value || 'Resalable';
        let exchVid = null;
        let lineRefund = 0;

        if (state.returnType === 'Exchange') {
          const exchSel = tr.querySelector('.vf-prev-ret-exch');
          exchVid = Number(exchSel?.value) || 0;
          if (exchVid <= 0) {
            window.VastraFlow.toast('Select a replacement variant for every exchanged garment.', 'danger');
            return;
          }
          const replVar = db.product_variants.find((v) => v.id === exchVid);
          const cumulativeNeed = (requestedExchangeByVar.get(exchVid) || 0) + qty;
          if (!replVar || Number(replVar.stock_quantity) < cumulativeNeed) {
            window.VastraFlow.toast('Insufficient stock in the chosen replacement size/colour.', 'danger');
            return;
          }
          requestedExchangeByVar.set(exchVid, cumulativeNeed);
          const opt = exchSel.options[exchSel.selectedIndex];
          const replNet = Number(opt?.getAttribute('data-repl-net')) || origNet;
          exchangeDiff = Math.round((exchangeDiff + (replNet - origNet) * qty) * 100) / 100;
        } else {
          lineRefund = Math.round(origNet * qty * 100) / 100;
          totalRefund = Math.round((totalRefund + lineRefund) * 100) / 100;
        }

        lines.push({
          sale_item_id: siId,
          original_variant_id: origVid,
          exchange_variant_id: exchVid,
          quantity: qty,
          item_condition: condition,
          refund_line_amount: lineRefund,
        });
      }

      if (lines.length === 0) {
        window.VastraFlow.toast('Set Qty >= 1 on at least one garment row.', 'danger');
        return;
      }

      // Atomic preview state update
      const nextRetId = db.returns.reduce((m, r) => Math.max(m, Number(r.id)), 0) + 1;
      const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ');
      const returnNo = `RET-${nowIso.slice(0, 10).replace(/-/g, '')}-${String(nextRetId).padStart(3, '0')}`;

      db.returns.push({
        id: nextRetId,
        return_no: returnNo,
        sale_id: sale.id,
        return_type: state.returnType,
        refund_amount: totalRefund,
        exchange_difference: exchangeDiff,
        reason,
        return_date: nowIso,
      });

      let nextRiId = db.return_items.reduce((m, ri) => Math.max(m, Number(ri.id)), 0) + 1;
      let restockedCount = 0;
      let exchangedOut = 0;

      lines.forEach((ln) => {
        db.return_items.push({
          id: nextRiId++,
          return_id: nextRetId,
          ...ln,
        });
        if (ln.item_condition === 'Resalable') {
          const origV = db.product_variants.find((v) => v.id === ln.original_variant_id);
          if (origV) {
            origV.stock_quantity = Number(origV.stock_quantity || 0) + ln.quantity;
            restockedCount += ln.quantity;
          }
        }
        if (state.returnType === 'Exchange' && ln.exchange_variant_id) {
          const replV = db.product_variants.find((v) => v.id === ln.exchange_variant_id);
          if (replV) {
            replV.stock_quantity = Math.max(0, Number(replV.stock_quantity || 0) - ln.quantity);
            exchangedOut += ln.quantity;
          }
        }
      });

      if (state.returnType === 'Return' && totalRefund > 0) {
        const totalSold = db.sale_items
          .filter((si) => si.sale_id === sale.id)
          .reduce((s, si) => s + Number(si.quantity), 0);
        const returnIdsForSale = new Set(
          db.returns.filter((r) => r.sale_id === sale.id && r.return_type === 'Return').map((r) => r.id)
        );
        const totalReturned = db.return_items
          .filter((ri) => returnIdsForSale.has(ri.return_id))
          .reduce((s, ri) => s + Number(ri.quantity), 0);
        sale.payment_status = totalReturned >= totalSold ? 'Refunded' : 'Partially Refunded';
      }

      onMutate();
      const stockSummary =
        state.returnType === 'Exchange'
          ? `+${restockedCount} restocked, -${exchangedOut} issued`
          : restockedCount > 0
            ? `+${restockedCount} resalable unit(s) restocked`
            : 'logged as Damaged (not restocked)';
      window.VastraFlow.toast(`${returnNo} saved (${stockSummary}).`);
      state.mode = 'list';
      render(container, db, onMutate, onOpenInvoice);
    });
  }

  function render(container, db, onMutate, onOpenInvoice) {
    if (!container) return;
    if (state.mode === 'create') {
      renderCreate(container, db, onMutate, onOpenInvoice);
    } else {
      renderList(container, db, onMutate, onOpenInvoice);
    }
  }

  window.VastraFlowPreviewReturns = {
    render,
    resetToList() {
      state.mode = 'list';
    },
  };
})(window);
