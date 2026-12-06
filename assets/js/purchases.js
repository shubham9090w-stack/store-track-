/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: assets/js/purchases.js
 * Module 7: Dynamic Purchase Line-Item Rows & Live Procurement Cost Engine
 * ============================================================================
 */

(function (window, document) {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const tbody = document.getElementById('vfPoRowsBody');
    const addBtn = document.getElementById('vfAddPoRowBtn');
    const taxInput = document.getElementById('tax_rate');

    if (!tbody || !addBtn) return;

    const fmt = window.VastraFlow ? window.VastraFlow.formatINR : (n) => '₹' + Number(n).toFixed(2);
    const templateRowHtml = tbody.querySelector('.vf-po-row')?.outerHTML || '';

    function recalcTotals() {
      let subtotal = 0;
      tbody.querySelectorAll('.vf-po-row').forEach((row) => {
        const qty = Math.max(0, parseInt(row.querySelector('.vf-po-qty')?.value || '0', 10) || 0);
        const cost = Math.max(0, parseFloat(row.querySelector('.vf-po-cost')?.value || '0') || 0);
        const line = Math.round(qty * cost * 100) / 100;
        subtotal = Math.round((subtotal + line) * 100) / 100;
        const cell = row.querySelector('.vf-po-line-total');
        if (cell) cell.textContent = fmt(line);
      });

      const taxRate = Math.max(0, Math.min(28, parseFloat(taxInput?.value || '0') || 0));
      const taxAmount = Math.round(subtotal * (taxRate / 100) * 100) / 100;
      const grand = Math.round((subtotal + taxAmount) * 100) / 100;

      const subEl = document.getElementById('vfPoSubtotal');
      const taxLbl = document.getElementById('vfPoTaxLabel');
      const taxEl = document.getElementById('vfPoTax');
      const grandEl = document.getElementById('vfPoGrandTotal');

      if (subEl) subEl.textContent = fmt(subtotal);
      if (taxLbl) taxLbl.textContent = taxRate.toFixed(2);
      if (taxEl) taxEl.textContent = fmt(taxAmount);
      if (grandEl) grandEl.textContent = fmt(grand);
    }

    addBtn.addEventListener('click', () => {
      if (!templateRowHtml) return;
      tbody.insertAdjacentHTML('beforeend', templateRowHtml);
      const last = tbody.lastElementChild;
      if (last) {
        const sel = last.querySelector('.vf-po-variant-select');
        const cost = last.querySelector('.vf-po-cost');
        const qty = last.querySelector('.vf-po-qty');
        if (sel) sel.value = '';
        if (cost) cost.value = '0.00';
        if (qty) qty.value = '10';
      }
      recalcTotals();
    });

    tbody.addEventListener('change', (e) => {
      const sel = e.target.closest('.vf-po-variant-select');
      if (sel) {
        const opt = sel.options[sel.selectedIndex];
        const defaultCost = opt ? opt.getAttribute('data-cost') : '';
        const costInput = sel.closest('.vf-po-row')?.querySelector('.vf-po-cost');
        if (costInput && defaultCost) {
          costInput.value = defaultCost;
        }
        recalcTotals();
      }
    });

    tbody.addEventListener('input', (e) => {
      if (e.target.matches('.vf-po-qty, .vf-po-cost')) {
        recalcTotals();
      }
    });

    tbody.addEventListener('click', (e) => {
      const remBtn = e.target.closest('.vf-remove-po-row');
      if (!remBtn) return;
      if (tbody.querySelectorAll('.vf-po-row').length <= 1) {
        if (window.VastraFlow) window.VastraFlow.toast('At least one purchase item row is required.');
        return;
      }
      remBtn.closest('.vf-po-row').remove();
      recalcTotals();
    });

    if (taxInput) taxInput.addEventListener('input', recalcTotals);
    recalcTotals();
  });
})(window, document);
