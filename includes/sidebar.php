<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: includes/sidebar.php
 * Purpose: Dark navy blue fixed navigation sidebar covering all 10 modules.
 * ============================================================================
 */

declare(strict_types=1);

$navGroups = [
    'Operations' => [
        ['key' => 'dashboard', 'label' => 'Dashboard',           'href' => '/modules/dashboard/index.php',  'icon' => '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'],
        ['key' => 'pos',       'label' => 'Billing & POS',       'href' => '/modules/pos/index.php',        'icon' => '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8"/><path d="M8 11h8"/><path d="M8 15h5"/>'],
        ['key' => 'inventory', 'label' => 'Inventory',           'href' => '/modules/inventory/index.php',  'icon' => '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23Z"/>'],
        ['key' => 'purchases', 'label' => 'Purchases',           'href' => '/modules/purchases/index.php',  'icon' => '<path d="M12 3v12"/><path d="m8 11 4 4 4-4"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>'],
        ['key' => 'returns',   'label' => 'Returns & Exchanges', 'href' => '/modules/returns/index.php',    'icon' => '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>'],
    ],
    'Directory' => [
        ['key' => 'customers', 'label' => 'Customers',           'href' => '/modules/customers/index.php',  'icon' => '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'],
        ['key' => 'suppliers', 'label' => 'Suppliers',           'href' => '/modules/suppliers/index.php',  'icon' => '<path d="M10 17h4V5H2v12h3"/><path d="M20 17h2v-3.34a4 4 0 0 0-1.17-2.83L19 9h-5"/><circle cx="7.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>'],
    ],
    'Insights & System' => [
        ['key' => 'reports',   'label' => 'Business Reports',    'href' => '/modules/reports/index.php',    'icon' => '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>'],
        ['key' => 'settings',  'label' => 'Settings',            'href' => '/modules/settings/index.php',   'icon' => '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>'],
    ],
];
?>
<aside class="vf-sidebar" id="vfSidebar" aria-label="Primary navigation">
  <div class="vf-sidebar-brand">
    <a href="<?= e(app_url('/modules/dashboard/index.php')) ?>" class="vf-brand-link">
      <span class="vf-brand-mark" aria-hidden="true">ST</span>
      <span class="vf-brand-name">StoreTrack</span>
    </a>
    <button type="button" class="vf-sidebar-close d-lg-none" id="vfSidebarClose" aria-label="Close navigation">
      &times;
    </button>
  </div>

  <nav class="vf-sidebar-nav">
    <?php foreach ($navGroups as $groupLabel => $items): ?>
      <div class="vf-nav-group">
        <div class="vf-nav-group-label"><?= e($groupLabel) ?></div>
        <ul class="vf-nav-list">
          <?php foreach ($items as $item): ?>
            <?php $isActive = ($activePage === $item['key']); ?>
            <li>
              <a
                href="<?= e(app_url($item['href'])) ?>"
                class="vf-nav-link <?= $isActive ? 'is-active' : '' ?>"
                <?= $isActive ? 'aria-current="page"' : '' ?>
              >
                <svg class="vf-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <?= $item['icon'] ?>
                </svg>
                <span><?= e($item['label']) ?></span>
              </a>
            </li>
          <?php endforeach; ?>
        </ul>
      </div>
    <?php endforeach; ?>
  </nav>

  <div class="vf-sidebar-footer">
    <form method="POST" action="<?= e(app_url('/auth/logout.php')) ?>" class="m-0">
      <?= csrf_field() ?>
      <button type="submit" class="vf-nav-link vf-logout-link">
        <svg class="vf-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
          <polyline points="16 17 21 12 16 7"/>
          <line x1="21" y1="12" x2="9" y2="12"/>
        </svg>
        <span>Sign Out</span>
      </button>
    </form>
  </div>
</aside>
