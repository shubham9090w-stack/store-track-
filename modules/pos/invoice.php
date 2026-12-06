<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/pos/invoice.php
 * Module 4: Printable Commercial GST Tax Invoice
 * ============================================================================
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$saleId = (int) ($_GET['id'] ?? 0);
if ($saleId <= 0) {
    set_flash('warning', 'Invalid invoice requested.');
    redirect('/modules/pos/index.php');
}

$pdo          = get_db();
$shopSettings = get_shop_settings();

$saleStmt = $pdo->prepare(
    "SELECT
        s.*,
        COALESCE(c.full_name, 'Walk-in Customer') AS customer_name,
        c.mobile AS customer_mobile,
        c.email AS customer_email,
        c.address AS customer_address,
        a.full_name AS cashier_name
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     INNER JOIN admins a ON a.id = s.admin_id
     WHERE s.id = :id
     LIMIT 1"
);
$saleStmt->execute([':id' => $saleId]);
$sale = $saleStmt->fetch();

if (!$sale) {
    set_flash('danger', 'Invoice not found.');
    redirect('/modules/pos/index.php');
}

$itemsStmt = $pdo->prepare(
    "SELECT
        si.quantity,
        si.unit_price,
        si.line_total,
        pv.size,
        pv.colour,
        pv.sku_variant,
        p.name AS product_name,
        p.product_code
     FROM sale_items si
     INNER JOIN product_variants pv ON pv.id = si.variant_id
     INNER JOIN products p ON p.id = pv.product_id
     WHERE si.sale_id = :sale_id
     ORDER BY si.id ASC"
);
$itemsStmt->execute([':sale_id' => $saleId]);
$saleItems = $itemsStmt->fetchAll();

$taxableValue = max(0.0, (float) $sale['subtotal'] - (float) $sale['discount_amount']);

$pageTitle  = 'Invoice ' . (string) $sale['invoice_no'];
$activePage = 'pos';

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header vf-no-print">
  <div>
    <h2 class="vf-page-title">Tax Invoice <span class="vf-mono"><?= e((string) $sale['invoice_no']) ?></span></h2>
    <p class="vf-page-subtitle">Generated on <?= e(date('d M Y, h:i A', strtotime((string) $sale['sale_date']))) ?></p>
  </div>
  <div class="d-flex gap-2">
    <a href="<?= e(app_url('/modules/pos/index.php')) ?>" class="btn vf-btn-secondary btn-sm">New Sale (POS)</a>
    <button type="button" class="btn vf-btn-primary btn-sm" onclick="window.print()">Print Invoice</button>
  </div>
</div>

<section class="vf-card vf-invoice-sheet">
  <div class="vf-card-body p-4 p-md-5">
    <!-- Invoice Header -->
    <div class="row pb-4 mb-4 border-bottom align-items-start">
      <div class="col-md-7">
        <h2 class="h4 fw-bold mb-1"><?= e((string) $shopSettings['shop_name']) ?></h2>
        <?php if (!empty($shopSettings['tagline'])): ?>
          <div class="small text-muted mb-2"><?= e((string) $shopSettings['tagline']) ?></div>
        <?php endif; ?>
        <div class="small text-secondary">
          <?= e((string) $shopSettings['address']) ?>,
          <?= e((string) $shopSettings['city']) ?>,
          <?= e((string) $shopSettings['state']) ?> &ndash; <?= e((string) $shopSettings['pincode']) ?>
        </div>
        <div class="small text-secondary">
          Phone: <?= e((string) $shopSettings['phone']) ?>
          &middot; Email: <?= e((string) $shopSettings['email']) ?>
        </div>
        <?php if (!empty($shopSettings['gstin'])): ?>
          <div class="small fw-medium mt-1">GSTIN: <span class="vf-mono"><?= e((string) $shopSettings['gstin']) ?></span></div>
        <?php endif; ?>
      </div>

      <div class="col-md-5 text-md-end mt-3 mt-md-0">
        <div class="small text-muted fw-semibold">TAX INVOICE</div>
        <div class="h5 vf-mono fw-bold mt-1 mb-2"><?= e((string) $sale['invoice_no']) ?></div>
        <div class="small text-secondary">Date: <span class="vf-mono"><?= e(date('d M Y, h:i A', strtotime((string) $sale['sale_date']))) ?></span></div>
        <div class="small text-secondary">Payment: <strong><?= e((string) $sale['payment_method']) ?></strong> &middot; <?= e((string) $sale['payment_status']) ?></div>
        <div class="small text-secondary">Billed by: <?= e((string) $sale['cashier_name']) ?></div>
      </div>
    </div>

    <!-- Bill To -->
    <div class="mb-4">
      <div class="small text-muted fw-semibold mb-1">Billed To</div>
      <div class="fw-semibold"><?= e((string) $sale['customer_name']) ?></div>
      <?php if (!empty($sale['customer_mobile'])): ?>
        <div class="small text-secondary">Mobile: <span class="vf-mono"><?= e((string) $sale['customer_mobile']) ?></span></div>
      <?php endif; ?>
      <?php if (!empty($sale['customer_address'])): ?>
        <div class="small text-secondary"><?= e((string) $sale['customer_address']) ?></div>
      <?php endif; ?>
    </div>

    <!-- Line Items -->
    <div class="vf-table-wrap border rounded mb-4">
      <table class="vf-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Garment Description</th>
            <th>Size / Colour</th>
            <th class="text-end">Qty</th>
            <th class="text-end">Unit Price</th>
            <th class="text-end">Amount</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($saleItems as $idx => $item): ?>
            <tr>
              <td class="vf-mono text-muted"><?= $idx + 1 ?></td>
              <td>
                <div class="fw-medium"><?= e((string) $item['product_name']) ?></div>
                <div class="small text-muted vf-mono"><?= e((string) $item['sku_variant']) ?></div>
              </td>
              <td>
                <span class="vf-mono fw-medium"><?= e((string) $item['size']) ?></span>
                <span class="text-muted">&middot;</span>
                <span><?= e((string) $item['colour']) ?></span>
              </td>
              <td class="text-end vf-mono"><?= (int) $item['quantity'] ?></td>
              <td class="text-end vf-mono"><?= e(format_inr((float) $item['unit_price'])) ?></td>
              <td class="text-end vf-mono fw-medium"><?= e(format_inr((float) $item['line_total'])) ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>

    <!-- Totals Summary -->
    <div class="row justify-content-end">
      <div class="col-md-5">
        <div class="vf-bill-summary">
          <div class="vf-bill-row">
            <span class="text-muted">Subtotal</span>
            <span class="vf-mono"><?= e(format_inr((float) $sale['subtotal'])) ?></span>
          </div>
          <?php if ((float) $sale['discount_amount'] > 0): ?>
            <div class="vf-bill-row">
              <span class="text-muted">
                Discount
                <?= $sale['discount_type'] === 'percent' ? '(' . e(number_format((float) $sale['discount_value'], 1)) . '%)' : '' ?>
              </span>
              <span class="vf-mono">-<?= e(format_inr((float) $sale['discount_amount'])) ?></span>
            </div>
          <?php endif; ?>
          <div class="vf-bill-row">
            <span class="text-muted">Taxable Value</span>
            <span class="vf-mono"><?= e(format_inr($taxableValue)) ?></span>
          </div>
          <div class="vf-bill-row">
            <span class="text-muted">GST (<?= e(number_format((float) $sale['gst_rate'], 2)) ?>%)</span>
            <span class="vf-mono"><?= e(format_inr((float) $sale['gst_amount'])) ?></span>
          </div>
          <div class="vf-bill-row vf-bill-grand">
            <span>Grand Total (INR)</span>
            <span class="vf-mono"><?= e(format_inr((float) $sale['grand_total'])) ?></span>
          </div>
        </div>
      </div>
    </div>

    <?php if (!empty($shopSettings['receipt_footer'])): ?>
      <div class="mt-5 pt-3 border-top small text-muted text-center">
        <?= e((string) $shopSettings['receipt_footer']) ?>
      </div>
    <?php endif; ?>
  </div>
</section>

<?php require_once dirname(__DIR__, 2) . '/includes/footer.php'; ?>
