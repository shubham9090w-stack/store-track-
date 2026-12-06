/**
 * ============================================================================
 * VastraFlow – Interactive Preview Module 10: Shop & Admin Settings
 * File: assets/js/preview-settings.js
 * Mirrors:
 *   - modules/settings/index.php
 * ============================================================================
 */

(function (window) {
  'use strict';

  function render(container, db, previewAuth, onMutate, onMetaUpdated) {
    if (!container) return;

    const esc = window.VastraFlow.escapeHTML;
    if (!Array.isArray(db.shop_settings) || db.shop_settings.length === 0) {
      db.shop_settings = [{ id: 1, shop_name: 'StoreTrack Apparel', default_gst_rate: 12, invoice_prefix: 'ST' }];
    }
    const shop = db.shop_settings[0];
    const admin = (previewAuth && previewAuth.admin) || db.admins[0] || {};
    const todayCompact = new Date().toISOString().slice(0, 10).replace(/-/g, '');

    container.innerHTML = `
      <div class="vf-page-header">
        <div>
          <h2 class="vf-page-title">Shop &amp; Admin Settings</h2>
          <p class="vf-page-subtitle">
            Manage store contact details, configurable GST tax rate, invoice formatting, and administrator security.
          </p>
        </div>
      </div>

      <div class="row g-4">
        <div class="col-lg-7">
          <section class="vf-card">
            <div class="vf-card-header">
              <div>
                <h3 class="vf-card-title">Store Profile &amp; GST Invoice Configuration</h3>
                <div class="small text-muted">Printed on every POS tax invoice and applied automatically in Billing &amp; POS</div>
              </div>
            </div>
            <div class="vf-card-body">
              <form id="vfPreviewShopForm">
                <div class="row g-3">
                  <div class="col-md-7">
                    <label for="vfSetShopName" class="form-label">Shop Name *</label>
                    <input type="text" class="form-control" id="vfSetShopName" value="${esc(shop.shop_name || '')}" required>
                  </div>
                  <div class="col-md-5">
                    <label for="vfSetGstin" class="form-label">Shop GSTIN</label>
                    <input type="text" class="form-control vf-mono" id="vfSetGstin" value="${esc(shop.gstin || '')}" maxlength="20">
                  </div>
                  <div class="col-12">
                    <label for="vfSetTagline" class="form-label">Store Tagline</label>
                    <input type="text" class="form-control" id="vfSetTagline" value="${esc(shop.tagline || '')}">
                  </div>
                  <div class="col-12">
                    <label for="vfSetAddress" class="form-label">Street Address *</label>
                    <input type="text" class="form-control" id="vfSetAddress" value="${esc(shop.address || '')}" required>
                  </div>
                  <div class="col-md-4">
                    <label for="vfSetCity" class="form-label">City *</label>
                    <input type="text" class="form-control" id="vfSetCity" value="${esc(shop.city || '')}" required>
                  </div>
                  <div class="col-md-4">
                    <label for="vfSetState" class="form-label">State *</label>
                    <input type="text" class="form-control" id="vfSetState" value="${esc(shop.state || '')}" required>
                  </div>
                  <div class="col-md-4">
                    <label for="vfSetPincode" class="form-label">Pincode *</label>
                    <input type="text" class="form-control vf-mono" id="vfSetPincode" value="${esc(shop.pincode || '')}" required>
                  </div>
                  <div class="col-md-6">
                    <label for="vfSetPhone" class="form-label">Contact Phone *</label>
                    <input type="text" class="form-control vf-mono" id="vfSetPhone" value="${esc(shop.phone || '')}" required>
                  </div>
                  <div class="col-md-6">
                    <label for="vfSetEmail" class="form-label">Billing Email *</label>
                    <input type="email" class="form-control" id="vfSetEmail" value="${esc(shop.email || '')}" required>
                  </div>

                  <div class="col-12 pt-2 border-top">
                    <div class="small fw-semibold text-uppercase text-muted mb-2">Invoice &amp; Tax Settings</div>
                  </div>
                  <div class="col-md-6">
                    <label for="vfSetGstRate" class="form-label">Default GST Rate (%) *</label>
                    <input type="number" step="0.5" min="0" max="28" class="form-control vf-mono text-end" id="vfSetGstRate" value="${Number(shop.default_gst_rate ?? 12).toFixed(2)}" required>
                    <div class="form-text">Apparel GST slab (0–28% supported). Syncs live to POS &amp; Dashboard.</div>
                  </div>
                  <div class="col-md-6">
                    <label for="vfSetPrefix" class="form-label">Invoice Number Prefix *</label>
                    <input type="text" class="form-control vf-mono" id="vfSetPrefix" value="${esc(shop.invoice_prefix || 'ST')}" maxlength="10" required>
                    <div class="form-text">Preview: <span class="vf-mono" id="vfPrefixSample">${esc(shop.invoice_prefix || 'ST')}-${todayCompact}-0001</span></div>
                  </div>
                  <div class="col-12">
                    <label for="vfSetFooter" class="form-label">Invoice Footer / Return Policy Note</label>
                    <textarea class="form-control" id="vfSetFooter" rows="2">${esc(shop.receipt_footer || '')}</textarea>
                  </div>
                </div>

                <div class="mt-4 d-flex justify-content-end">
                  <button type="submit" class="btn vf-btn-primary">Save Shop &amp; Invoice Settings</button>
                </div>
              </form>
            </div>
          </section>
        </div>

        <div class="col-lg-5 d-flex flex-column gap-4">
          <section class="vf-card">
            <div class="vf-card-header">
              <div>
                <h3 class="vf-card-title">Administrator Profile</h3>
                <div class="small text-muted">Role: <span class="fw-medium text-dark">${esc(admin.role || 'Owner')}</span></div>
              </div>
            </div>
            <div class="vf-card-body">
              <form id="vfPreviewProfileForm">
                <div class="mb-3">
                  <label for="vfSetAdminName" class="form-label">Full Name *</label>
                  <input type="text" class="form-control" id="vfSetAdminName" value="${esc(admin.full_name || '')}" required>
                </div>
                <div class="mb-3">
                  <label for="vfSetAdminEmail" class="form-label">Login Email *</label>
                  <input type="email" class="form-control" id="vfSetAdminEmail" value="${esc(admin.email || '')}" required>
                </div>
                <div class="mb-3">
                  <label for="vfSetAdminPhone" class="form-label">Mobile Number</label>
                  <input type="text" class="form-control vf-mono" id="vfSetAdminPhone" value="${esc(admin.phone || '')}">
                </div>
                <button type="submit" class="btn vf-btn-secondary w-100">Update Admin Profile</button>
              </form>
            </div>
          </section>

          <section class="vf-card">
            <div class="vf-card-header">
              <div>
                <h3 class="vf-card-title">Change Password</h3>
                <div class="small text-muted">Mirrors PHP <span class="vf-mono">password_verify()</span> &amp; <span class="vf-mono">PASSWORD_BCRYPT</span></div>
              </div>
            </div>
            <div class="vf-card-body">
              <form id="vfPreviewPwdForm">
                <div class="mb-3">
                  <label for="vfSetCurPwd" class="form-label">Current Password *</label>
                  <input type="password" class="form-control" id="vfSetCurPwd" autocomplete="current-password" required>
                </div>
                <div class="mb-3">
                  <label for="vfSetNewPwd" class="form-label">New Password *</label>
                  <input type="password" class="form-control" id="vfSetNewPwd" minlength="8" autocomplete="new-password" required>
                  <div class="form-text">Minimum 8 characters. Current demo password: <span class="vf-mono">${esc((previewAuth && previewAuth.demoPassword) || 'password')}</span></div>
                </div>
                <div class="mb-3">
                  <label for="vfSetConfPwd" class="form-label">Confirm New Password *</label>
                  <input type="password" class="form-control" id="vfSetConfPwd" minlength="8" autocomplete="new-password" required>
                </div>
                <button type="submit" class="btn vf-btn-primary w-100">Change Password</button>
              </form>
            </div>
          </section>
        </div>
      </div>
    `;

    // Live invoice prefix sample preview
    const prefixInput = document.getElementById('vfSetPrefix');
    const prefixSample = document.getElementById('vfPrefixSample');
    prefixInput?.addEventListener('input', () => {
      const cleaned = prefixInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'ST';
      if (prefixSample) prefixSample.textContent = `${cleaned}-${todayCompact}-0001`;
    });

    // Save shop & invoice config
    document.getElementById('vfPreviewShopForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const shopName = (document.getElementById('vfSetShopName')?.value || '').trim();
      const gstRate = Number(document.getElementById('vfSetGstRate')?.value);
      const prefix = (document.getElementById('vfSetPrefix')?.value || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 10);

      const address = (document.getElementById('vfSetAddress')?.value || '').trim();
      const city = (document.getElementById('vfSetCity')?.value || '').trim();
      const state = (document.getElementById('vfSetState')?.value || '').trim();
      const pincode = (document.getElementById('vfSetPincode')?.value || '').trim();
      const phone = (document.getElementById('vfSetPhone')?.value || '').trim();
      const email = (document.getElementById('vfSetEmail')?.value || '').trim();

      if (!shopName || !address || !city || !state || !pincode || !phone || !email.includes('@')) {
        window.VastraFlow.toast('Shop name, address, city, state, pincode, phone, and valid email are required.', 'danger');
        return;
      }
      if (Number.isNaN(gstRate) || gstRate < 0 || gstRate > 28) {
        window.VastraFlow.toast('GST rate must be between 0% and 28%.', 'danger');
        return;
      }
      if (!prefix) {
        window.VastraFlow.toast('Invoice prefix must contain at least 1 letter or number.', 'danger');
        return;
      }

      shop.shop_name = shopName;
      shop.gstin = (document.getElementById('vfSetGstin')?.value || '').trim().toUpperCase();
      shop.tagline = (document.getElementById('vfSetTagline')?.value || '').trim();
      shop.address = address;
      shop.city = city;
      shop.state = state;
      shop.pincode = pincode;
      shop.phone = phone;
      shop.email = email;
      shop.default_gst_rate = Math.round(gstRate * 100) / 100;
      shop.invoice_prefix = prefix;
      shop.receipt_footer = (document.getElementById('vfSetFooter')?.value || '').trim();

      onMutate();
      if (window.VastraFlowPreviewPOS && window.VastraFlowPreviewPOS.resetGstToDefault) {
        window.VastraFlowPreviewPOS.resetGstToDefault();
      }
      if (onMetaUpdated) onMetaUpdated();
      window.VastraFlow.toast(`Shop settings saved (GST ${shop.default_gst_rate.toFixed(2)}%, prefix ${shop.invoice_prefix}).`);
      render(container, db, previewAuth, onMutate, onMetaUpdated);
    });

    // Save admin profile
    document.getElementById('vfPreviewProfileForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fullName = (document.getElementById('vfSetAdminName')?.value || '').trim();
      const email = (document.getElementById('vfSetAdminEmail')?.value || '').trim().toLowerCase();
      const phone = (document.getElementById('vfSetAdminPhone')?.value || '').trim();

      if (fullName.length < 2 || !email.includes('@')) {
        window.VastraFlow.toast('Enter a valid administrator name and email.', 'danger');
        return;
      }

      admin.full_name = fullName;
      admin.email = email;
      admin.phone = phone;
      const dbAdmin = db.admins.find((a) => a.id === admin.id);
      if (dbAdmin) {
        dbAdmin.full_name = fullName;
        dbAdmin.email = email;
        dbAdmin.phone = phone;
      }
      onMutate();
      if (onMetaUpdated) onMetaUpdated();
      window.VastraFlow.toast('Administrator profile updated.');
    });

    // Change password
    document.getElementById('vfPreviewPwdForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const cur = document.getElementById('vfSetCurPwd')?.value || '';
      const next = document.getElementById('vfSetNewPwd')?.value || '';
      const conf = document.getElementById('vfSetConfPwd')?.value || '';

      const expectedPwd = (previewAuth && previewAuth.demoPassword) || 'password';
      if (cur !== expectedPwd) {
        window.VastraFlow.toast('Current password does not match.', 'danger');
        return;
      }
      if (next.length < 8) {
        window.VastraFlow.toast('New password must be at least 8 characters.', 'danger');
        return;
      }
      if (next !== conf) {
        window.VastraFlow.toast('New password and confirmation do not match.', 'danger');
        return;
      }
      if (next === cur) {
        window.VastraFlow.toast('New password must differ from current password.', 'danger');
        return;
      }

      if (previewAuth) previewAuth.demoPassword = next;
      window.VastraFlow.toast('Password updated securely in session. Sign Out to test login with the new password.');
      render(container, db, previewAuth, onMutate, onMetaUpdated);
    });
  }

  window.VastraFlowPreviewSettings = { render };
})(window);
