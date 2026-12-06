/**
 * ============================================================================
 * VastraFlow – Module 8: Returns & Size Exchanges Form Interactions
 * File: assets/js/returns.js
 * ============================================================================
 */

(function (window, document) {
  'use strict';

  function initReturnForm() {
    const form = document.getElementById('vfReturnForm');
    if (!form) return;

    const fmt = window.VastraFlow ? window.VastraFlow.formatINR : (v) => '₹' + Number(v || 0).toFixed(2);
    const labelEl = document.getElementById('vfRetSummaryLabel');
    const amountEl = document.getElementById('vfRetSummaryAmount');

    function getSelectedType() {
      const checked = form.querySelector('input[name="return_type"]:checked');
      return checked ? checked.value : 'Return';
    }

    function syncTypeUI() {
      const type = getSelectedType();
      form.querySelectorAll('[data-return-type-btn]').forEach((lbl) => {
        lbl.classList.toggle('is-active', lbl.getAttribute('data-return-type-btn') === type);
      });
      form.querySelectorAll('.vf-exchange-col').forEach((el) => {
        el.classList.toggle('d-none', type !== 'Exchange');
      });
      if (labelEl) {
        labelEl.textContent = type === 'Exchange' ? 'Net Exchange Difference' : 'Estimated Refund (INR)';
      }
      recalculate();
    }

    function recalculate() {
      const type = getSelectedType();
      let total = 0;

      form.querySelectorAll('.vf-return-row').forEach((tr) => {
        const qty = Math.max(0, parseInt(tr.querySelector('.vf-ret-qty')?.value, 10) || 0);
        if (qty <= 0) return;

        const origNet = parseFloat(tr.getAttribute('data-net-unit') || '0') || 0;
        if (type === 'Return') {
          total = Math.round((total + origNet * qty) * 100) / 100;
        } else {
          const exchSelect = tr.querySelector('.vf-ret-exch');
          const opt = exchSelect ? exchSelect.options[exchSelect.selectedIndex] : null;
          const replNet = opt ? parseFloat(opt.getAttribute('data-repl-net') || '0') || 0 : 0;
          if (replNet > 0) {
            total = Math.round((total + (replNet - origNet) * qty) * 100) / 100;
          }
        }
      });

      if (amountEl) {
        if (type === 'Exchange' && total === 0) {
          amountEl.textContent = '₹0.00 (Even Swap)';
        } else {
          amountEl.textContent = (total > 0 && type === 'Exchange' ? '+' : '') + fmt(total);
        }
      }
    }

    form.querySelectorAll('input[name="return_type"]').forEach((r) => {
      r.addEventListener('change', syncTypeUI);
    });
    form.querySelectorAll('.vf-ret-qty, .vf-ret-exch').forEach((el) => {
      el.addEventListener('input', recalculate);
      el.addEventListener('change', recalculate);
    });

    syncTypeUI();
  }

  document.addEventListener('DOMContentLoaded', initReturnForm);
})(window, document);
