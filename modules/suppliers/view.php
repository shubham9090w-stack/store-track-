<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/suppliers/view.php
 * Module 6: Supplier Profile & Stock Purchase History
 * ============================================================================
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$supplierId = (int) ($_GET['id'] ?? 0);
if ($supplierId <= 0) {
    redirect('/modules/suppliers/index.php');
}

$pdo  = get_db();
$stmt = $pdo->prepare('SELECT * FROM suppliers WHERE id = :id LIMIT 1');
$stmt->execute([':id' => $supplierId]);
$supplier = $stmt->fetch();

if (!$supplier) {
    set_flash('danger', 'Supplier not found.');
    redirect('/modules/suppliers/index.php');
}

$poStmt = $pdo->prepare(
    "SELECT
        p.id,
        p.purchase_no,
        p.supplier_invoice_no,
        p.purchase_date,
        p.subtotal,
        p.tax_amount,
        p.total_amount,
        p.payment_status,
        p.notes,
        COALESCE(SUM(pi.quantity), 0) AS total_pieces
     FROM purchases p
     LEFT JOIN purchase_items pi ON pi.purchase_id = p.id
     WHERE p.supplier_id = :sid
     GROUP BY p.id, p.purchase_no, p.supplier_invoice_no, p.purchase_date, p.subtotal, p.tax_amount, p.total_amount, p.payment_status, p.notes
     ORDER BY p.purchase_date DESC, p.id DESC"
);
$poStmt->execute([':sid' => $supplierId]);
$purchases = $poStmt->fetchAll();

$totalSpend  = array_reduce($purchases, static fn(float $a, array $r): float => $a + (float) $r['total_amount'], 0.0);
$totalPieces = array_reduce($purchases, static fn(int $a, array $r): int => $a + (int) $r['total_pieces'], 0);

$pageTitle  = (string) $supplier['company_name'];
$activePage = 'suppliers';

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header">
  <div>
    <h2 class="vf-page-title"><?= e((string) $supplier['company_name']) ?></h2>
    <p class="vf-page-subtitle">
      <?= e((string) $supplier['contact_person']) ?>
      &middot; <span class="vf-mono"><?= e((string) $supplier['phone']) ?></span>
      <?php if (!empty($supplier['email'])): ?>
        &middot; <?= e((string) $supplier['email']) ?>
      <?php endif; ?>
    </p>
  </div>
  <div class="d-flex gap-2">
    <a href="<?= e(app_url('/modules/suppliers/index.php')) ?>" class="btn vf-btn-secondary btn-sm">All Suppliers</a>
    <a href="<?= e(app_url('/modules/suppliers/form.php?id=' . $supplierId)) ?>" class="btn vf-btn-primary btn-sm">Edit Supplier</a>
  </div>
</div>

<section class="vf-kpi-grid mb-4">
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Total Purchased</div>
    <div class="vf-kpi-value"><?= e(format_inr($totalSpend)) ?></div>
    <div class="vf-kpi-meta">Cumulative purchase orders</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Purchase Orders</div>
    <div class="vf-kpi-value"><?= count($purchases) ?></div>
    <div class="vf-kpi-meta"><?= $totalPieces ?> garments received</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">GSTIN</div>
    <div class="vf-kpi-value" style="font-size: 16px;"><?= e((string) ($supplier['gstin'] ?: 'Not provided')) ?></div>
    <div class="vf-kpi-meta">Tax registration identifier</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Warehouse / Office Address</div>
    <div class="small fw-medium text-dark mt-1"><?= e((string) $supplier['address']) ?></div>
    <div class="vf-kpi-meta"><?= e((string) ($supplier['city'] ?: '')) ?></div>
  </div>
</section>

<section class="vf-card">
  <div class="vf-card-header">
    <h3 class="vf-card-title">Supplier Purchase History</h3>
    <a href="<?= e(app_url('/modules/purchases/index.php')) ?>" class="vf-text-action">Record Purchase</a>
  </div>
  <div class="vf-table-wrap">
    <table class="vf-table">
      <thead>
        <tr>
          <th>Purchase No</th>
          <th>Supplier Bill Ref</th>
          <th>Date</th>
          <th class="text-end">Pieces</th>
          <th>Payment Status</th>
          <th class="text-end">Total Cost</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($purchases)): ?>
          <tr>
            <td colspan="6" class="vf-empty-state">No stock purchases recorded from this supplier yet.</td>
          </tr>
        <?php else: ?>
          <?php foreach ($purchases as $po): ?>
            <?php
              $stCls = $po['payment_status'] === 'Paid'
                ? 'vf-status-ok'
                : ($po['payment_status'] === 'Pending' ? 'vf-status-danger' : 'vf-status-warn');
            ?>
            <tr>
              <td class="vf-mono fw-medium"><?= e((string) $po['purchase_no']) ?></td>
              <td class="vf-mono text-muted"><?= e((string) ($po['supplier_invoice_no'] ?: '—')) ?></td>
              <td class="vf-mono text-muted"><?= e(date('d M Y', strtotime((string) $po['purchase_date']))) ?></td>
              <td class="text-end vf-mono"><?= (int) $po['total_pieces'] ?></td>
              <td class="<?= $stCls ?>"><?= e((string) $po['payment_status']) ?></td>
              <td class="text-end vf-mono fw-medium"><?= e(format_inr((float) $po['total_amount'])) ?></td>
            </tr>
          <?php endforeach; ?>
        <?php endif; ?>
      </tbody>
    </table>
  </div>
</section>

<?php require_once dirname(__DIR__, 2) . '/includes/footer.php'; ?>
