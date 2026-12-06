<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/customers/view.php
 * Module 5: Customer Profile, Lifetime Spending & Purchase History
 * ============================================================================
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$customerId = (int) ($_GET['id'] ?? 0);
if ($customerId <= 0) {
    redirect('/modules/customers/index.php');
}

$pdo = get_db();

$stmt = $pdo->prepare('SELECT * FROM customers WHERE id = :id LIMIT 1');
$stmt->execute([':id' => $customerId]);
$customer = $stmt->fetch();

if (!$customer) {
    set_flash('danger', 'Customer profile not found.');
    redirect('/modules/customers/index.php');
}

// Fetch complete invoice history for this customer
$salesStmt = $pdo->prepare(
    "SELECT
        s.id,
        s.invoice_no,
        s.subtotal,
        s.discount_amount,
        s.gst_amount,
        s.grand_total,
        s.payment_method,
        s.payment_status,
        s.sale_date,
        COUNT(si.id) AS line_count,
        COALESCE(SUM(si.quantity), 0) AS pieces_bought
     FROM sales s
     LEFT JOIN sale_items si ON si.sale_id = s.id
     WHERE s.customer_id = :cid
     GROUP BY s.id, s.invoice_no, s.subtotal, s.discount_amount, s.gst_amount, s.grand_total, s.payment_method, s.payment_status, s.sale_date
     ORDER BY s.sale_date DESC, s.id DESC"
);
$salesStmt->execute([':cid' => $customerId]);
$sales = $salesStmt->fetchAll();

$totalSpent  = array_reduce($sales, static fn(float $acc, array $r): float => $acc + (float) $r['grand_total'], 0.0);
$totalOrders = count($sales);
$totalPieces = array_reduce($sales, static fn(int $acc, array $r): int => $acc + (int) $r['pieces_bought'], 0);
$avgOrderVal = $totalOrders > 0 ? $totalSpent / $totalOrders : 0.0;

$pageTitle  = (string) $customer['full_name'];
$activePage = 'customers';

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header">
  <div>
    <h2 class="vf-page-title"><?= e((string) $customer['full_name']) ?></h2>
    <p class="vf-page-subtitle">
      <span class="vf-mono"><?= e((string) $customer['mobile']) ?></span>
      <?php if (!empty($customer['email'])): ?>
        &middot; <?= e((string) $customer['email']) ?>
      <?php endif; ?>
      <?php if (!empty($customer['city'])): ?>
        &middot; <?= e((string) $customer['city']) ?>
      <?php endif; ?>
    </p>
  </div>
  <div class="d-flex gap-2">
    <a href="<?= e(app_url('/modules/customers/index.php')) ?>" class="btn vf-btn-secondary btn-sm">All Customers</a>
    <a href="<?= e(app_url('/modules/customers/form.php?id=' . $customerId)) ?>" class="btn vf-btn-primary btn-sm">Edit Profile</a>
  </div>
</div>

<section class="vf-kpi-grid mb-4">
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Total Spending</div>
    <div class="vf-kpi-value"><?= e(format_inr($totalSpent)) ?></div>
    <div class="vf-kpi-meta">Lifetime billed (incl. GST)</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Total Invoices</div>
    <div class="vf-kpi-value"><?= $totalOrders ?></div>
    <div class="vf-kpi-meta"><?= $totalPieces ?> garments purchased</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Average Order Value</div>
    <div class="vf-kpi-value"><?= e(format_inr($avgOrderVal)) ?></div>
    <div class="vf-kpi-meta">Mean bill per visit</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Preference Notes</div>
    <div class="small fw-medium text-dark mt-1"><?= e((string) ($customer['notes'] ?: 'No notes recorded')) ?></div>
    <div class="vf-kpi-meta"><?= e((string) ($customer['address'] ?: 'Address not provided')) ?></div>
  </div>
</section>

<section class="vf-card">
  <div class="vf-card-header">
    <h3 class="vf-card-title">Purchase History</h3>
    <a href="<?= e(app_url('/modules/pos/index.php')) ?>" class="vf-text-action">Bill New Sale</a>
  </div>
  <div class="vf-table-wrap">
    <table class="vf-table">
      <thead>
        <tr>
          <th>Invoice No</th>
          <th>Date</th>
          <th class="text-end">Pieces</th>
          <th>Payment</th>
          <th>Status</th>
          <th class="text-end">Grand Total</th>
          <th class="text-end">Invoice</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($sales)): ?>
          <tr>
            <td colspan="7" class="vf-empty-state">This customer has not made a purchase yet.</td>
          </tr>
        <?php else: ?>
          <?php foreach ($sales as $s): ?>
            <?php
              $stCls = $s['payment_status'] === 'Paid'
                ? 'vf-status-ok'
                : ($s['payment_status'] === 'Refunded' ? 'vf-status-danger' : 'vf-status-warn');
            ?>
            <tr>
              <td class="vf-mono fw-medium"><?= e((string) $s['invoice_no']) ?></td>
              <td class="vf-mono text-muted"><?= e(date('d M Y, h:i A', strtotime((string) $s['sale_date']))) ?></td>
              <td class="text-end vf-mono"><?= (int) $s['pieces_bought'] ?></td>
              <td><?= e((string) $s['payment_method']) ?></td>
              <td class="<?= $stCls ?>"><?= e((string) $s['payment_status']) ?></td>
              <td class="text-end vf-mono fw-medium"><?= e(format_inr((float) $s['grand_total'])) ?></td>
              <td class="text-end">
                <a href="<?= e(app_url('/modules/pos/invoice.php?id=' . (int) $s['id'])) ?>" class="btn vf-btn-secondary btn-sm py-0 px-2">
                  View / Print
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
