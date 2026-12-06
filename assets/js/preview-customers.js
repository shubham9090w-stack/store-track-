/**
 * ============================================================================
 * VastraFlow – Interactive HTML Preview: Module 5 (Customer Management)
 * File: assets/js/preview-customers.js
 * Purpose: Complete customer directory, live search, add/edit profile forms,
 *          lifetime spending calculations, and itemized purchase history view.
 * ============================================================================
 */

(function (window, document) {
  'use strict';

  const state = {
    mode: 'list', // 'list' | 'form' | 'view'
    selectedId: null,
    search: '',
    formError: '',
    draft: null,
  };

  function nextId(rows) {
    return rows.reduce((max, r) => Math.max(max, Number(r.id) || 0), 0) + 1;
  }

  function formatDate(iso, withTime = false) {
    if (!iso) return '—';
    const dt = new Date(String(iso).replace(' ', 'T'));
    if (Number.isNaN(dt.getTime())) return String(iso);
    return dt.toLocaleString(
      'en-IN',
      withTime
        ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
        : { day: '2-digit', month: 'short', year: 'numeric' }
    );
  }

  function openForm(db, customerId, rerender) {
    state.mode = 'form';
    state.selectedId = customerId || null;
    state.formError = '';
    if (customerId) {
      const existing = db.customers.find((c) => c.id === customerId);
      state.draft = existing ? { ...existing } : null;
    } else {
      state.draft = { id: 0, full_name: '', mobile: '', email: '', address: '', city: 'Pune', notes: '' };
    }
    rerender();
  }

  function renderForm(container, db, saveDb, rerender) {
    const esc = window.VastraFlow.escapeHTML;
    const isEdit = Boolean(state.selectedId);
    const c = state.draft;
    if (!c) {
      state.mode = 'list';
      rerender();
      return;
    }

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">${isEdit ? 'Edit Customer Profile' : 'Add New Customer'}</h2>
          <p class="vf-page-subtitle">Store customer contact details and sizing notes for fast counter billing.</p>
        </div>
        <button type="button" class="btn vf-btn-secondary btn-sm" id="vfCustBackBtn">Back to Customers</button>
      </div>

      ${state.formError ? `<div class="alert vf-alert vf-alert-danger mb-4">${esc(state.formError)}</div>` : ''}

      <section class="vf-card" style="max-width: 720px;">
        <div class="vf-card-header"><h3 class="vf-card-title">Customer Information</h3></div>
        <div class="vf-card-body">
          <form id="vfCustForm" novalidate>
            <div class="row g-3">
              <div class="col-md-6">
                <label for="vfCustName" class="form-label">Full Name *</label>
                <input type="text" class="form-control" id="vfCustName" value="${esc(c.full_name)}" required>
              </div>
              <div class="col-md-6">
                <label for="vfCustMobile" class="form-label">Mobile Number *</label>
                <input type="tel" class="form-control vf-mono" id="vfCustMobile" value="${esc(c.mobile)}" placeholder="9823011420" required>
              </div>
              <div class="col-md-6">
                <label for="vfCustEmail" class="form-label">Email Address</label>
                <input type="email" class="form-control" id="vfCustEmail" value="${esc(c.email || '')}" placeholder="customer@example.com">
              </div>
              <div class="col-md-6">
                <label for="vfCustCity" class="form-label">City</label>
                <input type="text" class="form-control" id="vfCustCity" value="${esc(c.city || '')}" placeholder="Pune">
              </div>
              <div class="col-12">
                <label for="vfCustAddress" class="form-label">Address</label>
                <input type="text" class="form-control" id="vfCustAddress" value="${esc(c.address || '')}" placeholder="Street address or locality">
              </div>
              <div class="col-12">
                <label for="vfCustNotes" class="form-label">Sizing / Style Notes</label>
                <input type="text" class="form-control" id="vfCustNotes" value="${esc(c.notes || '')}" placeholder="e.g., Prefers L size slim-fit shirts">
              </div>
            </div>
            <div class="d-flex justify-content-end gap-2 mt-4 pt-3 border-top">
              <button type="button" class="btn vf-btn-secondary" id="vfCustCancelBtn">Cancel</button>
              <button type="submit" class="btn vf-btn-primary">${isEdit ? 'Save Changes' : 'Add Customer'}</button>
            </div>
          </form>
        </div>
      </section>
    `;

    const goBack = () => {
      state.mode = isEdit ? 'view' : 'list';
      rerender();
    };
    document.getElementById('vfCustBackBtn')?.addEventListener('click', goBack);
    document.getElementById('vfCustCancelBtn')?.addEventListener('click', goBack);

    document.getElementById('vfCustForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fullName = (document.getElementById('vfCustName')?.value || '').trim();
      const mobile = (document.getElementById('vfCustMobile')?.value || '').replace(/\s+/g, '').trim();
      const email = (document.getElementById('vfCustEmail')?.value || '').trim();
      const city = (document.getElementById('vfCustCity')?.value || '').trim();
      const address = (document.getElementById('vfCustAddress')?.value || '').trim();
      const notes = (document.getElementById('vfCustNotes')?.value || '').trim();

      state.draft = { ...c, full_name: fullName, mobile, email, city, address, notes };

      if (!fullName) {
        state.formError = 'Customer full name is required.';
        rerender();
        return;
      }
      if (!/^[0-9+\-]{10,15}$/.test(mobile)) {
        state.formError = 'Enter a valid mobile number (10–15 digits).';
        rerender();
        return;
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        state.formError = 'Enter a valid email address or leave it blank.';
        rerender();
        return;
      }

      const duplicate = db.customers.find((row) => row.mobile === mobile && row.id !== state.selectedId);
      if (duplicate) {
        state.formError = 'A customer with this mobile number already exists.';
        rerender();
        return;
      }

      if (isEdit) {
        const idx = db.customers.findIndex((row) => row.id === state.selectedId);
        if (idx !== -1) {
          db.customers[idx] = { ...db.customers[idx], full_name: fullName, mobile, email, city, address, notes };
        }
        saveDb();
        window.VastraFlow.toast('Customer information updated.');
        state.mode = 'view';
        rerender();
      } else {
        const id = nextId(db.customers);
        db.customers.push({ id, full_name: fullName, mobile, email, city, address, notes });
        saveDb();
        window.VastraFlow.toast('New customer added to directory.');
        state.selectedId = id;
        state.mode = 'view';
        rerender();
      }
    });
  }

  function renderProfileView(container, db, saveDb, rerender, openInvoiceCb) {
    const esc = window.VastraFlow.escapeHTML;
    const fmt = window.VastraFlow.formatINR;
    const customer = db.customers.find((c) => c.id === state.selectedId);

    if (!customer) {
      state.mode = 'list';
      rerender();
      return;
    }

    const sales = db.sales
      .filter((s) => s.customer_id === customer.id)
      .sort((a, b) => String(b.sale_date).localeCompare(String(a.sale_date)) || b.id - a.id);

    const totalSpent = sales.reduce((sum, s) => sum + Number(s.grand_total), 0);
    const totalPieces = sales.reduce((sum, s) => {
      const pcs = db.sale_items.filter((si) => si.sale_id === s.id).reduce((p, si) => p + Number(si.quantity), 0);
      return sum + pcs;
    }, 0);
    const avgOrder = sales.length > 0 ? totalSpent / sales.length : 0;

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">${esc(customer.full_name)}</h2>
          <p class="vf-page-subtitle">
            <span class="vf-mono">${esc(customer.mobile)}</span>
            ${customer.email ? `&middot; ${esc(customer.email)}` : ''}
            ${customer.city ? `&middot; ${esc(customer.city)}` : ''}
          </p>
        </div>
        <div class="d-flex gap-2">
          <button type="button" class="btn vf-btn-secondary btn-sm" id="vfCustAllBtn">All Customers</button>
          <button type="button" class="btn vf-btn-primary btn-sm" id="vfCustEditProfileBtn">Edit Profile</button>
        </div>
      </div>

      <section class="vf-kpi-grid mb-4">
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Total Spending</div>
          <div class="vf-kpi-value">${esc(fmt(totalSpent))}</div>
          <div class="vf-kpi-meta">Lifetime billed (incl. GST)</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Total Invoices</div>
          <div class="vf-kpi-value">${sales.length}</div>
          <div class="vf-kpi-meta">${totalPieces} garments purchased</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Average Order Value</div>
          <div class="vf-kpi-value">${esc(fmt(avgOrder))}</div>
          <div class="vf-kpi-meta">Mean bill per visit</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Preference Notes</div>
          <div class="small fw-medium text-dark mt-1">${esc(customer.notes || 'No notes recorded')}</div>
          <div class="vf-kpi-meta">${esc(customer.address || customer.city || 'No address saved')}</div>
        </div>
      </section>

      <section class="vf-card">
        <div class="vf-card-header">
          <h3 class="vf-card-title">Purchase History</h3>
          <span class="small text-muted vf-mono">${sales.length} invoice(s)</span>
        </div>
        <div class="vf-table-wrap">
          <table class="vf-table">
            <thead>
              <tr>
                <th>Invoice No</th>
                <th>Date</th>
                <th class="text-end">Pieces</th>
                <th>Payment</th>
                <th>Status</th>
                <th class="text-end">Grand Total</th>
                <th class="text-end">Invoice</th>
              </tr>
            </thead>
            <tbody>
              ${
                sales.length === 0
                  ? '<tr><td colspan="7" class="vf-empty-state">This customer has not made a purchase yet.</td></tr>'
                  : sales
                      .map((s) => {
                        const pcs = db.sale_items
                          .filter((si) => si.sale_id === s.id)
                          .reduce((acc, si) => acc + Number(si.quantity), 0);
                        const stCls =
                          s.payment_status === 'Paid'
                            ? 'vf-status-ok'
                            : s.payment_status === 'Refunded'
                              ? 'vf-status-danger'
                              : 'vf-status-warn';
                        return `
                          <tr>
                            <td class="vf-mono fw-medium">${esc(s.invoice_no)}</td>
                            <td class="vf-mono text-muted">${esc(formatDate(s.sale_date, true))}</td>
                            <td class="text-end vf-mono">${pcs}</td>
                            <td>${esc(s.payment_method)}</td>
                            <td class="${stCls}">${esc(s.payment_status)}</td>
                            <td class="text-end vf-mono fw-medium">${esc(fmt(s.grand_total))}</td>
                            <td class="text-end">
                              <button type="button" class="btn vf-btn-secondary btn-sm py-0 px-2" data-open-sale-inv="${s.id}">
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
    `;

    document.getElementById('vfCustAllBtn')?.addEventListener('click', () => {
      state.mode = 'list';
      rerender();
    });

    document.getElementById('vfCustEditProfileBtn')?.addEventListener('click', () => {
      openForm(db, customer.id, rerender);
    });

    container.querySelectorAll('[data-open-sale-inv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (typeof openInvoiceCb === 'function') {
          openInvoiceCb(Number(btn.getAttribute('data-open-sale-inv')));
        }
      });
    });
  }

  function renderList(container, db, saveDb, rerender) {
    const esc = window.VastraFlow.escapeHTML;
    const fmt = window.VastraFlow.formatINR;

    const enriched = db.customers.map((c) => {
      const cSales = db.sales.filter((s) => s.customer_id === c.id);
      const totalSpent = cSales.reduce((sum, s) => sum + Number(s.grand_total), 0);
      const lastDate = cSales
        .map((s) => String(s.sale_date || ''))
        .sort()
        .slice(-1)[0] || '';
      return { ...c, total_orders: cSales.length, total_spent: totalSpent, last_purchase_date: lastDate };
    });

    const repeatCount = enriched.filter((c) => c.total_orders >= 2).length;
    const linkedRevenue = enriched.reduce((sum, c) => sum + c.total_spent, 0);
    const activeBuyers = enriched.filter((c) => c.total_orders > 0);
    const avgSpend = activeBuyers.length > 0 ? linkedRevenue / activeBuyers.length : 0;

    const q = state.search.trim().toLowerCase();
    const filtered = enriched
      .filter((c) => {
        if (!q) return true;
        return `${c.full_name} ${c.mobile} ${c.email || ''} ${c.city || ''}`.toLowerCase().includes(q);
      })
      .sort((a, b) => b.total_spent - a.total_spent || a.full_name.localeCompare(b.full_name));

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">Customer Management</h2>
          <p class="vf-page-subtitle">Maintain customer contact details, search profiles, and review lifetime spending &amp; invoices.</p>
        </div>
        <button type="button" class="btn vf-btn-primary btn-sm" id="vfAddCustBtn">Add Customer</button>
      </div>

      <section class="vf-kpi-grid mb-4">
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Registered Customers</div>
          <div class="vf-kpi-value">${db.customers.length}</div>
          <div class="vf-kpi-meta">Unique mobile-verified directory</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Repeat Buyers</div>
          <div class="vf-kpi-value">${repeatCount}</div>
          <div class="vf-kpi-meta">Customers with 2+ billed invoices</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Customer-Linked Revenue</div>
          <div class="vf-kpi-value">${esc(fmt(linkedRevenue))}</div>
          <div class="vf-kpi-meta">Cumulative billed across profiles</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Avg Spend / Buyer</div>
          <div class="vf-kpi-value">${esc(fmt(avgSpend))}</div>
          <div class="vf-kpi-meta">Across customers with orders</div>
        </div>
      </section>

      <section class="vf-card mb-4">
        <div class="vf-card-body py-3">
          <div class="row g-2 align-items-end">
            <div class="col-md-9">
              <label for="vfCustSearchInput" class="form-label">Search Customers</label>
              <input
                type="search"
                class="form-control"
                id="vfCustSearchInput"
                value="${esc(state.search)}"
                placeholder="Search by full name, mobile number, email, or city..."
              >
            </div>
            <div class="col-md-3">
              <button type="button" class="btn vf-btn-secondary w-100" id="vfCustResetBtn">Reset Search</button>
            </div>
          </div>
        </div>
      </section>

      <section class="vf-card">
        <div class="vf-card-header">
          <h3 class="vf-card-title">Customer Directory</h3>
          <span class="small text-muted vf-mono">${filtered.length} record(s)</span>
        </div>
        <div class="vf-table-wrap">
          <table class="vf-table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Contact</th>
                <th>City</th>
                <th class="text-end">Orders</th>
                <th class="text-end">Total Spending</th>
                <th>Last Purchase</th>
                <th class="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length === 0
                  ? `<tr><td colspan="7" class="vf-empty-state">${
                      db.customers.length === 0
                        ? 'No customers added yet. Click &ldquo;Add Customer&rdquo; to register your first customer profile.'
                        : 'No customers matched your search.'
                    }</td></tr>`
                  : filtered
                      .map(
                        (c) => `
                        <tr>
                          <td>
                            <div class="fw-medium">${esc(c.full_name)}</div>
                            ${c.notes ? `<div class="small text-muted">${esc(c.notes)}</div>` : ''}
                          </td>
                          <td>
                            <div class="vf-mono">${esc(c.mobile)}</div>
                            ${c.email ? `<div class="small text-muted">${esc(c.email)}</div>` : ''}
                          </td>
                          <td class="text-muted">${esc(c.city || '—')}</td>
                          <td class="text-end vf-mono">${c.total_orders}</td>
                          <td class="text-end vf-mono fw-medium">${esc(fmt(c.total_spent))}</td>
                          <td class="vf-mono text-muted">${esc(formatDate(c.last_purchase_date, false))}</td>
                          <td class="text-end text-nowrap">
                            <button type="button" class="btn vf-btn-secondary btn-sm me-1" data-view-cust="${c.id}">History</button>
                            <button type="button" class="btn vf-btn-secondary btn-sm" data-edit-cust="${c.id}">Edit</button>
                          </td>
                        </tr>
                      `
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </section>
    `;

    document.getElementById('vfAddCustBtn')?.addEventListener('click', () => openForm(db, null, rerender));

    const searchInput = document.getElementById('vfCustSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.search = e.target.value;
        rerender();
        const restored = document.getElementById('vfCustSearchInput');
        if (restored) {
          restored.focus();
          restored.setSelectionRange(state.search.length, state.search.length);
        }
      });
    }

    document.getElementById('vfCustResetBtn')?.addEventListener('click', () => {
      state.search = '';
      rerender();
    });

    container.querySelectorAll('[data-view-cust]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedId = Number(btn.getAttribute('data-view-cust'));
        state.mode = 'view';
        rerender();
      });
    });

    container.querySelectorAll('[data-edit-cust]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openForm(db, Number(btn.getAttribute('data-edit-cust')), rerender);
      });
    });
  }

  window.VastraFlowPreviewCustomers = {
    resetToList() {
      state.mode = 'list';
    },
    render(container, db, saveDb, openInvoiceCb) {
      const rerender = () => this.render(container, db, saveDb, openInvoiceCb);
      if (state.mode === 'form') {
        renderForm(container, db, saveDb, rerender);
      } else if (state.mode === 'view') {
        renderProfileView(container, db, saveDb, rerender, openInvoiceCb);
      } else {
        renderList(container, db, saveDb, rerender);
      }
    },
  };
})(window, document);
