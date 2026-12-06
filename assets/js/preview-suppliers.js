/**
 * ============================================================================
 * VastraFlow – Interactive HTML Preview: Module 6 (Supplier Management)
 * File: assets/js/preview-suppliers.js
 * Purpose: Complete supplier directory, search, add/edit/safe-delete CRUD,
 *          and supplier-wise purchase history view.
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

  function formatDate(iso) {
    if (!iso) return '—';
    const dt = new Date(String(iso).slice(0, 10) + 'T00:00:00');
    if (Number.isNaN(dt.getTime())) return String(iso);
    return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function openForm(db, supplierId, rerender) {
    state.mode = 'form';
    state.selectedId = supplierId || null;
    state.formError = '';
    if (supplierId) {
      const existing = db.suppliers.find((s) => s.id === supplierId);
      state.draft = existing ? { ...existing } : null;
    } else {
      state.draft = {
        id: 0,
        company_name: '',
        contact_person: '',
        phone: '',
        email: '',
        gstin: '',
        address: '',
        city: '',
      };
    }
    rerender();
  }

  function renderForm(container, db, saveDb, rerender) {
    const esc = window.VastraFlow.escapeHTML;
    const isEdit = Boolean(state.selectedId);
    const sp = state.draft;
    if (!sp) {
      state.mode = 'list';
      rerender();
      return;
    }

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">${isEdit ? 'Edit Supplier' : 'Add New Supplier'}</h2>
          <p class="vf-page-subtitle">Record wholesale apparel vendor contact details, GSTIN, and warehouse address.</p>
        </div>
        <button type="button" class="btn vf-btn-secondary btn-sm" id="vfSupBackBtn">Back to Suppliers</button>
      </div>

      ${state.formError ? `<div class="alert vf-alert vf-alert-danger mb-4">${esc(state.formError)}</div>` : ''}

      <section class="vf-card" style="max-width: 760px;">
        <div class="vf-card-header"><h3 class="vf-card-title">Supplier Information</h3></div>
        <div class="vf-card-body">
          <form id="vfSupForm" novalidate>
            <div class="row g-3">
              <div class="col-md-6">
                <label for="vfSupCompany" class="form-label">Company / Mill Name *</label>
                <input type="text" class="form-control" id="vfSupCompany" value="${esc(sp.company_name)}" required>
              </div>
              <div class="col-md-6">
                <label for="vfSupContact" class="form-label">Contact Person *</label>
                <input type="text" class="form-control" id="vfSupContact" value="${esc(sp.contact_person)}" required>
              </div>
              <div class="col-md-4">
                <label for="vfSupPhone" class="form-label">Phone Number *</label>
                <input type="tel" class="form-control vf-mono" id="vfSupPhone" value="${esc(sp.phone)}" required>
              </div>
              <div class="col-md-4">
                <label for="vfSupEmail" class="form-label">Email Address</label>
                <input type="email" class="form-control" id="vfSupEmail" value="${esc(sp.email || '')}">
              </div>
              <div class="col-md-4">
                <label for="vfSupGstin" class="form-label">GSTIN (Optional)</label>
                <input type="text" class="form-control vf-mono" id="vfSupGstin" value="${esc(sp.gstin || '')}" placeholder="27AABCM6502R1Z4">
              </div>
              <div class="col-md-8">
                <label for="vfSupAddress" class="form-label">Street / Market Address *</label>
                <input type="text" class="form-control" id="vfSupAddress" value="${esc(sp.address || '')}" required>
              </div>
              <div class="col-md-4">
                <label for="vfSupCity" class="form-label">City</label>
                <input type="text" class="form-control" id="vfSupCity" value="${esc(sp.city || '')}" placeholder="Surat">
              </div>
            </div>
            <div class="d-flex justify-content-end gap-2 mt-4 pt-3 border-top">
              <button type="button" class="btn vf-btn-secondary" id="vfSupCancelBtn">Cancel</button>
              <button type="submit" class="btn vf-btn-primary">${isEdit ? 'Save Changes' : 'Add Supplier'}</button>
            </div>
          </form>
        </div>
      </section>
    `;

    const goBack = () => {
      state.mode = isEdit ? 'view' : 'list';
      rerender();
    };
    document.getElementById('vfSupBackBtn')?.addEventListener('click', goBack);
    document.getElementById('vfSupCancelBtn')?.addEventListener('click', goBack);

    document.getElementById('vfSupForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const company_name = (document.getElementById('vfSupCompany')?.value || '').trim();
      const contact_person = (document.getElementById('vfSupContact')?.value || '').trim();
      const phone = (document.getElementById('vfSupPhone')?.value || '').trim();
      const email = (document.getElementById('vfSupEmail')?.value || '').trim();
      const gstin = (document.getElementById('vfSupGstin')?.value || '').trim().toUpperCase();
      const address = (document.getElementById('vfSupAddress')?.value || '').trim();
      const city = (document.getElementById('vfSupCity')?.value || '').trim();

      state.draft = { ...sp, company_name, contact_person, phone, email, gstin, address, city };

      if (!company_name || !contact_person || !phone || !address) {
        state.formError = 'Company name, contact person, phone number, and address are required.';
        rerender();
        return;
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        state.formError = 'Enter a valid email address or leave it blank.';
        rerender();
        return;
      }

      if (isEdit) {
        const idx = db.suppliers.findIndex((row) => row.id === state.selectedId);
        if (idx !== -1) {
          db.suppliers[idx] = { ...db.suppliers[idx], company_name, contact_person, phone, email, gstin, address, city };
        }
        saveDb();
        window.VastraFlow.toast('Supplier details updated.');
        state.mode = 'view';
        rerender();
      } else {
        const id = nextId(db.suppliers);
        db.suppliers.push({ id, company_name, contact_person, phone, email, gstin, address, city });
        saveDb();
        window.VastraFlow.toast('New supplier added.');
        state.selectedId = id;
        state.mode = 'view';
        rerender();
      }
    });
  }

  function renderProfileView(container, db, rerender) {
    const esc = window.VastraFlow.escapeHTML;
    const fmt = window.VastraFlow.formatINR;
    const sp = db.suppliers.find((s) => s.id === state.selectedId);

    if (!sp) {
      state.mode = 'list';
      rerender();
      return;
    }

    const orders = db.purchases
      .filter((p) => p.supplier_id === sp.id)
      .sort((a, b) => String(b.purchase_date).localeCompare(String(a.purchase_date)) || b.id - a.id);

    const totalSpend = orders.reduce((sum, p) => sum + Number(p.total_amount), 0);
    const totalPieces = orders.reduce((sum, p) => {
      const pcs = db.purchase_items
        .filter((pi) => pi.purchase_id === p.id)
        .reduce((acc, pi) => acc + Number(pi.quantity), 0);
      return sum + pcs;
    }, 0);

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">${esc(sp.company_name)}</h2>
          <p class="vf-page-subtitle">
            ${esc(sp.contact_person)}
            &middot; <span class="vf-mono">${esc(sp.phone)}</span>
            ${sp.email ? `&middot; ${esc(sp.email)}` : ''}
          </p>
        </div>
        <div class="d-flex gap-2">
          <button type="button" class="btn vf-btn-secondary btn-sm" id="vfSupAllBtn">All Suppliers</button>
          <button type="button" class="btn vf-btn-primary btn-sm" id="vfSupEditProfileBtn">Edit Supplier</button>
        </div>
      </div>

      <section class="vf-kpi-grid mb-4">
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Total Purchased</div>
          <div class="vf-kpi-value">${esc(fmt(totalSpend))}</div>
          <div class="vf-kpi-meta">Cumulative purchase orders</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Purchase Orders</div>
          <div class="vf-kpi-value">${orders.length}</div>
          <div class="vf-kpi-meta">${totalPieces} garments received</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">GSTIN</div>
          <div class="vf-kpi-value" style="font-size:16px;">${esc(sp.gstin || 'Not provided')}</div>
          <div class="vf-kpi-meta">Tax registration identifier</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Address</div>
          <div class="small fw-medium text-dark mt-1">${esc(sp.address || sp.city || '—')}</div>
          <div class="vf-kpi-meta">${esc(sp.city || '')}</div>
        </div>
      </section>

      <section class="vf-card">
        <div class="vf-card-header">
          <h3 class="vf-card-title">Supplier Purchase History</h3>
          <span class="small text-muted vf-mono">${orders.length} order(s)</span>
        </div>
        <div class="vf-table-wrap">
          <table class="vf-table">
            <thead>
              <tr>
                <th>Purchase No</th>
                <th>Supplier Bill Ref</th>
                <th>Date</th>
                <th class="text-end">Pieces</th>
                <th>Payment Status</th>
                <th class="text-end">Total Cost</th>
              </tr>
            </thead>
            <tbody>
              ${
                orders.length === 0
                  ? '<tr><td colspan="6" class="vf-empty-state">No stock purchases recorded from this supplier yet.</td></tr>'
                  : orders
                      .map((po) => {
                        const pcs = db.purchase_items
                          .filter((pi) => pi.purchase_id === po.id)
                          .reduce((acc, pi) => acc + Number(pi.quantity), 0);
                        const stCls =
                          po.payment_status === 'Paid'
                            ? 'vf-status-ok'
                            : po.payment_status === 'Pending'
                              ? 'vf-status-danger'
                              : 'vf-status-warn';
                        return `
                          <tr>
                            <td class="vf-mono fw-medium">${esc(po.purchase_no)}</td>
                            <td class="vf-mono text-muted">${esc(po.supplier_invoice_no || '—')}</td>
                            <td class="vf-mono text-muted">${esc(formatDate(po.purchase_date))}</td>
                            <td class="text-end vf-mono">${pcs}</td>
                            <td class="${stCls}">${esc(po.payment_status)}</td>
                            <td class="text-end vf-mono fw-medium">${esc(fmt(po.total_amount))}</td>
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

    document.getElementById('vfSupAllBtn')?.addEventListener('click', () => {
      state.mode = 'list';
      rerender();
    });
    document.getElementById('vfSupEditProfileBtn')?.addEventListener('click', () => {
      openForm(db, sp.id, rerender);
    });
  }

  function renderList(container, db, saveDb, rerender) {
    const esc = window.VastraFlow.escapeHTML;
    const fmt = window.VastraFlow.formatINR;

    const enriched = db.suppliers.map((sp) => {
      const orders = db.purchases.filter((p) => p.supplier_id === sp.id);
      const totalPurchased = orders.reduce((sum, p) => sum + Number(p.total_amount), 0);
      return { ...sp, total_orders: orders.length, total_purchased: totalPurchased };
    });

    const activeSuppliers = enriched.filter((s) => s.total_orders > 0).length;
    const totalWholesaleSpend = enriched.reduce((sum, s) => sum + s.total_purchased, 0);

    const q = state.search.trim().toLowerCase();
    const filtered = enriched
      .filter((s) => {
        if (!q) return true;
        return `${s.company_name} ${s.contact_person} ${s.phone} ${s.gstin || ''} ${s.city || ''}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => b.total_purchased - a.total_purchased || a.company_name.localeCompare(b.company_name));

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">Supplier Management</h2>
          <p class="vf-page-subtitle">Manage wholesale apparel suppliers, GSTIN details, addresses, and historical stock purchases.</p>
        </div>
        <button type="button" class="btn vf-btn-primary btn-sm" id="vfAddSupBtn">Add Supplier</button>
      </div>

      <section class="vf-kpi-grid mb-4">
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Registered Suppliers</div>
          <div class="vf-kpi-value">${db.suppliers.length}</div>
          <div class="vf-kpi-meta">${activeSuppliers} with purchase history</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Total Purchase Orders</div>
          <div class="vf-kpi-value">${db.purchases.length}</div>
          <div class="vf-kpi-meta">Inbound stock replenishments</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Total Wholesale Spend</div>
          <div class="vf-kpi-value">${esc(fmt(totalWholesaleSpend))}</div>
          <div class="vf-kpi-meta">Cumulative procurement cost</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Delete Integrity</div>
          <div class="small fw-medium text-dark mt-1">Foreign-key protected</div>
          <div class="vf-kpi-meta">Suppliers with POs cannot be orphaned</div>
        </div>
      </section>

      <section class="vf-card mb-4">
        <div class="vf-card-body py-3">
          <div class="row g-2 align-items-end">
            <div class="col-md-9">
              <label for="vfSupSearch" class="form-label">Search Suppliers</label>
              <input
                type="search"
                class="form-control"
                id="vfSupSearch"
                value="${esc(state.search)}"
                placeholder="Company name, contact person, phone, GSTIN, or city..."
              >
            </div>
            <div class="col-md-3">
              <button type="button" class="btn vf-btn-secondary w-100" id="vfSupResetBtn">Reset Search</button>
            </div>
          </div>
        </div>
      </section>

      <section class="vf-card">
        <div class="vf-card-header">
          <h3 class="vf-card-title">Wholesale Supplier Directory</h3>
          <span class="small text-muted vf-mono">${filtered.length} supplier(s)</span>
        </div>
        <div class="vf-table-wrap">
          <table class="vf-table">
            <thead>
              <tr>
                <th>Company &amp; GSTIN</th>
                <th>Contact Person</th>
                <th>Location</th>
                <th class="text-end">Orders</th>
                <th class="text-end">Total Purchased</th>
                <th class="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length === 0
                  ? '<tr><td colspan="6" class="vf-empty-state">No suppliers matched your search.</td></tr>'
                  : filtered
                      .map(
                        (sp) => `
                        <tr>
                          <td>
                            <div class="fw-medium">${esc(sp.company_name)}</div>
                            ${sp.gstin ? `<div class="small text-muted vf-mono">GSTIN: ${esc(sp.gstin)}</div>` : ''}
                          </td>
                          <td>
                            <div>${esc(sp.contact_person)}</div>
                            <div class="small text-muted vf-mono">${esc(sp.phone)}</div>
                          </td>
                          <td>
                            <div>${esc(sp.city || '—')}</div>
                            ${sp.address ? `<div class="small text-muted">${esc(sp.address)}</div>` : ''}
                          </td>
                          <td class="text-end vf-mono">${sp.total_orders}</td>
                          <td class="text-end vf-mono fw-medium">${esc(fmt(sp.total_purchased))}</td>
                          <td class="text-end text-nowrap">
                            <button type="button" class="btn vf-btn-secondary btn-sm me-1" data-view-sup="${sp.id}">History</button>
                            <button type="button" class="btn vf-btn-secondary btn-sm me-1" data-edit-sup="${sp.id}">Edit</button>
                            <button type="button" class="btn vf-btn-danger-outline btn-sm" data-del-sup="${sp.id}">Delete</button>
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

    document.getElementById('vfAddSupBtn')?.addEventListener('click', () => openForm(db, null, rerender));

    const searchEl = document.getElementById('vfSupSearch');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        state.search = e.target.value;
        rerender();
        const restored = document.getElementById('vfSupSearch');
        if (restored) {
          restored.focus();
          restored.setSelectionRange(state.search.length, state.search.length);
        }
      });
    }

    document.getElementById('vfSupResetBtn')?.addEventListener('click', () => {
      state.search = '';
      rerender();
    });

    container.querySelectorAll('[data-view-sup]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedId = Number(btn.getAttribute('data-view-sup'));
        state.mode = 'view';
        rerender();
      });
    });

    container.querySelectorAll('[data-edit-sup]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openForm(db, Number(btn.getAttribute('data-edit-sup')), rerender);
      });
    });

    container.querySelectorAll('[data-del-sup]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = Number(btn.getAttribute('data-del-sup'));
        const hasOrders = db.purchases.some((p) => p.supplier_id === sid);
        if (hasOrders) {
          window.VastraFlow.toast('Cannot delete supplier — historical purchase orders are linked.');
          return;
        }
        db.suppliers = db.suppliers.filter((s) => s.id !== sid);
        saveDb();
        window.VastraFlow.toast('Supplier deleted.');
        rerender();
      });
    });
  }

  window.VastraFlowPreviewSuppliers = {
    resetToList() {
      state.mode = 'list';
    },
    render(container, db, saveDb) {
      const rerender = () => this.render(container, db, saveDb);
      if (state.mode === 'form') {
        renderForm(container, db, saveDb, rerender);
      } else if (state.mode === 'view') {
        renderProfileView(container, db, rerender);
      } else {
        renderList(container, db, saveDb, rerender);
      }
    },
  };
})(window, document);
