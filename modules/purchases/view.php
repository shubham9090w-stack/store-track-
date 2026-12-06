<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/purchases/view.php
 * Module 7: Purchase Order Receipt & Restocked Variants Breakdown
 * ============================================================================
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$purchaseId = (int) ($_GET['id'] ?? 0);
if ($purchaseId <= 0) {
    redirect('/modules/purchases/index.php');
}

$pdo  = get_db();
$stmt = $pdo->prepare(
    "SELECT p.*, sp.company_name, sp.contact_person, sp.phone, sp.gstin, sp.address, sp.city, a.full_name AS admin_name
     FROM purchases p
     INNER JOIN suppliers sp ON sp.id = p.supplier_id
     INNER JOIN admins a ON a.id = p.admin_id
     WHERE p.id = :id
     LIMIT 1"
);
$stmt->execute([':id' => $purchaseId]);
$po = $stmt->fetch();

if (!$po) {
    set_flash('danger', 'Purchase order not found.');
    redirect('/modules/purchases/index.php');
}

$itemsStmt = $pdo->prepare(
    "SELECT pi.quantity, pi.unit_cost, pi.line_total, pv.size, pv.colour, pv.sku_variant, p.name AS product_name
     FROM purchase_items pi
     INNER JOIN product_variants pv ON pv.id = pi.variant_id
     INNER JOIN products p ON p.id = pv.product_id
     WHERE pi.purchase_id = :pid
     ORDER BY pi.id ASC"
);
$itemsStmt->execute([':pid' => $purchaseId]);
$items = $itemsStmt->fetchAll();

$pageTitle  = 'Purchase ' . (string) $po['purchase_no'];
$activePage = 'purchases';

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header vf-no-print">
  <div>
    <h2 class="vf-page-title">Purchase Order <span class="vf-mono"><?= e((string) $po['purchase_no']) ?></span></h2>
    <p class="vf-page-subtitle">Recorded by <?= e((string) $po['admin_name']) ?> on <?= e(date('d M Y', strtotime((string) $po['purchase_date']))) ?></p>
  </div>
  <div class="d-flex gap-2">
    <a href="<?= e(app_url('/modules/purchases/index.php')) ?>" class="btn vf-btn-secondary btn-sm">All Purchases</a>
    <button type="button" class="btn vf-btn-primary btn-sm" onclick="window.print()">Print PO</button>
  </div>
</div>

<section class="vf-card vf-invoice-sheet">
  <div class="vf-card-body p-4">
    <div class="row pb-4 mb-4 border-bottom">
      <div class="col-md-7">
        <div class="small text-muted fw-semibold mb-1">Supplier</div>
        <h3 class="h5 fw-bold mb-1"><?= e((string) $po['company_name']) ?></h3>
        <div class="small text-secondary"><?= e((string) $po['contact_person']) ?> &middot; <span class="vf-mono"><?= e((string) $po['phone']) ?></span></div>
        <div class="small text-secondary"><?= e((string) $po['address']) ?>, <?= e((string) ($po['city'] ?? '')) ?></div>
        <?php if (!empty($po['gstin'])): ?>
          <div class="small fw-medium mt-1">GSTIN: <span class="vf-mono"><?= e((string) $po['gstin']) ?></span></div>
        <?php endif; ?>
      </div>
      <div class="col-md-5 text-md-end mt-3 mt-md-0">
        <div class="small text-muted fw-semibold">PURCHASE RECEIPT</div>
        <div class="h5 vf-mono fw-bold mt-1 mb-2"><?= e((string) $po['purchase_no']) ?></div>
        <div class="small text-secondary">Supplier Bill Ref: <span class="vf-mono"><?= e((string) ($po['supplier_invoice_no'] ?: '—')) ?></span></div>
        <div class="small text-secondary">Payment Status: <strong><?= e((string) $po['payment_status']) ?></strong></div>
      </div>
    </div>

    <div class="vf-table-wrap border rounded mb-4">
      <table class="vf-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Garment &amp; Variant</th>
            <th>Size / Colour</th>
            <th class="text-end">Qty Added</th>
            <th class="text-end">Unit Cost</th>
            <th class="text-end">Line Total</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($items as $idx => $item): ?>
            <tr>
              <td class="vf-mono text-muted"><?= $idx + 1 ?></td>
              <td>
                <div class="fw-medium"><?= e((string) $item['product_name']) ?></div>
                <div class="small text-muted vf-mono"><?= e((string) $item['sku_variant']) ?></div>
              </td>
              <td><span class="vf-mono fw-medium"><?= e((string) $item['size']) ?></span> &middot; <?= e((string) $item['colour']) ?></td>
              <td class="text-end vf-mono vf-status-ok">+<?= (int) $item['quantity'] ?></td>
              <td class="text-end vf-mono"><?= e(format_inr((float) $item['unit_cost'])) ?></td>
              <td class="text-end vf-mono fw-medium"><?= e(format_inr((float) $item['line_total'])) ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>

    <div class="row justify-content-end">
      <div class="col-md-5">
        <div class="vf-bill-summary">
          <div class="vf-bill-row">
            <span class="text-muted">Subtotal</span>
            <span class="vf-mono"><?= e(format_inr((float) $po['subtotal'])) ?></span>
          </div>
          <div class="vf-bill-row">
            <span class="text-muted">Tax / Input GST</span>
            <span class="vf-mono"><?= e(format_inr((float) $po['tax_amount'])) ?></span>
          </div>
          <div class="vf-bill-row vf-bill-grand">
            <span>Total Cost (INR)</span>
            <span class="vf-mono"><?= e(format_inr((float) $po['total_amount'])) ?></span>
          </div>
        </div>
      </div>
    </div>
  </div>
</section>

<?php require_once dirname(__DIR__, 2) . '/includes/footer.php'; ?>
