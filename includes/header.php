<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: includes/header.php
 * Purpose: Shared HTML5 <head> and application shell opening markup.
 *
 * Expected page variables before requiring this file:
 *   $pageTitle  (string) – Browser title & breadcrumb label
 *   $activePage (string) – Active sidebar navigation key
 * ============================================================================
 */

declare(strict_types=1);

$shopSettings = get_shop_settings();
$pageTitle    = $pageTitle ?? 'Dashboard';
$activePage   = $activePage ?? 'dashboard';
$flashMessage = get_flash();
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title><?= e($pageTitle) ?> — <?= e((string) $shopSettings['shop_name']) ?></title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%230D9488'/%3E%3Ctext x='16' y='21' font-family='sans-serif' font-size='14' font-weight='700' fill='%23fff' text-anchor='middle'%3EST%3C/text%3E%3C/svg%3E">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@600;700&display=swap" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link rel="stylesheet" href="<?= e(app_url('/assets/css/style.css')) ?>">
</head>
<body class="vf-body">
  <div class="vf-shell">
    <div class="vf-sidebar-backdrop" id="vfSidebarBackdrop" aria-hidden="true"></div>
    <?php require __DIR__ . '/sidebar.php'; ?>
    <div class="vf-main-wrapper">
      <?php require __DIR__ . '/topbar.php'; ?>
      <main class="vf-content" id="vfMainContent">
        <?php if ($flashMessage !== null): ?>
          <div class="alert vf-alert vf-alert-<?= e($flashMessage['type']) ?> alert-dismissible fade show mb-4" role="alert">
            <span><?= e($flashMessage['message']) ?></span>
            <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
          </div>
        <?php endif; ?>
