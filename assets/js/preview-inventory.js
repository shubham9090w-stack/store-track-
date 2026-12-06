/**
 * ============================================================================
 * VastraFlow – Interactive HTML Preview: Module 3 (Inventory & Variants)
 * File: assets/js/preview-inventory.js
 * Purpose: Full working Inventory CRUD, Category filter, Search, Size/Colour
 *          Variant Matrix, and Category Manager mirrored against VastraFlowDB.
 * ============================================================================
 */

(function (window, document) {
  'use strict';

  const ALLOWED_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
  const SIZE_ORDER = { S: 1, M: 2, L: 3, XL: 4, XXL: 5 };

  const state = {
    mode: 'list', // 'list' | 'form' | 'categories'
    editProductId: null,
    search: '',
    categoryId: 0,
    stockFilter: 'all', // 'all' | 'low' | 'out'
    formError: '',
    draftProduct: null,
    draftVariants: [],
  };

  function nextId(rows) {
    return rows.reduce((max, r) => Math.max(max, Number(r.id) || 0), 0) + 1;
  }

  function makeSku(productCode, size, colour, usedSkus) {
    const clean = String(colour || 'CLR').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 3) || 'CLR';
    const base = `${productCode}-${size}-${clean}`;
    if (!usedSkus.has(base)) {
      usedSkus.add(base);
      return base;
    }
    let suffix = 2;
    while (usedSkus.has(`${base}-${suffix}`)) {
      suffix += 1;
    }
    const unique = `${base}-${suffix}`;
    usedSkus.add(unique);
    return unique;
  }

  function openProductForm(db, productId, rerender) {
    state.formError = '';

    if (productId) {
      const existing = db.products.find((p) => p.id === productId);
      if (!existing) {
        state.mode = 'list';
        rerender();
        return;
      }
      state.mode = 'form';
      state.editProductId = productId;
      state.draftProduct = { ...existing };
      state.draftVariants = db.product_variants
        .filter((v) => v.product_id === productId)
        .sort((a, b) => (SIZE_ORDER[a.size] || 9) - (SIZE_ORDER[b.size] || 9))
        .map((v) => ({ ...v }));
      if (state.draftVariants.length === 0) {
        state.draftVariants = [
          { id: 0, size: 'M', colour: 'Navy Blue', colour_hex: '#1E3A8A', stock_quantity: 10, low_stock_threshold: 5 },
        ];
      }
    } else {
      state.mode = 'form';
      state.editProductId = null;
      const nextNum = 100 + db.products.length + 1;
      state.draftProduct = {
        id: 0,
        category_id: db.categories[0] ? db.categories[0].id : 0,
        product_code: `ST-CL-${nextNum}`,
        name: '',
        brand: 'StoreTrack Studio',
        fabric: '',
        description: '',
        purchase_price: '',
        selling_price: '',
        image_data: '',
        status: 'active',
      };
      state.draftVariants = [
        { id: 0, size: 'M', colour: 'Navy Blue', colour_hex: '#1E3A8A', stock_quantity: 10, low_stock_threshold: 5 },
        { id: 0, size: 'L', colour: 'Navy Blue', colour_hex: '#1E3A8A', stock_quantity: 12, low_stock_threshold: 5 },
      ];
    }

    rerender();
  }

  function renderFormView(container, db, saveDb, rerender) {
    const esc = window.VastraFlow.escapeHTML;
    const fmt = window.VastraFlow.formatINR;
    const p = state.draftProduct;
    if (!p) {
      state.mode = 'list';
      rerender();
      return;
    }
    const isEdit = Boolean(state.editProductId);

    const buyVal = parseFloat(p.purchase_price) || 0;
    const sellVal = parseFloat(p.selling_price) || 0;
    const margin = sellVal - buyVal;
    const marginPct = sellVal > 0 ? ((margin / sellVal) * 100).toFixed(1) : '0.0';

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">${isEdit ? 'Edit Clothing Product' : 'Add New Clothing Product'}</h2>
          <p class="vf-page-subtitle">Define garment master details, INR pricing, and size-by-colour stock variants.</p>
        </div>
        <button type="button" class="btn vf-btn-secondary btn-sm" id="vfInvBackListBtn">Back to Inventory</button>
      </div>

      ${
        state.formError
          ? `<div class="alert vf-alert vf-alert-danger mb-4" role="alert">${esc(state.formError)}</div>`
          : ''
      }

      <form id="vfInvProductForm" novalidate>
        <div class="row g-4">
          <div class="col-lg-5">
            <section class="vf-card">
              <div class="vf-card-header">
                <h3 class="vf-card-title">Garment Details</h3>
              </div>
              <div class="vf-card-body">
                <div class="row g-3">
                  <div class="col-sm-6">
                    <label for="vfProdCode" class="form-label">Unique Product Code *</label>
                    <input type="text" class="form-control vf-mono" id="vfProdCode" value="${esc(p.product_code)}" placeholder="ST-SH-105" required>
                  </div>
                  <div class="col-sm-6">
                    <label for="vfProdCat" class="form-label">Clothing Category *</label>
                    <select class="form-select" id="vfProdCat" required>
                      ${db.categories
                        .map(
                          (c) =>
                            `<option value="${c.id}" ${Number(p.category_id) === Number(c.id) ? 'selected' : ''}>${esc(c.name)}</option>`
                        )
                        .join('')}
                    </select>
                  </div>
                  <div class="col-12">
                    <label for="vfProdName" class="form-label">Product Name *</label>
                    <input type="text" class="form-control" id="vfProdName" value="${esc(p.name)}" placeholder="e.g., Supima Cotton Formal Shirt" required>
                  </div>
                  <div class="col-sm-6">
                    <label for="vfProdBrand" class="form-label">Brand / Label</label>
                    <input type="text" class="form-control" id="vfProdBrand" value="${esc(p.brand || '')}" placeholder="StoreTrack Studio">
                  </div>
                  <div class="col-sm-6">
                    <label for="vfProdFabric" class="form-label">Fabric</label>
                    <input type="text" class="form-control" id="vfProdFabric" value="${esc(p.fabric || '')}" placeholder="100% Cotton">
                  </div>
                  <div class="col-sm-6">
                    <label for="vfProdBuy" class="form-label">Purchase Price (₹) *</label>
                    <input type="number" step="0.01" min="0" class="form-control vf-mono" id="vfProdBuy" value="${esc(p.purchase_price)}" required>
                  </div>
                  <div class="col-sm-6">
                    <label for="vfProdSell" class="form-label">Selling Price (₹) *</label>
                    <input type="number" step="0.01" min="0" class="form-control vf-mono" id="vfProdSell" value="${esc(p.selling_price)}" required>
                  </div>
                  <div class="col-12">
                    <div class="small text-muted" id="vfInvMarginLive">
                      Estimated unit margin: <span class="vf-mono ${margin >= 0 ? 'vf-status-ok' : 'vf-status-danger'}">${esc(fmt(margin))} (${marginPct}%)</span>
                    </div>
                  </div>
                  <div class="col-12">
                    <label for="vfProdDesc" class="form-label">Description</label>
                    <textarea class="form-control" id="vfProdDesc" rows="2" placeholder="Fit, weave, and styling details...">${esc(p.description || '')}</textarea>
                  </div>
                  <div class="col-sm-8">
                    <label for="vfProdImg" class="form-label">Product Image (Optional)</label>
                    <input type="file" class="form-control" id="vfProdImg" accept=".jpg,.jpeg,.png,.webp">
                  </div>
                  <div class="col-sm-4">
                    <label for="vfProdStatus" class="form-label">Status</label>
                    <select class="form-select" id="vfProdStatus">
                      <option value="active" ${p.status === 'active' ? 'selected' : ''}>Active</option>
                      <option value="inactive" ${p.status === 'inactive' ? 'selected' : ''}>Archived</option>
                    </select>
                  </div>
                </div>
              </div>
            </section>
          </div>

          <div class="col-lg-7">
            <section class="vf-card">
              <div class="vf-card-header">
                <div>
                  <h3 class="vf-card-title">Size &amp; Colour Stock Matrix</h3>
                  <div class="small text-muted">Track stock quantities separately by size (S–XXL) and colour.</div>
                </div>
                <button type="button" class="btn vf-btn-secondary btn-sm" id="vfPrevAddVarRow">+ Add Variant Row</button>
              </div>
              <div class="vf-table-wrap">
                <table class="vf-table">
                  <thead>
                    <tr>
                      <th style="width:92px;">Size</th>
                      <th>Colour Name</th>
                      <th style="width:68px;">Swatch</th>
                      <th style="width:100px;" class="text-end">Stock Qty</th>
                      <th style="width:100px;" class="text-end">Low Alert</th>
                      <th style="width:54px;"></th>
                    </tr>
                  </thead>
                  <tbody id="vfPrevVarTbody">
                    ${state.draftVariants
                      .map(
                        (v, idx) => `
                        <tr data-row-idx="${idx}">
                          <td>
                            <select class="form-select form-select-sm vf-mono" data-field="size">
                              ${ALLOWED_SIZES.map(
                                (sz) => `<option value="${sz}" ${v.size === sz ? 'selected' : ''}>${sz}</option>`
                              ).join('')}
                            </select>
                          </td>
                          <td>
                            <input type="text" class="form-control form-control-sm" data-field="colour" value="${esc(v.colour)}" placeholder="e.g., Olive Green" required>
                          </td>
                          <td>
                            <input type="color" class="form-control form-control-color form-control-sm w-100" data-field="colour_hex" value="${esc(v.colour_hex || '#1E293B')}">
                          </td>
                          <td>
                            <input type="number" min="0" class="form-control form-control-sm text-end vf-mono" data-field="stock_quantity" value="${Number(v.stock_quantity) || 0}" required>
                          </td>
                          <td>
                            <input type="number" min="0" class="form-control form-control-sm text-end vf-mono" data-field="low_stock_threshold" value="${Number(v.low_stock_threshold) || 5}" required>
                          </td>
                          <td class="text-end">
                            <button type="button" class="btn vf-btn-danger-outline btn-sm py-1 px-2" data-remove-idx="${idx}">&times;</button>
                          </td>
                        </tr>
                      `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>
              <div class="vf-card-body border-top d-flex justify-content-between align-items-center">
                <span class="small text-muted">Negative inventory is prevented automatically.</span>
                <button type="submit" class="btn vf-btn-primary">
                  ${isEdit ? 'Save Product Changes' : 'Create Product & Variants'}
                </button>
              </div>
            </section>
          </div>
        </div>
      </form>
    `;

    function syncFormFieldsToDraft() {
      p.product_code = (document.getElementById('vfProdCode')?.value || '').trim().toUpperCase();
      p.category_id = Number(document.getElementById('vfProdCat')?.value || 1);
      p.name = (document.getElementById('vfProdName')?.value || '').trim();
      p.brand = (document.getElementById('vfProdBrand')?.value || '').trim();
      p.fabric = (document.getElementById('vfProdFabric')?.value || '').trim();
      p.purchase_price = document.getElementById('vfProdBuy')?.value || '';
      p.selling_price = document.getElementById('vfProdSell')?.value || '';
      p.description = (document.getElementById('vfProdDesc')?.value || '').trim();
      p.status = document.getElementById('vfProdStatus')?.value || 'active';

      const rows = container.querySelectorAll('#vfPrevVarTbody tr');
      rows.forEach((tr, idx) => {
        if (!state.draftVariants[idx]) return;
        state.draftVariants[idx].size = tr.querySelector('[data-field="size"]').value;
        state.draftVariants[idx].colour = tr.querySelector('[data-field="colour"]').value.trim();
        state.draftVariants[idx].colour_hex = tr.querySelector('[data-field="colour_hex"]').value;
        state.draftVariants[idx].stock_quantity = Number(tr.querySelector('[data-field="stock_quantity"]').value);
        state.draftVariants[idx].low_stock_threshold = Number(tr.querySelector('[data-field="low_stock_threshold"]').value);
      });
    }

    document.getElementById('vfInvBackListBtn')?.addEventListener('click', () => {
      state.mode = 'list';
      rerender();
    });

    const updateMarginLive = () => {
      const b = parseFloat(document.getElementById('vfProdBuy')?.value) || 0;
      const s = parseFloat(document.getElementById('vfProdSell')?.value) || 0;
      const m = s - b;
      const pct = s > 0 ? ((m / s) * 100).toFixed(1) : '0.0';
      const el = document.getElementById('vfInvMarginLive');
      if (el) {
        el.innerHTML = `Estimated unit margin: <span class="vf-mono ${m >= 0 ? 'vf-status-ok' : 'vf-status-danger'}">${esc(fmt(m))} (${pct}%)</span>`;
      }
    };

    document.getElementById('vfProdBuy')?.addEventListener('input', updateMarginLive);
    document.getElementById('vfProdSell')?.addEventListener('input', updateMarginLive);

    document.getElementById('vfProdImg')?.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) {
        window.VastraFlow.toast('Product image must be smaller than 2 MB.');
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
          p.image_data = reader.result;
          window.VastraFlow.toast('Image attached for preview.');
        }
      };
      reader.readAsDataURL(file);
    });

    document.getElementById('vfPrevAddVarRow')?.addEventListener('click', () => {
      syncFormFieldsToDraft();
      state.draftVariants.push({
        id: 0,
        size: 'L',
        colour: '',
        colour_hex: '#0D9488',
        stock_quantity: 10,
        low_stock_threshold: 5,
      });
      rerender();
    });

    container.querySelectorAll('[data-remove-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.draftVariants.length <= 1) {
          window.VastraFlow.toast('At least one size and colour variant is required.');
          return;
        }
        syncFormFieldsToDraft();
        const idx = Number(btn.getAttribute('data-remove-idx'));
        state.draftVariants.splice(idx, 1);
        rerender();
      });
    });

    document.getElementById('vfInvProductForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      syncFormFieldsToDraft();

      if (!p.name) {
        state.formError = 'Product name is required.';
        rerender();
        return;
      }
      if (!/^[A-Z0-9\-]{3,30}$/.test(p.product_code)) {
        state.formError = 'Product code must be 3–30 uppercase letters, numbers, or hyphens.';
        rerender();
        return;
      }

      const duplicateCode = db.products.find(
        (prod) => prod.product_code.toUpperCase() === p.product_code && prod.id !== state.editProductId
      );
      if (duplicateCode) {
        state.formError = `Product code "${p.product_code}" is already in use.`;
        rerender();
        return;
      }

      const buyRaw = String(p.purchase_price ?? '').trim();
      const sellRaw = String(p.selling_price ?? '').trim();
      const buy = Number(buyRaw);
      const sell = Number(sellRaw);
      if (buyRaw === '' || sellRaw === '' || Number.isNaN(buy) || buy < 0 || Number.isNaN(sell) || sell < 0) {
        state.formError = 'Purchase and selling prices must be valid non-negative INR amounts.';
        rerender();
        return;
      }

      if (!db.categories.some((c) => Number(c.id) === Number(p.category_id))) {
        state.formError = 'Please select a valid clothing category.';
        rerender();
        return;
      }

      const seenCombos = new Set();
      const validVariants = [];
      for (const v of state.draftVariants) {
        if (!v.colour) continue;
        if (Number.isNaN(v.stock_quantity) || v.stock_quantity < 0) {
          state.formError = `Stock quantity cannot be negative for ${v.size} / ${v.colour}.`;
          rerender();
          return;
        }
        const key = `${v.size}|${v.colour.toLowerCase()}`;
        if (seenCombos.has(key)) {
          state.formError = `Duplicate variant detected: ${v.size} / ${v.colour}.`;
          rerender();
          return;
        }
        seenCombos.add(key);
        validVariants.push(v);
      }

      if (validVariants.length === 0) {
        state.formError = 'Add at least one size and colour variant with a colour name.';
        rerender();
        return;
      }

      let targetProductId = state.editProductId;
      if (isEdit) {
        const idx = db.products.findIndex((prod) => prod.id === state.editProductId);
        if (idx !== -1) {
          db.products[idx] = {
            ...db.products[idx],
            category_id: p.category_id,
            product_code: p.product_code,
            name: p.name,
            brand: p.brand,
            fabric: p.fabric,
            description: p.description,
            purchase_price: buy,
            selling_price: sell,
            image_data: p.image_data || db.products[idx].image_data || '',
            status: p.status,
          };
        }
      } else {
        targetProductId = nextId(db.products);
        db.products.push({
          id: targetProductId,
          category_id: p.category_id,
          product_code: p.product_code,
          name: p.name,
          brand: p.brand,
          fabric: p.fabric,
          description: p.description,
          purchase_price: buy,
          selling_price: sell,
          image_data: p.image_data || '',
          status: p.status,
        });
      }

      // Upsert variants & safely remove deleted unreferenced variants on edit
      const usedSkus = new Set();
      const keptIds = new Set();
      validVariants.forEach((v) => {
        const sku = makeSku(p.product_code, v.size, v.colour, usedSkus);
        if (v.id > 0 && isEdit) {
          const existingVar = db.product_variants.find((row) => row.id === v.id && row.product_id === targetProductId);
          if (existingVar) {
            existingVar.size = v.size;
            existingVar.colour = v.colour;
            existingVar.colour_hex = v.colour_hex || '#1E293B';
            existingVar.sku_variant = sku;
            existingVar.stock_quantity = Math.max(0, Math.floor(v.stock_quantity));
            existingVar.low_stock_threshold = Math.max(0, Math.floor(v.low_stock_threshold || 5));
            keptIds.add(existingVar.id);
            return;
          }
        }
        const newId = nextId(db.product_variants);
        keptIds.add(newId);
        db.product_variants.push({
          id: newId,
          product_id: targetProductId,
          size: v.size,
          colour: v.colour,
          colour_hex: v.colour_hex || '#1E293B',
          sku_variant: sku,
          stock_quantity: Math.max(0, Math.floor(v.stock_quantity)),
          low_stock_threshold: Math.max(0, Math.floor(v.low_stock_threshold || 5)),
        });
      });

      let keptReferencedCount = 0;
      if (isEdit) {
        db.product_variants = db.product_variants.filter((row) => {
          if (row.product_id !== targetProductId || keptIds.has(row.id)) return true;
          const referenced =
            db.sale_items.some((si) => si.variant_id === row.id) ||
            db.purchase_items.some((pi) => pi.variant_id === row.id) ||
            db.return_items.some((ri) => ri.original_variant_id === row.id || ri.exchange_variant_id === row.id);
          if (referenced) {
            keptReferencedCount += 1;
            return true;
          }
          return false;
        });
      }

      saveDb();
      state.mode = 'list';
      state.formError = '';
      if (keptReferencedCount > 0) {
        window.VastraFlow.toast(
          `Product updated. ${keptReferencedCount} removed variant(s) were preserved because they appear in past invoices.`,
          'warning'
        );
      } else {
        window.VastraFlow.toast(isEdit ? 'Product and variants updated.' : 'New garment added to inventory.');
      }
      rerender();
    });
  }

  function renderCategoriesView(container, db, saveDb, rerender) {
    const esc = window.VastraFlow.escapeHTML;

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">Clothing Categories</h2>
          <p class="vf-page-subtitle">Organize garments for fast filtering and category-wise sales analytics.</p>
        </div>
        <button type="button" class="btn vf-btn-secondary btn-sm" id="vfCatBackBtn">Back to Inventory</button>
      </div>

      <div class="row g-4">
        <div class="col-lg-5">
          <section class="vf-card">
            <div class="vf-card-header"><h3 class="vf-card-title">Add Clothing Category</h3></div>
            <div class="vf-card-body">
              <form id="vfAddCategoryForm">
                <div class="mb-3">
                  <label for="vfNewCatName" class="form-label">Category Name *</label>
                  <input type="text" class="form-control" id="vfNewCatName" placeholder="e.g., Festive Sarees" required>
                </div>
                <div class="mb-3">
                  <label for="vfNewCatDesc" class="form-label">Description</label>
                  <input type="text" class="form-control" id="vfNewCatDesc" placeholder="Short description for staff">
                </div>
                <button type="submit" class="btn vf-btn-primary btn-sm">Add Category</button>
              </form>
            </div>
          </section>
        </div>

        <div class="col-lg-7">
          <section class="vf-card">
            <div class="vf-card-header">
              <h3 class="vf-card-title">Active Categories</h3>
              <span class="small text-muted vf-mono">${db.categories.length} total</span>
            </div>
            <div class="vf-table-wrap">
              <table class="vf-table">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Description</th>
                    <th class="text-end">Products</th>
                    <th class="text-end">Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${db.categories
                    .map((c) => {
                      const count = db.products.filter((p) => p.category_id === c.id && p.status === 'active').length;
                      return `
                        <tr>
                          <td class="fw-medium">${esc(c.name)}</td>
                          <td class="text-muted">${esc(c.description || '—')}</td>
                          <td class="text-end vf-mono">${count}</td>
                          <td class="text-end">
                            ${
                              count === 0
                                ? `<button type="button" class="btn vf-btn-danger-outline btn-sm py-0 px-2" data-del-cat="${c.id}">Remove</button>`
                                : '<span class="small text-muted">In use</span>'
                            }
                          </td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    `;

    document.getElementById('vfCatBackBtn')?.addEventListener('click', () => {
      state.mode = 'list';
      rerender();
    });

    document.getElementById('vfAddCategoryForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = (document.getElementById('vfNewCatName')?.value || '').trim();
      const desc = (document.getElementById('vfNewCatDesc')?.value || '').trim();
      if (!name) return;

      if (db.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
        window.VastraFlow.toast('Category already exists.');
        return;
      }

      db.categories.push({
        id: nextId(db.categories),
        name,
        slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
        description: desc,
      });
      saveDb();
      window.VastraFlow.toast(`Category "${name}" added.`);
      rerender();
    });

    container.querySelectorAll('[data-del-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (db.categories.length <= 1) {
          window.VastraFlow.toast('At least one clothing category must remain active.', 'warning');
          return;
        }
        const cid = Number(btn.getAttribute('data-del-cat'));
        const usedByAny = db.products.some((p) => Number(p.category_id) === cid);
        if (usedByAny) {
          window.VastraFlow.toast('Cannot remove a category linked to existing or archived products.', 'warning');
          return;
        }
        db.categories = db.categories.filter((c) => c.id !== cid);
        if (state.categoryId === cid) state.categoryId = 0;
        saveDb();
        window.VastraFlow.toast('Category removed.');
        rerender();
      });
    });
  }

  function renderListView(container, db, saveDb, rerender) {
    const esc = window.VastraFlow.escapeHTML;
    const fmt = window.VastraFlow.formatINR;

    const activeProducts = db.products.filter((p) => p.status === 'active');
    const activeIds = new Set(activeProducts.map((p) => p.id));
    const activeVariants = db.product_variants.filter((v) => activeIds.has(v.product_id));
    const totalUnits = activeVariants.reduce((sum, v) => sum + Number(v.stock_quantity), 0);
    const costValue = activeVariants.reduce((sum, v) => {
      const prod = db.products.find((p) => p.id === v.product_id);
      return sum + Number(v.stock_quantity) * (prod ? Number(prod.purchase_price) : 0);
    }, 0);

    const q = state.search.trim().toLowerCase();
    const filtered = activeProducts.filter((prod) => {
      if (state.categoryId > 0 && Number(prod.category_id) !== state.categoryId) return false;
      const pVars = db.product_variants.filter((v) => v.product_id === prod.id);
      const totalStock = pVars.reduce((s, v) => s + Number(v.stock_quantity), 0);
      const hasLow = pVars.some((v) => Number(v.stock_quantity) <= Number(v.low_stock_threshold));

      if (state.stockFilter === 'low' && !hasLow) return false;
      if (state.stockFilter === 'out' && totalStock !== 0) return false;

      if (q) {
        const hay = `${prod.name} ${prod.product_code} ${prod.brand || ''} ${prod.fabric || ''}`.toLowerCase();
        const varMatch = pVars.some((v) => `${v.sku_variant} ${v.colour} ${v.size}`.toLowerCase().includes(q));
        if (!hay.includes(q) && !varMatch) return false;
      }
      return true;
    });

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">Clothing Inventory &amp; Variants</h2>
          <p class="vf-page-subtitle">Manage garments, unique product codes, INR pricing, clothing categories, and size-by-colour stock.</p>
        </div>
        <div class="d-flex align-items-center gap-2">
          <button type="button" class="btn vf-btn-secondary btn-sm" id="vfOpenCategoriesBtn">Manage Categories</button>
          <button type="button" class="btn vf-btn-primary btn-sm" id="vfAddProductBtn">Add New Product</button>
        </div>
      </div>

      <section class="vf-kpi-grid mb-4">
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Active Garments</div>
          <div class="vf-kpi-value">${activeProducts.length}</div>
          <div class="vf-kpi-meta">Across ${db.categories.length} clothing categories</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Size &amp; Colour Variants</div>
          <div class="vf-kpi-value">${activeVariants.length}</div>
          <div class="vf-kpi-meta">Tracked individually (S, M, L, XL, XXL)</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Total Stock Units</div>
          <div class="vf-kpi-value">${totalUnits}</div>
          <div class="vf-kpi-meta">Available pieces for POS billing</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Inventory Valuation (Cost)</div>
          <div class="vf-kpi-value">${esc(fmt(costValue))}</div>
          <div class="vf-kpi-meta">Computed at purchase price</div>
        </div>
      </section>

      <section class="vf-card mb-4">
        <div class="vf-card-body py-3">
          <div class="row g-3 align-items-end">
            <div class="col-md-5">
              <label for="vfInvSearch" class="form-label">Search Products</label>
              <input
                type="search"
                class="form-control"
                id="vfInvSearch"
                value="${esc(state.search)}"
                placeholder="Name, code (VF-SH-101 / ST-CL-111), colour, brand, or fabric..."
              >
            </div>
            <div class="col-md-3">
              <label for="vfInvCatFilter" class="form-label">Category</label>
              <select class="form-select" id="vfInvCatFilter">
                <option value="0">All Categories</option>
                ${db.categories
                  .map(
                    (c) =>
                      `<option value="${c.id}" ${state.categoryId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="col-md-2">
              <label for="vfInvStockFilter" class="form-label">Stock Health</label>
              <select class="form-select" id="vfInvStockFilter">
                <option value="all" ${state.stockFilter === 'all' ? 'selected' : ''}>All Stock</option>
                <option value="low" ${state.stockFilter === 'low' ? 'selected' : ''}>Low-Stock</option>
                <option value="out" ${state.stockFilter === 'out' ? 'selected' : ''}>Out of Stock</option>
              </select>
            </div>
            <div class="col-md-2">
              <button type="button" class="btn vf-btn-secondary w-100" id="vfInvResetFilterBtn">Reset</button>
            </div>
          </div>
        </div>
      </section>

      <section class="vf-card">
        <div class="vf-card-header">
          <h3 class="vf-card-title">Product Catalog</h3>
          <span class="small text-muted vf-mono">${filtered.length} garment(s)</span>
        </div>
        <div class="vf-table-wrap">
          <table class="vf-table">
            <thead>
              <tr>
                <th>Garment &amp; Code</th>
                <th>Category</th>
                <th class="text-end">Purchase</th>
                <th class="text-end">Selling</th>
                <th class="text-end">Stock</th>
                <th>Size &amp; Colour Matrix</th>
                <th class="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length === 0
                  ? '<tr><td colspan="7" class="vf-empty-state">No garments matched your filter. Try resetting or add a new product.</td></tr>'
                  : filtered
                      .map((prod) => {
                        const cat = db.categories.find((c) => c.id === prod.category_id);
                        const variants = db.product_variants
                          .filter((v) => v.product_id === prod.id)
                          .sort((a, b) => (SIZE_ORDER[a.size] || 9) - (SIZE_ORDER[b.size] || 9));
                        const totalStock = variants.reduce((s, v) => s + Number(v.stock_quantity), 0);
                        const hasLow = variants.some((v) => Number(v.stock_quantity) <= Number(v.low_stock_threshold));
                        const stockCls = totalStock === 0 ? 'vf-status-danger' : hasLow ? 'vf-status-warn' : 'vf-status-ok';
                        const margin = Number(prod.selling_price) - Number(prod.purchase_price);

                        const thumbHtml = prod.image_data
                          ? `<img src="${esc(prod.image_data)}" alt="${esc(prod.name)}" class="vf-product-thumb">`
                          : `<div class="vf-product-thumb vf-product-thumb-fallback" aria-hidden="true">${esc(prod.name.slice(0, 2).toUpperCase())}</div>`;

                        return `
                          <tr>
                            <td>
                              <div class="d-flex align-items-center gap-3">
                                ${thumbHtml}
                                <div>
                                  <div class="fw-medium">${esc(prod.name)}</div>
                                  <div class="small text-muted">
                                    <span class="vf-mono">${esc(prod.product_code)}</span>
                                    ${prod.brand ? `<span aria-hidden="true">&middot;</span> ${esc(prod.brand)}` : ''}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td class="text-muted">${esc(cat ? cat.name : '—')}</td>
                            <td class="text-end vf-mono text-muted">${esc(fmt(prod.purchase_price))}</td>
                            <td class="text-end">
                              <div class="vf-mono fw-medium">${esc(fmt(prod.selling_price))}</div>
                              <div class="small text-muted vf-mono">+${esc(fmt(margin))}</div>
                            </td>
                            <td class="text-end">
                              <div class="vf-mono ${stockCls}">${totalStock} pcs</div>
                              <div class="small text-muted">${variants.length} variants</div>
                            </td>
                            <td>
                              <div class="vf-variant-summary-list">
                                ${variants
                                  .map((v) => {
                                    const vLow = Number(v.stock_quantity) <= Number(v.low_stock_threshold);
                                    const vCls = Number(v.stock_quantity) === 0 ? 'vf-status-danger' : vLow ? 'vf-status-warn' : '';
                                    return `
                                      <div class="small">
                                        <span class="vf-mono fw-medium">${esc(v.size)}</span>
                                        <span class="text-muted">/</span>
                                        <span class="vf-swatch" style="background:${esc(v.colour_hex)};"></span>
                                        <span>${esc(v.colour)}</span>
                                        <span class="text-muted">&mdash;</span>
                                        <span class="vf-mono ${vCls}">${v.stock_quantity}</span>
                                      </div>
                                    `;
                                  })
                                  .join('')}
                              </div>
                            </td>
                            <td class="text-end text-nowrap">
                              <button type="button" class="btn vf-btn-secondary btn-sm me-1" data-edit-prod="${prod.id}">Edit</button>
                              <button type="button" class="btn vf-btn-danger-outline btn-sm" data-del-prod="${prod.id}">Delete</button>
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

    document.getElementById('vfAddProductBtn')?.addEventListener('click', () => openProductForm(db, null, rerender));
    document.getElementById('vfOpenCategoriesBtn')?.addEventListener('click', () => {
      state.mode = 'categories';
      rerender();
    });

    const searchInput = document.getElementById('vfInvSearch');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.search = e.target.value;
        rerender();
        const restored = document.getElementById('vfInvSearch');
        if (restored) {
          restored.focus();
          restored.setSelectionRange(state.search.length, state.search.length);
        }
      });
    }

    document.getElementById('vfInvCatFilter')?.addEventListener('change', (e) => {
      state.categoryId = Number(e.target.value) || 0;
      rerender();
    });

    document.getElementById('vfInvStockFilter')?.addEventListener('change', (e) => {
      state.stockFilter = e.target.value;
      rerender();
    });

    document.getElementById('vfInvResetFilterBtn')?.addEventListener('click', () => {
      state.search = '';
      state.categoryId = 0;
      state.stockFilter = 'all';
      rerender();
    });

    container.querySelectorAll('[data-edit-prod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openProductForm(db, Number(btn.getAttribute('data-edit-prod')), rerender);
      });
    });

    container.querySelectorAll('[data-del-prod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = Number(btn.getAttribute('data-del-prod'));
        const varIds = new Set(db.product_variants.filter((v) => v.product_id === pid).map((v) => v.id));
        const hasRefs =
          db.sale_items.some((si) => varIds.has(si.variant_id)) ||
          db.purchase_items.some((pi) => varIds.has(pi.variant_id)) ||
          (db.return_items || []).some(
            (ri) => varIds.has(ri.original_variant_id) || varIds.has(ri.exchange_variant_id)
          );

        if (hasRefs) {
          const prod = db.products.find((p) => p.id === pid);
          if (prod) prod.status = 'inactive';
          saveDb();
          window.VastraFlow.toast('Product is linked to past sales/purchases/returns — archived to preserve invoice history.');
        } else {
          db.products = db.products.filter((p) => p.id !== pid);
          db.product_variants = db.product_variants.filter((v) => v.product_id !== pid);
          saveDb();
          window.VastraFlow.toast('Product and variants deleted permanently.');
        }
        rerender();
      });
    });
  }

  window.VastraFlowPreviewInventory = {
    resetToList() {
      state.mode = 'list';
    },
    render(container, db, saveDb) {
      const rerender = () => this.render(container, db, saveDb);
      if (state.mode === 'form') {
        renderFormView(container, db, saveDb, rerender);
      } else if (state.mode === 'categories') {
        renderCategoriesView(container, db, saveDb, rerender);
      } else {
        renderListView(container, db, saveDb, rerender);
      }
    },
  };
})(window, document);
