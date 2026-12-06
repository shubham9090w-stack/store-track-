<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: includes/topbar.php
 * Purpose: Single-row contextual header with breadcrumb, quick POS action,
 *          and signed-in administrator details.
 * ============================================================================
 */

declare(strict_types=1);

$admin = current_admin();
$shop  = get_shop_settings();
?>
<header class="vf-topbar">
  <div class="vf-topbar-left">
    <button type="button" class="vf-menu-toggle d-lg-none" id="vfSidebarOpen" aria-label="Open navigation">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <line x1="3" y1="6" x2="21" y2="6"/>
        <line x1="3" y1="12" x2="21" y2="12"/>
        <line x1="3" y1="18" x2="21" y2="18"/>
      </svg>
    </button>
    <div class="vf-breadcrumb">
      <span class="vf-breadcrumb-root"><?= e((string) $shop['shop_name']) ?></span>
      <span class="vf-breadcrumb-sep" aria-hidden="true">/</span>
      <h1 class="vf-breadcrumb-current"><?= e($pageTitle) ?></h1>
    </div>
  </div>

  <div class="vf-topbar-right">
    <?php if (($activePage ?? '') !== 'pos'): ?>
      <a href="<?= e(app_url('/modules/pos/index.php')) ?>" class="btn vf-btn-primary btn-sm">
        New Sale (POS)
      </a>
    <?php endif; ?>
    <div class="vf-admin-meta">
      <span class="vf-admin-name"><?= e($admin['full_name']) ?></span>
      <span class="vf-meta-sep" aria-hidden="true">&middot;</span>
      <span class="vf-admin-role"><?= e($admin['role']) ?></span>
    </div>
  </div>
</header>
