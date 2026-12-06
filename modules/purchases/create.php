<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/purchases/create.php
 * Module 7: Record New Stock Purchase (Atomic Stock Replenishment)
 * ============================================================================
 *
 * BCA Academic Explanation — Atomic Stock Increment:
 * --------------------------------------------------
 * Recording an inbound wholesale shipment modifies THREE tables inside a
 * single PDO transaction:
 *   1. INSERT INTO `purchases` (supplier, purchase_no, subtotal, tax, total)
 *   2. INSERT INTO `purchase_items` (variant_id, quantity, unit_cost, line_total)
 *   3. UPDATE `product_variants` SET stock_quantity = stock_quantity + :qty
 *
 * If any line fails validation or database insertion, `rollBack()` ensures
 * inventory is never incremented without a matching purchase order record.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$pdo          = get_db();
$admin        = current_admin();
$shopSettings = get_shop_settings();
$errors       = [];

$suppliers = $pdo->query('SELECT id, company_name, city FROM suppliers ORDER BY company_name ASC')->fetchAll();

$variants = $pdo->query(
    "SELECT
        pv.id,
        pv.sku_variant,
        pv.size,
        pv.colour,
        pv.stock_quantity,
        p.name AS product_name,
        p.purchase_price
     FROM product_variants pv
     INNER JOIN products p ON p.id = pv.product_id
     WHERE p.status = 'active'
     ORDER BY p.name ASC, FIELD(pv.size, 'S', 'M', 'L', 'XL', 'XXL'), pv.colour ASC"
)->fetchAll();

$formData = [
    'supplier_id'         => (int) ($_POST['supplier_id'] ?? ($suppliers[0]['id'] ?? 0)),
    'supplier_invoice_no' => trim((string) ($_POST['supplier_invoice_no'] ?? '')),
    'purchase_date'       => (string) ($_POST['purchase_date'] ?? date('Y-m-d')),
    'tax_rate'            => (float) ($_POST['tax_rate'] ?? $shopSettings['default_gst_rate']),
    'payment_status'      => (string) ($_POST['payment_status'] ?? 'Paid'),
    'notes'               => trim((string) ($_POST['notes'] ?? '')),
];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verify_csrf((string) ($_POST['csrf_token'] ?? ''))) {
        $errors[] = 'Security token mismatch. Please try again.';
    }

    if ($formData['supplier_id'] <= 0) {
        $errors[] = 'Please select a supplier.';
    }
    if (!in_array($formData['payment_status'], ['Paid', 'Partial', 'Pending'], true)) {
        $formData['payment_status'] = 'Paid';
    }
    $formData['tax_rate'] = max(0.0, min(28.0, $formData['tax_rate']));

    $vIds   = $_POST['variant_id'] ?? [];
    $qtys   = $_POST['quantity'] ?? [];
    $costs  = $_POST['unit_cost'] ?? [];
    $lines  = [];
    $subtotal = 0.0;

    for ($i = 0, $n = count($vIds); $i < $n; $i++) {
        $vid  = (int) ($vIds[$i] ?? 0);
        $qty  = (int) ($qtys[$i] ?? 0);
        $cost = (float) ($costs[$i] ?? -1);

        if ($vid <= 0) {
            continue;
        }
        if ($qty <= 0) {
            $errors[] = 'Purchase quantity must be at least 1 for every selected variant.';
            continue;
        }
        if ($cost < 0) {
            $errors[] = 'Unit purchase cost cannot be negative.';
            continue;
        }

        $lineTotal = round($qty * $cost, 2);
        $subtotal  = round($subtotal + $lineTotal, 2);
        $lines[]   = [
            'variant_id' => $vid,
            'quantity'   => $qty,
            'unit_cost'  => round($cost, 2),
            'line_total' => $lineTotal,
        ];
    }

    if (empty($lines)) {
        $errors[] = 'Add at least one garment variant to record a stock purchase.';
    }

    if (empty($errors)) {
        $taxAmount   = round($subtotal * ($formData['tax_rate'] / 100.0), 2);
        $totalAmount = round($subtotal + $taxAmount, 2);

        try {
            $pdo->beginTransaction();

            // Generate unique PO number: PO-YYYYMMDD-XXX
            $datePart = date('Ymd', strtotime($formData['purchase_date']) ?: time());
            $nextSeq  = (int) $pdo->query('SELECT COALESCE(MAX(id), 0) + 1 FROM purchases')->fetchColumn();
            $poNumber = sprintf('PO-%s-%03d', $datePart, $nextSeq);

            $insPo = $pdo->prepare(
                'INSERT INTO purchases
                 (purchase_no, supplier_id, admin_id, supplier_invoice_no, purchase_date, subtotal, tax_amount, total_amount, payment_status, notes)
                 VALUES
                 (:purchase_no, :supplier_id, :admin_id, :supplier_invoice_no, :purchase_date, :subtotal, :tax_amount, :total_amount, :payment_status, :notes)'
            );
            $insPo->execute([
                ':purchase_no'         => $poNumber,
                ':supplier_id'         => $formData['supplier_id'],
                ':admin_id'            => $admin['id'],
                ':supplier_invoice_no' => $formData['supplier_invoice_no'] !== '' ? $formData['supplier_invoice_no'] : null,
                ':purchase_date'       => $formData['purchase_date'],
                ':subtotal'            => $subtotal,
                ':tax_amount'          => $taxAmount,
                ':total_amount'        => $totalAmount,
                ':payment_status'      => $formData['payment_status'],
                ':notes'               => $formData['notes'] !== '' ? $formData['notes'] : null,
            ]);
            $purchaseId = (int) $pdo->lastInsertId();

            $insLine = $pdo->prepare(
                'INSERT INTO purchase_items (purchase_id, variant_id, quantity, unit_cost, line_total)
                 VALUES (:purchase_id, :variant_id, :quantity, :unit_cost, :line_total)'
            );
            $incStock = $pdo->prepare(
                'UPDATE product_variants SET stock_quantity = stock_quantity + :qty WHERE id = :vid'
            );

            foreach ($lines as $line) {
                $insLine->execute([
                    ':purchase_id' => $purchaseId,
                    ':variant_id'  => $line['variant_id'],
                    ':quantity'    => $line['quantity'],
                    ':unit_cost'   => $line['unit_cost'],
                    ':line_total'  => $line['line_total'],
                ]);
                $incStock->execute([
                    ':qty' => $line['quantity'],
                    ':vid' => $line['variant_id'],
                ]);
            }

            $pdo->commit();
            set_flash('success', "Purchase order {$poNumber} recorded and inventory stock increased automatically.");
            redirect('/modules/purchases/view.php?id=' . $purchaseId);
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log('[VastraFlow Purchase Save Error] ' . $e->getMessage());
            $errors[] = 'Unable to save purchase order. Transaction rolled back.';
        }
    }
}

$pageTitle   = 'Record Stock Purchase';
$activePage  = 'purchases';
$pageScripts = ['/assets/js/purchases.js'];

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header">
  <div>
    <h2 class="vf-page-title">Record New Stock Purchase</h2>
    <p class="vf-page-subtitle">Add incoming garments from a supplier; variant inventory increases automatically on save.</p>
  </div>
  <a href="<?= e(app_url('/modules/purchases/index.php')) ?>" class="btn vf-btn-secondary btn-sm">Back to Purchases</a>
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

<form method="POST" action="<?= e(app_url('/modules/purchases/create.php')) ?>">
  <?= csrf_field() ?>

  <section class="vf-card mb-4">
    <div class="vf-card-header"><h3 class="vf-card-title">Purchase Order Details</h3></div>
    <div class="vf-card-body">
      <div class="row g-3">
        <div class="col-md-4">
          <label for="supplier_id" class="form-label">Supplier *</label>
          <select class="form-select" id="supplier_id" name="supplier_id" required>
            <option value="">Select Supplier</option>
            <?php foreach ($suppliers as $sp): ?>
              <option value="<?= (int) $sp['id'] ?>" <?= $formData['supplier_id'] === (int) $sp['id'] ? 'selected' : '' ?>>
                <?= e((string) $sp['company_name']) ?>
              </option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="col-md-3">
          <label for="supplier_invoice_no" class="form-label">Supplier Bill / Invoice Ref</label>
          <input type="text" class="form-control vf-mono" id="supplier_invoice_no" name="supplier_invoice_no" value="<?= e($formData['supplier_invoice_no']) ?>" placeholder="e.g., STG-9012">
        </div>
        <div class="col-md-2">
          <label for="purchase_date" class="form-label">Purchase Date *</label>
          <input type="date" class="form-control vf-mono" id="purchase_date" name="purchase_date" value="<?= e($formData['purchase_date']) ?>" required>
        </div>
        <div class="col-md-3">
          <label for="payment_status" class="form-label">Payment Status</label>
          <select class="form-select" id="payment_status" name="payment_status">
            <option value="Paid" <?= $formData['payment_status'] === 'Paid' ? 'selected' : '' ?>>Paid</option>
            <option value="Partial" <?= $formData['payment_status'] === 'Partial' ? 'selected' : '' ?>>Partial</option>
            <option value="Pending" <?= $formData['payment_status'] === 'Pending' ? 'selected' : '' ?>>Pending</option>
          </select>
        </div>
        <div class="col-md-3">
          <label for="tax_rate" class="form-label">Input GST / Tax (%)</label>
          <input type="number" step="0.5" min="0" max="28" class="form-control vf-mono text-end" id="tax_rate" name="tax_rate" value="<?= e(number_format($formData['tax_rate'], 2, '.', '')) ?>">
        </div>
        <div class="col-md-9">
          <label for="notes" class="form-label">Shipment Notes</label>
          <input type="text" class="form-control" id="notes" name="notes" value="<?= e($formData['notes']) ?>" placeholder="e.g., Festive winter restock lot">
        </div>
      </div>
    </div>
  </section>

  <section class="vf-card">
    <div class="vf-card-header">
      <div>
        <h3 class="vf-card-title">Purchased Garment Variants</h3>
        <div class="small text-muted">Each row increments the chosen variant's stock automatically.</div>
      </div>
      <button type="button" class="btn vf-btn-secondary btn-sm" id="vfAddPoRowBtn">+ Add Item Row</button>
    </div>
    <div class="vf-table-wrap">
      <table class="vf-table">
        <thead>
          <tr>
            <th>Product Variant (Size / Colour / Current Stock)</th>
            <th style="width: 110px;" class="text-end">Qty</th>
            <th style="width: 150px;" class="text-end">Unit Cost (₹)</th>
            <th style="width: 150px;" class="text-end">Line Total</th>
            <th style="width: 54px;"></th>
          </tr>
        </thead>
        <tbody id="vfPoRowsBody">
          <tr class="vf-po-row">
            <td>
              <select class="form-select form-select-sm vf-po-variant-select" name="variant_id[]" required>
                <option value="">Select Garment Variant...</option>
                <?php foreach ($variants as $v): ?>
                  <option value="<?= (int) $v['id'] ?>" data-cost="<?= e(number_format((float) $v['purchase_price'], 2, '.', '')) ?>">
                    <?= e((string) $v['product_name']) ?> — <?= e((string) $v['size']) ?> / <?= e((string) $v['colour']) ?> (In stock: <?= (int) $v['stock_quantity'] ?>)
                  </option>
                <?php endforeach; ?>
              </select>
            </td>
            <td>
              <input type="number" min="1" class="form-control form-control-sm text-end vf-mono vf-po-qty" name="quantity[]" value="10" required>
            </td>
            <td>
              <input type="number" step="0.01" min="0" class="form-control form-control-sm text-end vf-mono vf-po-cost" name="unit_cost[]" value="0.00" required>
            </td>
            <td class="text-end vf-mono fw-medium vf-po-line-total">₹0.00</td>
            <td class="text-end">
              <button type="button" class="btn vf-btn-danger-outline btn-sm py-1 px-2 vf-remove-po-row">&times;</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="vf-card-body border-top" style="background: var(--vf-surface-subtle);">
      <div class="row justify-content-end">
        <div class="col-md-5">
          <div class="vf-bill-summary border-0 pt-0">
            <div class="vf-bill-row">
              <span class="text-muted">Purchase Subtotal</span>
              <span class="vf-mono" id="vfPoSubtotal">₹0.00</span>
            </div>
            <div class="vf-bill-row">
              <span class="text-muted">Input GST (<span id="vfPoTaxLabel"><?= e(number_format($formData['tax_rate'], 2)) ?></span>%)</span>
              <span class="vf-mono" id="vfPoTax">₹0.00</span>
            </div>
            <div class="vf-bill-row vf-bill-grand">
              <span>Total Purchase Cost</span>
              <span class="vf-mono" id="vfPoGrandTotal">₹0.00</span>
            </div>
          </div>
          <button type="submit" class="btn vf-btn-primary w-100 py-2 mt-3">
            Save Purchase &amp; Restock Inventory
          </button>
        </div>
      </div>
    </div>
  </section>
</form>

<?php require_once dirname(__DIR__, 2) . '/includes/footer.php'; ?>
