/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: assets/js/main.js
 * Purpose: Core Vanilla JavaScript utilities shared across all PHP modules
 *          and the interactive preview (mobile sidebar, INR formatter,
 *          safe HTML escaping, and toast notifications).
 * ============================================================================
 */

(function (window, document) {
  'use strict';

  const VastraFlow = {
    /**
     * Formats any numeric amount into Indian Rupee numbering (e.g., ₹1,24,500.00).
     */
    formatINR(amount, withSymbol = true) {
      const value = Number(amount) || 0;
      const formatted = new Intl.NumberFormat('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(Math.abs(value));
      const sign = value < 0 ? '-' : '';
      return sign + (withSymbol ? '₹' : '') + formatted;
    },

    /**
     * Escapes text safely before injecting into DOM templates (prevents XSS).
     */
    escapeHTML(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    /**
     * Displays a concise bottom-right toast notification.
     * Supports toast(msg), toast(msg, 'danger'|'warning'|'success'), or toast(msg, durationMs).
     */
    toast(message, typeOrDuration = 'info', durationMs = 3400) {
      const container = document.getElementById('vfToastContainer');
      if (!container) return;

      let type = 'info';
      let timeout = Number(durationMs) || 3400;
      if (typeof typeOrDuration === 'number' && !Number.isNaN(typeOrDuration)) {
        timeout = typeOrDuration;
      } else if (typeof typeOrDuration === 'string') {
        type = typeOrDuration;
      }

      const el = document.createElement('div');
      el.className = 'vf-toast' + (type !== 'info' ? ' vf-toast-' + type : '');
      el.textContent = message;
      container.appendChild(el);

      window.setTimeout(() => {
        el.style.opacity = '0';
        el.style.transition = 'opacity 180ms ease';
        window.setTimeout(() => el.remove(), 200);
      }, timeout);
    },

    /**
     * Initializes responsive mobile/tablet sidebar drawer interactions.
     */
    initSidebar() {
      const sidebar = document.getElementById('vfSidebar');
      const backdrop = document.getElementById('vfSidebarBackdrop');
      const openBtn = document.getElementById('vfSidebarOpen');
      const closeBtn = document.getElementById('vfSidebarClose');

      if (!sidebar || !backdrop) return;

      const openDrawer = () => {
        sidebar.classList.add('is-open');
        backdrop.classList.add('is-open');
      };

      const closeDrawer = () => {
        sidebar.classList.remove('is-open');
        backdrop.classList.remove('is-open');
      };

      if (openBtn) openBtn.addEventListener('click', openDrawer);
      if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
      backdrop.addEventListener('click', closeDrawer);

      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') closeDrawer();
      });

      this.closeSidebar = closeDrawer;
    },

    /**
     * Replaces browser confirm() dialogs with a Bootstrap 5 confirmation modal
     * for any form carrying a data-confirm-message attribute.
     */
    initConfirmForms() {
      const modalEl = document.getElementById('vfConfirmModal');
      const titleEl = document.getElementById('vfConfirmModalTitle');
      const bodyEl = document.getElementById('vfConfirmModalBody');
      const proceedBtn = document.getElementById('vfConfirmModalProceed');
      if (!modalEl || !proceedBtn || !window.bootstrap) return;

      let pendingForm = null;
      const modal = window.bootstrap.Modal.getOrCreateInstance(modalEl);

      document.addEventListener('submit', (event) => {
        const form = event.target;
        if (!(form instanceof HTMLFormElement)) return;
        const message = form.getAttribute('data-confirm-message');
        if (!message || form.dataset.vfConfirmed === '1') return;

        event.preventDefault();
        pendingForm = form;
        if (titleEl) {
          titleEl.textContent = form.getAttribute('data-confirm-title') || 'Confirm Action';
        }
        if (bodyEl) {
          bodyEl.textContent = message;
        }
        modal.show();
      });

      proceedBtn.addEventListener('click', () => {
        if (!pendingForm) return;
        const formToSubmit = pendingForm;
        pendingForm = null;
        formToSubmit.dataset.vfConfirmed = '1';
        modal.hide();
        formToSubmit.submit();
      });

      modalEl.addEventListener('hidden.bs.modal', () => {
        pendingForm = null;
      });
    },
  };

  document.addEventListener('DOMContentLoaded', () => {
    VastraFlow.initSidebar();
    VastraFlow.initConfirmForms();
  });

  window.VastraFlow = VastraFlow;
})(window, document);
