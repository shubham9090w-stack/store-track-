<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/settings/index.php
 * Module 10: Shop Profile, Invoice/GST Configuration, Admin Profile & Password
 * ============================================================================
 *
 * BCA Academic Explanation — Multi-Action Settings Controller:
 * ------------------------------------------------------------
 * This page handles three independent POST actions (`save_shop`,
 * `save_profile`, `change_password`), each protected by:
 *   1. `includes/auth_check.php` (active session + DB account check)
 *   2. `verify_csrf()` (prevents cross-site request forgery)
 *   3. Server-side validation + named PDO prepared statements
 *   4. `password_verify()` & `password_hash(..., PASSWORD_BCRYPT)` +
 *      `session_regenerate_id(true)` on password rotation.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$pdo          = get_db();
$sessionAdmin = current_admin();
$errors       = [];

// Load current admin record from MySQL
$adminStmt = $pdo->prepare(
    'SELECT id, full_name, email, role, phone, password_hash, last_login_at
     FROM admins
     WHERE id = :id
     LIMIT 1'
);
$adminStmt->execute([':id' => $sessionAdmin['id']]);
$adminRow = $adminStmt->fetch();

if (!$adminRow) {
    redirect('/auth/login.php');
}

$shopRow = get_shop_settings();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verify_csrf((string) ($_POST['csrf_token'] ?? ''))) {
        $errors[] = 'Security token mismatch. Please refresh and try again.';
    } else {
        $action = (string) ($_POST['action'] ?? '');

        // --------------------------------------------------------------------
        // Action 1: Update Shop Details & Invoice/GST Configuration
        // --------------------------------------------------------------------
        if ($action === 'save_shop') {
            $shopName      = trim((string) ($_POST['shop_name'] ?? ''));
            $tagline       = trim((string) ($_POST['tagline'] ?? ''));
            $address       = trim((string) ($_POST['address'] ?? ''));
            $city          = trim((string) ($_POST['city'] ?? ''));
            $state         = trim((string) ($_POST['state'] ?? ''));
            $pincode       = trim((string) ($_POST['pincode'] ?? ''));
            $phone         = trim((string) ($_POST['phone'] ?? ''));
            $email         = trim((string) ($_POST['email'] ?? ''));
            $gstin         = strtoupper(trim((string) ($_POST['gstin'] ?? '')));
            $gstRate       = (float) ($_POST['default_gst_rate'] ?? 12.0);
            $invoicePrefix = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', trim((string) ($_POST['invoice_prefix'] ?? 'ST'))) ?? 'ST');
            $receiptFooter = trim((string) ($_POST['receipt_footer'] ?? ''));

            if ($shopName === '' || $address === '' || $city === '' || $state === '' || $pincode === '' || $phone === '') {
                $errors[] = 'Shop name, full address, city, state, pincode, and phone are required.';
            }
            if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $errors[] = 'Please provide a valid shop billing email address.';
            }
            if ($gstRate < 0.0 || $gstRate > 28.0) {
                $errors[] = 'Default GST rate must be between 0% and 28%.';
            }
            if ($invoicePrefix === '' || strlen($invoicePrefix) > 10) {
                $errors[] = 'Invoice prefix must be 1 to 10 alphanumeric characters (e.g., ST).';
            }

            if (empty($errors)) {
                $updShop = $pdo->prepare(
                    'UPDATE shop_settings
                     SET shop_name = :shop_name,
                         tagline = :tagline,
                         address = :address,
                         city = :city,
                         state = :state,
                         pincode = :pincode,
                         phone = :phone,
                         email = :email,
                         gstin = :gstin,
                         default_gst_rate = :gst_rate,
                         invoice_prefix = :prefix,
                         receipt_footer = :footer
                     WHERE id = 1'
                );
                $updShop->execute([
                    ':shop_name' => $shopName,
                    ':tagline'   => $tagline !== '' ? $tagline : null,
                    ':address'   => $address,
                    ':city'      => $city,
                    ':state'     => $state,
                    ':pincode'   => $pincode,
                    ':phone'     => $phone,
                    ':email'     => $email,
                    ':gstin'     => $gstin !== '' ? $gstin : null,
                    ':gst_rate'  => round($gstRate, 2),
                    ':prefix'    => $invoicePrefix,
                    ':footer'    => $receiptFooter !== '' ? $receiptFooter : null,
                ]);

                set_flash('success', 'Shop details and GST invoice configuration updated.');
                redirect('/modules/settings/index.php');
            }
        }

        // --------------------------------------------------------------------
        // Action 2: Update Administrator Profile
        // --------------------------------------------------------------------
        elseif ($action === 'save_profile') {
            $fullName = trim((string) ($_POST['full_name'] ?? ''));
            $email    = strtolower(trim((string) ($_POST['admin_email'] ?? '')));
            $phone    = trim((string) ($_POST['admin_phone'] ?? ''));

            if ($fullName === '' || mb_strlen($fullName) < 2) {
                $errors[] = 'Administrator full name is required.';
            }
            if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $errors[] = 'Please enter a valid administrator email address.';
            }

            if (empty($errors)) {
                $dupStmt = $pdo->prepare('SELECT id FROM admins WHERE email = :email AND id <> :id LIMIT 1');
                $dupStmt->execute([':email' => $email, ':id' => $adminRow['id']]);
                if ($dupStmt->fetch()) {
                    $errors[] = 'That email address is already assigned to another administrator account.';
                }
            }

            if (empty($errors)) {
                $updProfile = $pdo->prepare(
                    'UPDATE admins SET full_name = :name, email = :email, phone = :phone WHERE id = :id'
                );
                $updProfile->execute([
                    ':name'  => $fullName,
                    ':email' => $email,
                    ':phone' => $phone !== '' ? $phone : null,
                    ':id'    => $adminRow['id'],
                ]);

                // Refresh active session display metadata immediately
                $_SESSION['admin_name']  = $fullName;
                $_SESSION['admin_email'] = $email;

                set_flash('success', 'Administrator profile updated.');
                redirect('/modules/settings/index.php');
            }
        }

        // --------------------------------------------------------------------
        // Action 3: Secure Change Password (bcrypt + session regeneration)
        // --------------------------------------------------------------------
        elseif ($action === 'change_password') {
            $currentPwd = (string) ($_POST['current_password'] ?? '');
            $newPwd     = (string) ($_POST['new_password'] ?? '');
            $confirmPwd = (string) ($_POST['confirm_password'] ?? '');

            if (!password_verify($currentPwd, (string) $adminRow['password_hash'])) {
                $errors[] = 'Current password is incorrect.';
            }
            if (strlen($newPwd) < 8) {
                $errors[] = 'New password must be at least 8 characters long.';
            }
            if ($newPwd !== $confirmPwd) {
                $errors[] = 'New password and confirmation password do not match.';
            }
            if ($currentPwd !== '' && $currentPwd === $newPwd) {
                $errors[] = 'New password must be different from your current password.';
            }

            if (empty($errors)) {
                $newHash = password_hash($newPwd, PASSWORD_BCRYPT);
                $updPwd  = $pdo->prepare('UPDATE admins SET password_hash = :hash WHERE id = :id');
                $updPwd->execute([
                    ':hash' => $newHash,
                    ':id'   => $adminRow['id'],
                ]);

                session_regenerate_id(true);
                set_flash('success', 'Password changed securely. Please use your new password on next sign-in.');
                redirect('/modules/settings/index.php');
            }
        }
    }
}

$pageTitle  = 'Settings';
$activePage = 'settings';

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header">
  <div>
    <h2 class="vf-page-title">Shop &amp; Admin Settings</h2>
    <p class="vf-page-subtitle">
      Manage store contact details, configurable GST tax rate, invoice formatting, and administrator security.
    </p>
  </div>
</div>

<?php if (!empty($errors)): ?>
  <div class="alert vf-alert vf-alert-danger mb-4" role="alert">
    <ul class="mb-0 ps-3">
      <?php foreach ($errors as $err): ?>
        <li><?= e($err) ?></li>
      <?php endforeach; ?>
    </ul>
  </div>
<?php endif; ?>

<div class="row g-4">
  <!-- Left Column: Shop & Invoice Configuration -->
  <div class="col-lg-7">
    <section class="vf-card">
      <div class="vf-card-header">
        <div>
          <h3 class="vf-card-title">Store Profile &amp; GST Invoice Configuration</h3>
          <div class="small text-muted">Printed on every POS tax invoice and used as default billing parameters</div>
        </div>
      </div>
      <div class="vf-card-body">
        <form method="POST" action="<?= e(app_url('/modules/settings/index.php')) ?>">
          <?= csrf_field() ?>
          <input type="hidden" name="action" value="save_shop">

          <div class="row g-3">
            <div class="col-md-7">
              <label for="shop_name" class="form-label">Shop Name *</label>
              <input type="text" class="form-control" id="shop_name" name="shop_name" value="<?= e((string) $shopRow['shop_name']) ?>" required>
            </div>
            <div class="col-md-5">
              <label for="gstin" class="form-label">Shop GSTIN</label>
              <input type="text" class="form-control vf-mono" id="gstin" name="gstin" value="<?= e((string) ($shopRow['gstin'] ?? '')) ?>" maxlength="20" placeholder="27AABCV4829K1Z5">
            </div>
            <div class="col-12">
              <label for="tagline" class="form-label">Store Tagline</label>
              <input type="text" class="form-control" id="tagline" name="tagline" value="<?= e((string) ($shopRow['tagline'] ?? '')) ?>" placeholder="Contemporary Clothing & Ethnic Wear">
            </div>
            <div class="col-12">
              <label for="address" class="form-label">Street Address *</label>
              <input type="text" class="form-control" id="address" name="address" value="<?= e((string) $shopRow['address']) ?>" required>
            </div>
            <div class="col-md-4">
              <label for="city" class="form-label">City *</label>
              <input type="text" class="form-control" id="city" name="city" value="<?= e((string) $shopRow['city']) ?>" required>
            </div>
            <div class="col-md-4">
              <label for="state" class="form-label">State *</label>
              <input type="text" class="form-control" id="state" name="state" value="<?= e((string) $shopRow['state']) ?>" required>
            </div>
            <div class="col-md-4">
              <label for="pincode" class="form-label">Pincode *</label>
              <input type="text" class="form-control vf-mono" id="pincode" name="pincode" value="<?= e((string) $shopRow['pincode']) ?>" required>
            </div>
            <div class="col-md-6">
              <label for="phone" class="form-label">Contact Phone *</label>
              <input type="text" class="form-control vf-mono" id="phone" name="phone" value="<?= e((string) $shopRow['phone']) ?>" required>
            </div>
            <div class="col-md-6">
              <label for="email" class="form-label">Billing Email *</label>
              <input type="email" class="form-control" id="email" name="email" value="<?= e((string) $shopRow['email']) ?>" required>
            </div>

            <div class="col-12 pt-2 border-top">
              <div class="small fw-semibold text-uppercase text-muted mb-2">Invoice &amp; Tax Settings</div>
            </div>
            <div class="col-md-6">
              <label for="default_gst_rate" class="form-label">Default GST Rate (%) *</label>
              <input type="number" step="0.5" min="0" max="28" class="form-control vf-mono text-end" id="default_gst_rate" name="default_gst_rate" value="<?= e(number_format((float) $shopRow['default_gst_rate'], 2, '.', '')) ?>" required>
              <div class="form-text">Apparel GST slab (typically 5% or 12% in India; 0–28% supported).</div>
            </div>
            <div class="col-md-6">
              <label for="invoice_prefix" class="form-label">Invoice Number Prefix *</label>
              <input type="text" class="form-control vf-mono" id="invoice_prefix" name="invoice_prefix" value="<?= e((string) $shopRow['invoice_prefix']) ?>" maxlength="10" required>
              <div class="form-text">Generates invoices like <span class="vf-mono"><?= e((string) $shopRow['invoice_prefix']) ?>-<?= date('Ymd') ?>-0001</span>.</div>
            </div>
            <div class="col-12">
              <label for="receipt_footer" class="form-label">Invoice Footer / Return Policy Note</label>
              <textarea class="form-control" id="receipt_footer" name="receipt_footer" rows="2"><?= e((string) ($shopRow['receipt_footer'] ?? '')) ?></textarea>
            </div>
          </div>

          <div class="mt-4 d-flex justify-content-end">
            <button type="submit" class="btn vf-btn-primary">Save Shop &amp; Invoice Settings</button>
          </div>
        </form>
      </div>
    </section>
  </div>

  <!-- Right Column: Admin Profile & Password Rotation -->
  <div class="col-lg-5 d-flex flex-column gap-4">
    <section class="vf-card">
      <div class="vf-card-header">
        <div>
          <h3 class="vf-card-title">Administrator Profile</h3>
          <div class="small text-muted">Role: <span class="fw-medium text-dark"><?= e((string) $adminRow['role']) ?></span></div>
        </div>
      </div>
      <div class="vf-card-body">
        <form method="POST" action="<?= e(app_url('/modules/settings/index.php')) ?>">
          <?= csrf_field() ?>
          <input type="hidden" name="action" value="save_profile">

          <div class="mb-3">
            <label for="full_name" class="form-label">Full Name *</label>
            <input type="text" class="form-control" id="full_name" name="full_name" value="<?= e((string) $adminRow['full_name']) ?>" required>
          </div>
          <div class="mb-3">
            <label for="admin_email" class="form-label">Login Email *</label>
            <input type="email" class="form-control" id="admin_email" name="admin_email" value="<?= e((string) $adminRow['email']) ?>" required>
          </div>
          <div class="mb-3">
            <label for="admin_phone" class="form-label">Mobile Number</label>
            <input type="text" class="form-control vf-mono" id="admin_phone" name="admin_phone" value="<?= e((string) ($adminRow['phone'] ?? '')) ?>">
          </div>

          <button type="submit" class="btn vf-btn-secondary w-100">Update Admin Profile</button>
        </form>
      </div>
    </section>

    <section class="vf-card">
      <div class="vf-card-header">
        <div>
          <h3 class="vf-card-title">Change Password</h3>
          <div class="small text-muted">Encrypted using PHP <span class="vf-mono">PASSWORD_BCRYPT</span></div>
        </div>
      </div>
      <div class="vf-card-body">
        <form method="POST" action="<?= e(app_url('/modules/settings/index.php')) ?>">
          <?= csrf_field() ?>
          <input type="hidden" name="action" value="change_password">

          <div class="mb-3">
            <label for="current_password" class="form-label">Current Password *</label>
            <input type="password" class="form-control" id="current_password" name="current_password" autocomplete="current-password" required>
          </div>
          <div class="mb-3">
            <label for="new_password" class="form-label">New Password *</label>
            <input type="password" class="form-control" id="new_password" name="new_password" minlength="8" autocomplete="new-password" required>
            <div class="form-text">Minimum 8 characters.</div>
          </div>
          <div class="mb-3">
            <label for="confirm_password" class="form-label">Confirm New Password *</label>
            <input type="password" class="form-control" id="confirm_password" name="confirm_password" minlength="8" autocomplete="new-password" required>
          </div>

          <button type="submit" class="btn vf-btn-primary w-100">Change Password</button>
        </form>
      </div>
    </section>
  </div>
</div>

<?php require_once dirname(__DIR__, 2) . '/includes/footer.php'; ?>
