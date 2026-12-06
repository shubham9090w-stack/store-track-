<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/suppliers/form.php
 * Module 6: Add / Edit Wholesale Supplier
 * ============================================================================
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$pdo    = get_db();
$editId = (int) ($_GET['id'] ?? $_POST['supplier_id'] ?? 0);
$isEdit = $editId > 0;
$errors = [];

$supplier = [
    'id'             => 0,
    'company_name'   => '',
    'contact_person' => '',
    'phone'          => '',
    'email'          => '',
    'gstin'          => '',
    'address'        => '',
    'city'           => '',
];

if ($isEdit && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->prepare('SELECT * FROM suppliers WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => $editId]);
    $found = $stmt->fetch();
    if (!$found) {
        set_flash('danger', 'Supplier record not found.');
        redirect('/modules/suppliers/index.php');
    }
    $supplier = $found;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verify_csrf((string) ($_POST['csrf_token'] ?? ''))) {
        $errors[] = 'Security token mismatch. Please try again.';
    }

    $supplier['company_name']   = trim((string) ($_POST['company_name'] ?? ''));
    $supplier['contact_person'] = trim((string) ($_POST['contact_person'] ?? ''));
    $supplier['phone']          = trim((string) ($_POST['phone'] ?? ''));
    $supplier['email']          = trim((string) ($_POST['email'] ?? ''));
    $supplier['gstin']          = strtoupper(trim((string) ($_POST['gstin'] ?? '')));
    $supplier['address']        = trim((string) ($_POST['address'] ?? ''));
    $supplier['city']           = trim((string) ($_POST['city'] ?? ''));

    if ($supplier['company_name'] === '') {
        $errors[] = 'Supplier company name is required.';
    }
    if ($supplier['contact_person'] === '') {
        $errors[] = 'Contact person name is required.';
    }
    if ($supplier['phone'] === '') {
        $errors[] = 'Contact phone number is required.';
    }
    if ($supplier['address'] === '') {
        $errors[] = 'Supplier address is required.';
    }
    if ($supplier['email'] !== '' && !filter_var($supplier['email'], FILTER_VALIDATE_EMAIL)) {
        $errors[] = 'Enter a valid email address or leave it blank.';
    }

    if (empty($errors)) {
        try {
            if ($isEdit) {
                $upd = $pdo->prepare(
                    'UPDATE suppliers
                     SET company_name = :company_name,
                         contact_person = :contact_person,
                         phone = :phone,
                         email = :email,
                         gstin = :gstin,
                         address = :address,
                         city = :city
                     WHERE id = :id'
                );
                $upd->execute([
                    ':company_name'   => $supplier['company_name'],
                    ':contact_person' => $supplier['contact_person'],
                    ':phone'          => $supplier['phone'],
                    ':email'          => $supplier['email'] !== '' ? $supplier['email'] : null,
                    ':gstin'          => $supplier['gstin'] !== '' ? $supplier['gstin'] : null,
                    ':address'        => $supplier['address'],
                    ':city'           => $supplier['city'] !== '' ? $supplier['city'] : null,
                    ':id'             => $editId,
                ]);
                set_flash('success', 'Supplier details updated.');
                redirect('/modules/suppliers/view.php?id=' . $editId);
            } else {
                $ins = $pdo->prepare(
                    'INSERT INTO suppliers (company_name, contact_person, phone, email, gstin, address, city)
                     VALUES (:company_name, :contact_person, :phone, :email, :gstin, :address, :city)'
                );
                $ins->execute([
                    ':company_name'   => $supplier['company_name'],
                    ':contact_person' => $supplier['contact_person'],
                    ':phone'          => $supplier['phone'],
                    ':email'          => $supplier['email'] !== '' ? $supplier['email'] : null,
                    ':gstin'          => $supplier['gstin'] !== '' ? $supplier['gstin'] : null,
                    ':address'        => $supplier['address'],
                    ':city'           => $supplier['city'] !== '' ? $supplier['city'] : null,
                ]);
                $newId = (int) $pdo->lastInsertId();
                set_flash('success', 'New supplier added.');
                redirect('/modules/suppliers/view.php?id=' . $newId);
            }
        } catch (PDOException $e) {
            error_log('[VastraFlow Supplier Save Error] ' . $e->getMessage());
            $errors[] = 'Could not save supplier right now.';
        }
    }
}

$pageTitle  = $isEdit ? 'Edit Supplier' : 'Add Supplier';
$activePage = 'suppliers';

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header">
  <div>
    <h2 class="vf-page-title"><?= $isEdit ? 'Edit Supplier' : 'Add New Supplier' ?></h2>
    <p class="vf-page-subtitle">Record wholesale apparel vendor contact details, GSTIN, and warehouse address.</p>
  </div>
  <a href="<?= e(app_url('/modules/suppliers/index.php')) ?>" class="btn vf-btn-secondary btn-sm">Back to Suppliers</a>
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

<section class="vf-card" style="max-width: 760px;">
  <div class="vf-card-header">
    <h3 class="vf-card-title">Supplier Information</h3>
  </div>
  <div class="vf-card-body">
    <form method="POST" action="<?= e(app_url('/modules/suppliers/form.php' . ($isEdit ? '?id=' . $editId : ''))) ?>">
      <?= csrf_field() ?>
      <input type="hidden" name="supplier_id" value="<?= $editId ?>">

      <div class="row g-3">
        <div class="col-md-6">
          <label for="company_name" class="form-label">Company / Mill Name *</label>
          <input type="text" class="form-control" id="company_name" name="company_name" value="<?= e((string) $supplier['company_name']) ?>" required>
        </div>
        <div class="col-md-6">
          <label for="contact_person" class="form-label">Contact Person *</label>
          <input type="text" class="form-control" id="contact_person" name="contact_person" value="<?= e((string) $supplier['contact_person']) ?>" required>
        </div>
        <div class="col-md-4">
          <label for="phone" class="form-label">Phone Number *</label>
          <input type="tel" class="form-control vf-mono" id="phone" name="phone" value="<?= e((string) $supplier['phone']) ?>" required>
        </div>
        <div class="col-md-4">
          <label for="email" class="form-label">Email Address</label>
          <input type="email" class="form-control" id="email" name="email" value="<?= e((string) ($supplier['email'] ?? '')) ?>">
        </div>
        <div class="col-md-4">
          <label for="gstin" class="form-label">GSTIN (Optional)</label>
          <input type="text" class="form-control vf-mono" id="gstin" name="gstin" value="<?= e((string) ($supplier['gstin'] ?? '')) ?>" placeholder="27AABCM6502R1Z4">
        </div>
        <div class="col-md-8">
          <label for="address" class="form-label">Street / Market Address *</label>
          <input type="text" class="form-control" id="address" name="address" value="<?= e((string) $supplier['address']) ?>" required>
        </div>
        <div class="col-md-4">
          <label for="city" class="form-label">City</label>
          <input type="text" class="form-control" id="city" name="city" value="<?= e((string) ($supplier['city'] ?? '')) ?>" placeholder="Surat">
        </div>
      </div>

      <div class="d-flex justify-content-end gap-2 mt-4 pt-3 border-top">
        <a href="<?= e(app_url('/modules/suppliers/index.php')) ?>" class="btn vf-btn-secondary">Cancel</a>
        <button type="submit" class="btn vf-btn-primary"><?= $isEdit ? 'Save Changes' : 'Add Supplier' ?></button>
      </div>
    </form>
  </div>
</section>

<?php require_once dirname(__DIR__, 2) . '/includes/footer.php'; ?>
