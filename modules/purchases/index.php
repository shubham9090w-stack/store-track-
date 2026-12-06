<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/purchases/index.php
 * Module 7: Purchase Management (Stock Replenishment History & Filters)
 * ============================================================================
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$pdo           = get_db();
$supplierId    = (int) ($_GET['supplier_id'] ?? 0);
$paymentStatus = (string) ($_GET['status'] ?? 'all');

$suppliers = $pdo->query('SELECT id, company_name FROM suppliers ORDER BY company_name ASC')->fetchAll();

$whereParts = [];
$params     = [];
if ($supplierId > 0) {
    $whereParts[] = 'p.supplier_id = :sid';
    $params[':sid'] = $supplierId;
}
if (in_array($paymentStatus, ['Paid', 'Partial', 'Pending'], true)) {
    $whereParts[] = 'p.payment_status = :pstatus';
    $params[':pstatus'] = $paymentStatus;
}
$whereSql = $whereParts ? ('WHERE ' . implode(' AND ', $whereParts)) : '';

$sql = "SELECT
            p.id,
            p.purchase_no,
            p.supplier_invoice_no,
            p.purchase_date,
            p.subtotal,
            p.tax_amount,
            p.total_amount,
            p.payment_status,
            sp.company_name AS supplier_name,
            a.full_name AS recorded_by,
            COALESCE(SUM(pi.quantity), 0) AS total_pieces
        FROM purchases p
        INNER JOIN suppliers sp ON sp.id = p.supplier_id
        INNER JOIN admins a ON a.id = p.admin_id
        LEFT JOIN purchase_items pi ON pi.purchase_id = p.id
        {$whereSql}
        GROUP BY p.id, p.purchase_no, p.supplier_invoice_no, p.purchase_date, p.subtotal, p.tax_amount, p.total_amount, p.payment_status, sp.company_name, a.full_name
        ORDER BY p.purchase_date DESC, p.id DESC";

$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$purchases = $stmt->fetchAll();

$summary = $pdo->query(
    "SELECT
        COUNT(*) AS total_orders,
        COALESCE(SUM(total_amount), 0) AS total_spend,
        SUM(CASE WHEN payment_status <> 'Paid' THEN 1 ELSE 0 END) AS unpaid_orders,
        (SELECT COALESCE(SUM(quantity), 0) FROM purchase_items) AS total_units_received
     FROM purchases"
)->fetch() ?: [
    'total_orders'         => 0,
    'total_spend'          => 0,
    'unpaid_orders'        => 0,
    'total_units_received' => 0,
];

$pageTitle  = 'Purchase Management';
$activePage = 'purchases';

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header">
  <div>
    <h2 class="vf-page-title">Purchase Management</h2>
    <p class="vf-page-subtitle">
      Record wholesale stock purchases from suppliers and automatically replenish size &amp; colour variant inventory.
    </p>
  </div>
  <a href="<?= e(app_url('/modules/purchases/create.php')) ?>" class="btn vf-btn-primary btn-sm">
    Record Stock Purchase
  </a>
</div>

<section class="vf-kpi-grid mb-4" aria-label="Purchase summary">
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Purchase Orders</div>
    <div class="vf-kpi-value"><?= (int) $summary['total_orders'] ?></div>
    <div class="vf-kpi-meta">Recorded stock shipments</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Total Procurement Cost</div>
    <div class="vf-kpi-value"><?= e(format_inr((float) $summary['total_spend'])) ?></div>
    <div class="vf-kpi-meta">Includes wholesale tax</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Garments Received</div>
    <div class="vf-kpi-value"><?= (int) $summary['total_units_received'] ?></div>
    <div class="vf-kpi-meta">Units added to variant stock</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Partial / Pending POs</div>
    <div class="vf-kpi-value <?= (int) $summary['unpaid_orders'] > 0 ? 'vf-status-warn' : 'vf-status-ok' ?>">
      <?= (int) $summary['unpaid_orders'] ?>
    </div>
    <div class="vf-kpi-meta">Require payment follow-up</div>
  </div>
</section>

<section class="vf-card mb-4">
  <div class="vf-card-body py-3">
    <form method="GET" action="<?= e(app_url('/modules/purchases/index.php')) ?>" class="row g-2 align-items-end">
      <div class="col-md-5">
        <label for="supplier_id" class="form-label">Filter by Supplier</label>
        <select class="form-select" id="supplier_id" name="supplier_id">
          <option value="0">All Suppliers</option>
          <?php foreach ($suppliers as $sp): ?>
            <option value="<?= (int) $sp['id'] ?>" <?= $supplierId === (int) $sp['id'] ? 'selected' : '' ?>>
              <?= e((string) $sp['company_name']) ?>
            </option>
          <?php endforeach; ?>
        </select>
      </div>
      <div class="col-md-3">
        <label for="status" class="form-label">Payment Status</label>
        <select class="form-select" id="status" name="status">
          <option value="all" <?= $paymentStatus === 'all' ? 'selected' : '' ?>>All Statuses</option>
          <option value="Paid" <?= $paymentStatus === 'Paid' ? 'selected' : '' ?>>Paid</option>
          <option value="Partial" <?= $paymentStatus === 'Partial' ? 'selected' : '' ?>>Partial</option>
          <option value="Pending" <?= $paymentStatus === 'Pending' ? 'selected' : '' ?>>Pending</option>
        </select>
      </div>
      <div class="col-md-4 d-flex gap-2">
        <button type="submit" class="btn vf-btn-primary flex-grow-1">Apply Filter</button>
        <a href="<?= e(app_url('/modules/purchases/index.php')) ?>" class="btn vf-btn-secondary">Reset</a>
      </div>
    </form>
  </div>
</section>

<section class="vf-card">
  <div class="vf-card-header">
    <h3 class="vf-card-title">Stock Purchase History</h3>
    <span class="small text-muted vf-mono"><?= count($purchases) ?> order(s)</span>
  </div>
  <div class="vf-table-wrap">
    <table class="vf-table">
      <thead>
        <tr>
          <th>Purchase No</th>
          <th>Supplier</th>
          <th>Bill Ref</th>
          <th>Date</th>
          <th class="text-end">Pieces</th>
          <th>Payment</th>
          <th class="text-end">Total Cost</th>
          <th class="text-end">Action</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($purchases)): ?>
          <tr>
            <td colspan="8" class="vf-empty-state">No stock purchases recorded for the selected filters.</td>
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
              <td><?= e((string) $po['supplier_name']) ?></td>
              <td class="vf-mono text-muted"><?= e((string) ($po['supplier_invoice_no'] ?: '—')) ?></td>
              <td class="vf-mono text-muted"><?= e(date('d M Y', strtotime((string) $po['purchase_date']))) ?></td>
              <td class="text-end vf-mono"><?= (int) $po['total_pieces'] ?></td>
              <td class="<?= $stCls ?>"><?= e((string) $po['payment_status']) ?></td>
              <td class="text-end vf-mono fw-medium"><?= e(format_inr((float) $po['total_amount'])) ?></td>
              <td class="text-end">
                <a href="<?= e(app_url('/modules/purchases/view.php?id=' . (int) $po['id'])) ?>" class="btn vf-btn-secondary btn-sm py-0 px-2">
                  View Details
                </a>
              </td>
            </tr>
          <?php endforeach; ?>
        <?php endif; ?>
      </tbody>
    </table>
  </div>
</section>

<?php require_once dirname(__DIR__, 2) . '/includes/footer.php'; ?>
