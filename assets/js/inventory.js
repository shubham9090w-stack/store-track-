/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: assets/js/inventory.js
 * Module 3: Dynamic Size/Colour Variant Matrix & Live Margin Calculator
 * ============================================================================
 */

(function (window, document) {
  'use strict';

  function updateMarginPreview() {
    const buyEl = document.getElementById('purchase_price');
    const sellEl = document.getElementById('selling_price');
    const previewEl = document.getElementById('vfMarginPreview');
    if (!buyEl || !sellEl || !previewEl) return;

    const buy = parseFloat(buyEl.value) || 0;
    const sell = parseFloat(sellEl.value) || 0;
    const margin = sell - buy;
    const pct = sell > 0 ? ((margin / sell) * 100).toFixed(1) : '0.0';
    const cls = margin >= 0 ? 'vf-status-ok' : 'vf-status-danger';
    const formatted = window.VastraFlow ? window.VastraFlow.formatINR(margin) : '₹' + margin.toFixed(2);

    previewEl.innerHTML =
      'Estimated unit margin: <span class="vf-mono ' +
      cls +
      '">' +
      formatted +
      ' (' +
      pct +
      '%)</span>';
  }

  function createVariantRowHtml() {
    return `
      <tr class="vf-variant-row">
        <td>
          <input type="hidden" name="variant_id[]" value="0">
          <select class="form-select form-select-sm vf-mono" name="variant_size[]" required>
            <option value="S">S</option>
            <option value="M" selected>M</option>
            <option value="L">L</option>
            <option value="XL">XL</option>
            <option value="XXL">XXL</option>
          </select>
        </td>
        <td>
          <input type="text" class="form-control form-control-sm" name="variant_colour[]" placeholder="e.g., Olive Green" required>
        </td>
        <td>
          <input type="color" class="form-control form-control-color form-control-sm w-100" name="variant_hex[]" value="#0D9488">
        </td>
        <td>
          <input type="number" min="0" class="form-control form-control-sm text-end vf-mono" name="variant_stock[]" value="10" required>
        </td>
        <td>
          <input type="number" min="0" class="form-control form-control-sm text-end vf-mono" name="variant_threshold[]" value="5" required>
        </td>
        <td class="text-end">
          <button type="button" class="btn vf-btn-danger-outline btn-sm py-1 px-2 vf-remove-variant-btn" title="Remove row">&times;</button>
        </td>
      </tr>
    `;
  }

  document.addEventListener('DOMContentLoaded', () => {
    const addBtn = document.getElementById('vfAddVariantRowBtn');
    const tbody = document.getElementById('vfVariantRowsBody');

    if (addBtn && tbody) {
      addBtn.addEventListener('click', () => {
        tbody.insertAdjacentHTML('beforeend', createVariantRowHtml());
      });

      tbody.addEventListener('click', (e) => {
        const removeBtn = e.target.closest('.vf-remove-variant-btn');
        if (!removeBtn) return;
        const rows = tbody.querySelectorAll('.vf-variant-row');
        if (rows.length <= 1) {
          if (window.VastraFlow) {
            window.VastraFlow.toast('At least one size and colour variant is required.');
          }
          return;
        }
        removeBtn.closest('.vf-variant-row').remove();
      });
    }

    const buyEl = document.getElementById('purchase_price');
    const sellEl = document.getElementById('selling_price');
    if (buyEl && sellEl) {
      buyEl.addEventListener('input', updateMarginPreview);
      sellEl.addEventListener('input', updateMarginPreview);
      updateMarginPreview();
    }
  });
})(window, document);
