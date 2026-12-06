<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/customers/form.php
 * Module 5: Add / Edit Customer Profile
 * ============================================================================
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$pdo    = get_db();
$editId = (int) ($_GET['id'] ?? $_POST['customer_id'] ?? 0);
$isEdit = $editId > 0;
$errors = [];

$customer = [
    'id'        => 0,
    'full_name' => '',
    'mobile'    => '',
    'email'     => '',
    'address'   => '',
    'city'      => '',
    'notes'     => '',
];

if ($isEdit && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->prepare('SELECT * FROM customers WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => $editId]);
    $found = $stmt->fetch();
    if (!$found) {
        set_flash('danger', 'Customer profile not found.');
        redirect('/modules/customers/index.php');
    }
    $customer = $found;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verify_csrf((string) ($_POST['csrf_token'] ?? ''))) {
        $errors[] = 'Security token mismatch. Please try again.';
    }

    $customer['full_name'] = trim((string) ($_POST['full_name'] ?? ''));
    $customer['mobile']    = preg_replace('/\s+/', '', trim((string) ($_POST['mobile'] ?? '')));
    $customer['email']     = trim((string) ($_POST['email'] ?? ''));
    $customer['address']   = trim((string) ($_POST['address'] ?? ''));
    $customer['city']      = trim((string) ($_POST['city'] ?? ''));
    $customer['notes']     = trim((string) ($_POST['notes'] ?? ''));

    if ($customer['full_name'] === '') {
        $errors[] = 'Customer full name is required.';
    }
    if (!preg_match('/^[0-9+\-]{10,15}$/', $customer['mobile'])) {
        $errors[] = 'Enter a valid mobile number (10–15 digits).';
    }
    if ($customer['email'] !== '' && !filter_var($customer['email'], FILTER_VALIDATE_EMAIL)) {
        $errors[] = 'Please enter a valid email address or leave it blank.';
    }

    if (empty($errors)) {
        try {
            if ($isEdit) {
                $upd = $pdo->prepare(
                    'UPDATE customers
                     SET full_name = :full_name,
                         mobile = :mobile,
                         email = :email,
                         address = :address,
                         city = :city,
                         notes = :notes
                     WHERE id = :id'
                );
                $upd->execute([
                    ':full_name' => $customer['full_name'],
                    ':mobile'    => $customer['mobile'],
                    ':email'     => $customer['email'] !== '' ? $customer['email'] : null,
                    ':address'   => $customer['address'] !== '' ? $customer['address'] : null,
                    ':city'      => $customer['city'] !== '' ? $customer['city'] : null,
                    ':notes'     => $customer['notes'] !== '' ? $customer['notes'] : null,
                    ':id'        => $editId,
                ]);
                set_flash('success', 'Customer information updated.');
                redirect('/modules/customers/view.php?id=' . $editId);
            } else {
                $ins = $pdo->prepare(
                    'INSERT INTO customers (full_name, mobile, email, address, city, notes)
                     VALUES (:full_name, :mobile, :email, :address, :city, :notes)'
                );
                $ins->execute([
                    ':full_name' => $customer['full_name'],
                    ':mobile'    => $customer['mobile'],
                    ':email'     => $customer['email'] !== '' ? $customer['email'] : null,
                    ':address'   => $customer['address'] !== '' ? $customer['address'] : null,
                    ':city'      => $customer['city'] !== '' ? $customer['city'] : null,
                    ':notes'     => $customer['notes'] !== '' ? $customer['notes'] : null,
                ]);
                $newId = (int) $pdo->lastInsertId();
                set_flash('success', 'New customer added to directory.');
                redirect('/modules/customers/view.php?id=' . $newId);
            }
        } catch (PDOException $e) {
            if ((string) $e->getCode() === '23000') {
                $errors[] = 'A customer with this mobile number already exists.';
            } else {
                error_log('[VastraFlow Customer Save Error] ' . $e->getMessage());
                $errors[] = 'Unable to save customer right now.';
            }
        }
    }
}

$pageTitle  = $isEdit ? 'Edit Customer' : 'Add Customer';
$activePage = 'customers';

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header">
  <div>
    <h2 class="vf-page-title"><?= $isEdit ? 'Edit Customer Profile' : 'Add New Customer' ?></h2>
    <p class="vf-page-subtitle">Store customer contact details and sizing preferences for faster counter checkout.</p>
  </div>
  <a href="<?= e(app_url('/modules/customers/index.php')) ?>" class="btn vf-btn-secondary btn-sm">Back to Customers</a>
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

<section class="vf-card" style="max-width: 720px;">
  <div class="vf-card-header">
    <h3 class="vf-card-title">Customer Information</h3>
  </div>
  <div class="vf-card-body">
    <form method="POST" action="<?= e(app_url('/modules/customers/form.php' . ($isEdit ? '?id=' . $editId : ''))) ?>">
      <?= csrf_field() ?>
      <input type="hidden" name="customer_id" value="<?= $editId ?>">

      <div class="row g-3">
        <div class="col-md-6">
          <label for="full_name" class="form-label">Full Name *</label>
          <input type="text" class="form-control" id="full_name" name="full_name" value="<?= e((string) $customer['full_name']) ?>" required>
        </div>
        <div class="col-md-6">
          <label for="mobile" class="form-label">Mobile Number *</label>
          <input type="tel" class="form-control vf-mono" id="mobile" name="mobile" value="<?= e((string) $customer['mobile']) ?>" placeholder="9823011420" required>
        </div>
        <div class="col-md-6">
          <label for="email" class="form-label">Email Address</label>
          <input type="email" class="form-control" id="email" name="email" value="<?= e((string) ($customer['email'] ?? '')) ?>" placeholder="customer@example.com">
        </div>
        <div class="col-md-6">
          <label for="city" class="form-label">City</label>
          <input type="text" class="form-control" id="city" name="city" value="<?= e((string) ($customer['city'] ?? '')) ?>" placeholder="Pune">
        </div>
        <div class="col-12">
          <label for="address" class="form-label">Address</label>
          <input type="text" class="form-control" id="address" name="address" value="<?= e((string) ($customer['address'] ?? '')) ?>" placeholder="Street address or locality">
        </div>
        <div class="col-12">
          <label for="notes" class="form-label">Sizing / Style Notes</label>
          <input type="text" class="form-control" id="notes" name="notes" value="<?= e((string) ($customer['notes'] ?? '')) ?>" placeholder="e.g., Prefers L size slim-fit shirts">
        </div>
      </div>

      <div class="d-flex justify-content-end gap-2 mt-4 pt-3 border-top">
        <a href="<?= e(app_url('/modules/customers/index.php')) ?>" class="btn vf-btn-secondary">Cancel</a>
        <button type="submit" class="btn vf-btn-primary"><?= $isEdit ? 'Save Changes' : 'Add Customer' ?></button>
      </div>
    </form>
  </div>
</section>

<?php require_once dirname(__DIR__, 2) . '/includes/footer.php'; ?>
