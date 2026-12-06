/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: assets/js/pos.js
 * Module 4: Vanilla JS POS Cart, Live GST Calculation & Atomic Checkout Client
 * ============================================================================
 */

(function (window, document) {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const dataEl = document.getElementById('vfPosBootstrapData');
    if (!dataEl || !dataEl.textContent) return;

    let bootstrap;
    try {
      bootstrap = JSON.parse(dataEl.textContent);
    } catch (err) {
      console.error('[VastraFlow POS] Failed to parse bootstrap data:', err);
      return;
    }

    const esc = window.VastraFlow.escapeHTML;
    const fmt = window.VastraFlow.formatINR;

    const catalog = bootstrap.catalog || [];
    const cart = new Map(); // variant_id -> { variant_id, product_name, size, colour, colour_hex, sku_variant, unit_price, max_stock, quantity }

    const searchInput = document.getElementById('vfPosSearch');
    const catSelect = document.getElementById('vfPosCategoryFilter');
    const catalogContainer = document.getElementById('vfPosCatalogContainer');
    const cartItemsContainer = document.getElementById('vfPosCartItems');
    const clearCartBtn = document.getElementById('vfPosClearCartBtn');
    const customerSelect = document.getElementById('vfPosCustomer');
    const discountTypeSelect = document.getElementById('vfPosDiscountType');
    const discountValueInput = document.getElementById('vfPosDiscountValue');
    const gstRateInput = document.getElementById('vfPosGstRate');
    const paymentSelect = document.getElementById('vfPosPaymentMethod');
    const checkoutBtn = document.getElementById('vfPosCheckoutBtn');
    const errorBox = document.getElementById('vfPosErrorBox');

    function showError(msg) {
      if (!errorBox) return;
      if (!msg) {
        errorBox.classList.add('d-none');
        errorBox.textContent = '';
      } else {
        errorBox.classList.remove('d-none');
        errorBox.textContent = msg;
      }
    }

    function renderCatalog() {
      if (!catalogContainer) return;
      const q = (searchInput ? searchInput.value : '').trim().toLowerCase();
      const catId = Number(catSelect ? catSelect.value : 0);

      const filtered = catalog.filter((prod) => {
        if (catId > 0 && Number(prod.category_id) !== catId) return false;
        if (!q) return true;
        const hay = `${prod.name} ${prod.product_code} ${prod.brand} ${prod.category_name}`.toLowerCase();
        const vMatch = prod.variants.some((v) => `${v.sku_variant} ${v.size} ${v.colour}`.toLowerCase().includes(q));
        return hay.includes(q) || vMatch;
      });

      if (filtered.length === 0) {
        catalogContainer.innerHTML = '<div class="vf-empty-state">No matching clothing items found.</div>';
        return;
      }

      catalogContainer.innerHTML = filtered
        .map((prod) => {
          const variantButtons = prod.variants
            .map((v) => {
              const inCartQty = cart.has(v.id) ? cart.get(v.id).quantity : 0;
              const remaining = Math.max(0, v.stock_quantity - inCartQty);
              const disabled = remaining <= 0;
              return `
                <button
                  type="button"
                  class="vf-pos-variant-btn ${disabled ? 'is-disabled' : ''}"
                  data-add-prod="${prod.id}"
                  data-add-var="${v.id}"
                  ${disabled ? 'disabled' : ''}
                >
                  <span class="vf-mono fw-semibold">${esc(v.size)}</span>
                  <span class="vf-swatch m-0" style="background:${esc(v.colour_hex)};"></span>
                  <span>${esc(v.colour)}</span>
                  <span class="vf-mono small ${remaining <= 3 ? 'vf-status-warn' : 'text-muted'}">(${remaining})</span>
                </button>
              `;
            })
            .join('');

          return `
            <div class="vf-pos-product-item">
              <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                <div>
                  <div class="fw-semibold">${esc(prod.name)}</div>
                  <div class="small text-muted">
                    <span class="vf-mono">${esc(prod.product_code)}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span>${esc(prod.category_name)}</span>
                  </div>
                </div>
                <div class="vf-mono fw-semibold text-nowrap">${esc(fmt(prod.selling_price))}</div>
              </div>
              <div class="d-flex flex-wrap gap-2">${variantButtons}</div>
            </div>
          `;
        })
        .join('');
    }

    function updateTotals() {
      let subtotal = 0;
      cart.forEach((item) => {
        subtotal += item.unit_price * item.quantity;
      });
      subtotal = Math.round(subtotal * 100) / 100;

      const dType = discountTypeSelect ? discountTypeSelect.value : 'flat';
      const dVal = Math.max(0, parseFloat(discountValueInput ? discountValueInput.value : '0') || 0);
      let discountAmount = dType === 'percent' ? subtotal * (Math.min(100, dVal) / 100) : Math.min(subtotal, dVal);
      discountAmount = Math.round(discountAmount * 100) / 100;

      const gstRate = Math.max(0, Math.min(28, parseFloat(gstRateInput ? gstRateInput.value : '12') || 0));
      const taxable = Math.max(0, subtotal - discountAmount);
      const gstAmount = Math.round(taxable * (gstRate / 100) * 100) / 100;
      const grandTotal = Math.round((taxable + gstAmount) * 100) / 100;

      document.getElementById('vfBillSubtotal').textContent = fmt(subtotal);
      document.getElementById('vfBillDiscount').textContent = '-' + fmt(discountAmount);
      document.getElementById('vfBillGstLabel').textContent = gstRate.toFixed(2);
      document.getElementById('vfBillGst').textContent = fmt(gstAmount);
      document.getElementById('vfBillGrandTotal').textContent = fmt(grandTotal);

      if (checkoutBtn) {
        checkoutBtn.disabled = cart.size === 0;
      }
    }

    function renderCart() {
      if (!cartItemsContainer) return;

      if (cart.size === 0) {
        cartItemsContainer.innerHTML =
          '<div class="vf-empty-state py-4">Select a garment size &amp; colour on the left to start billing.</div>';
        updateTotals();
        renderCatalog();
        return;
      }

      const rowsHtml = Array.from(cart.values())
        .map((item) => {
          const lineTotal = item.unit_price * item.quantity;
          return `
            <div class="vf-pos-cart-row">
              <div class="min-w-0">
                <div class="fw-medium text-truncate">${esc(item.product_name)}</div>
                <div class="small text-muted">
                  <span class="vf-mono">${esc(item.size)}</span>
                  &middot;
                  <span class="vf-swatch" style="background:${esc(item.colour_hex)};"></span>${esc(item.colour)}
                  &middot;
                  <span class="vf-mono">${esc(fmt(item.unit_price))}</span>
                </div>
              </div>
              <div class="d-flex align-items-center gap-2 flex-shrink-0">
                <div class="vf-qty-stepper">
                  <button type="button" data-qty-dec="${item.variant_id}" aria-label="Decrease quantity">&minus;</button>
                  <span class="vf-mono">${item.quantity}</span>
                  <button type="button" data-qty-inc="${item.variant_id}" aria-label="Increase quantity">+</button>
                </div>
                <div class="vf-mono fw-medium text-end" style="min-width: 82px;">${esc(fmt(lineTotal))}</div>
                <button type="button" class="btn vf-btn-danger-outline btn-sm py-0 px-2" data-remove-var="${item.variant_id}" aria-label="Remove">&times;</button>
              </div>
            </div>
          `;
        })
        .join('');

      cartItemsContainer.innerHTML = rowsHtml;
      updateTotals();
      renderCatalog();
    }

    if (catalogContainer) {
      catalogContainer.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-add-var]');
        if (!btn) return;
        const pid = Number(btn.getAttribute('data-add-prod'));
        const vid = Number(btn.getAttribute('data-add-var'));
        const prod = catalog.find((p) => p.id === pid);
        const variant = prod ? prod.variants.find((v) => v.id === vid) : null;
        if (!prod || !variant || variant.stock_quantity <= 0) return;

        showError('');
        if (cart.has(vid)) {
          const entry = cart.get(vid);
          if (entry.quantity >= variant.stock_quantity) {
            window.VastraFlow.toast(`Only ${variant.stock_quantity} unit(s) available in stock.`);
            return;
          }
          entry.quantity += 1;
        } else {
          cart.set(vid, {
            variant_id: vid,
            product_name: prod.name,
            size: variant.size,
            colour: variant.colour,
            colour_hex: variant.colour_hex,
            sku_variant: variant.sku_variant,
            unit_price: prod.selling_price,
            max_stock: variant.stock_quantity,
            quantity: 1,
          });
        }
        renderCart();
      });
    }

    if (cartItemsContainer) {
      cartItemsContainer.addEventListener('click', (e) => {
        const decBtn = e.target.closest('[data-qty-dec]');
        const incBtn = e.target.closest('[data-qty-inc]');
        const remBtn = e.target.closest('[data-remove-var]');

        if (decBtn) {
          const vid = Number(decBtn.getAttribute('data-qty-dec'));
          const entry = cart.get(vid);
          if (!entry) return;
          if (entry.quantity <= 1) cart.delete(vid);
          else entry.quantity -= 1;
          renderCart();
        } else if (incBtn) {
          const vid = Number(incBtn.getAttribute('data-qty-inc'));
          const entry = cart.get(vid);
          if (!entry) return;
          if (entry.quantity >= entry.max_stock) {
            window.VastraFlow.toast(`Stock limit reached (${entry.max_stock} available).`);
            return;
          }
          entry.quantity += 1;
          renderCart();
        } else if (remBtn) {
          cart.delete(Number(remBtn.getAttribute('data-remove-var')));
          renderCart();
        }
      });
    }

    clearCartBtn?.addEventListener('click', () => {
      cart.clear();
      showError('');
      renderCart();
    });

    searchInput?.addEventListener('input', renderCatalog);
    catSelect?.addEventListener('change', renderCatalog);
    discountTypeSelect?.addEventListener('change', updateTotals);
    discountValueInput?.addEventListener('input', updateTotals);
    gstRateInput?.addEventListener('input', updateTotals);

    checkoutBtn?.addEventListener('click', async () => {
      if (cart.size === 0) return;
      showError('');
      checkoutBtn.disabled = true;
      checkoutBtn.textContent = 'Processing Sale...';

      const payload = {
        csrf_token: bootstrap.csrfToken,
        customer_id: customerSelect && customerSelect.value ? Number(customerSelect.value) : null,
        discount_type: discountTypeSelect ? discountTypeSelect.value : 'flat',
        discount_value: parseFloat(discountValueInput ? discountValueInput.value : '0') || 0,
        gst_rate: parseFloat(gstRateInput ? gstRateInput.value : String(bootstrap.defaultGstRate)) || 0,
        payment_method: paymentSelect ? paymentSelect.value : 'UPI',
        items: Array.from(cart.values()).map((item) => ({
          variant_id: item.variant_id,
          quantity: item.quantity,
        })),
      };

      try {
        const res = await fetch(bootstrap.checkoutUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': bootstrap.csrfToken,
          },
          body: JSON.stringify(payload),
        });
        const result = await res.json();
        if (!res.ok || !result.ok) {
          showError(result.error || 'Checkout failed. Please check stock and try again.');
          checkoutBtn.disabled = false;
          checkoutBtn.textContent = 'Complete Sale & Print Invoice';
          return;
        }
        window.location.href = result.invoice_url;
      } catch (err) {
        showError('Network error while completing sale. Ensure XAMPP Apache & MySQL are running.');
        checkoutBtn.disabled = false;
        checkoutBtn.textContent = 'Complete Sale & Print Invoice';
      }
    });

    renderCart();
  });
})(window, document);
