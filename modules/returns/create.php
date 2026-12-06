<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/returns/create.php
 * Module 8: Process Customer Return or Size/Colour Exchange (Atomic Transaction)
 * ============================================================================
 *
 * BCA Academic Explanation — Condition-Aware Inventory Logic:
 * -----------------------------------------------------------
 * Every return or exchange executes inside a single MySQL PDO transaction:
 *   1. Validates returned quantity <= (original sold quantity - previously returned qty).
 *   2. Inserts a `returns` header (RET-YYYYMMDD-XXX) and `return_items` lines.
 *   3. Original returned garment:
 *        - If condition == 'Resalable' -> `stock_quantity = stock_quantity + qty`
 *        - If condition == 'Damaged'   -> stock is NOT incremented (write-off).
 *   4. If `return_type == 'Exchange'`:
 *        - Locks the chosen replacement variant (`SELECT ... FOR UPDATE`),
 *          ensures `stock_quantity >= qty` to prevent negative stock, and
 *          deducts `stock_quantity = stock_quantity - qty`.
 *   5. Updates `sales.payment_status` to 'Partially Refunded' or 'Refunded'
 *      for cash/UPI refunds.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$pdo            = get_db();
$admin          = current_admin();
$errors         = [];
$selectedSaleId = (int) ($_POST['sale_id'] ?? $_GET['sale_id'] ?? 0);

// Fetch recent invoices for selection
$recentSales = $pdo->query(
    "SELECT s.id, s.invoice_no, s.sale_date, s.grand_total, s.payment_status,
            COALESCE(c.full_name, 'Walk-in Customer') AS customer_name
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     ORDER BY s.sale_date DESC, s.id DESC
     LIMIT 60"
)->fetchAll();

// Fetch active in-stock variants for size/colour exchange selector
$exchangeVariants = $pdo->query(
    "SELECT pv.id, pv.product_id, pv.size, pv.colour, pv.sku_variant, pv.stock_quantity,
            p.name AS product_name, p.selling_price
     FROM product_variants pv
     INNER JOIN products p ON p.id = pv.product_id
     WHERE p.status = 'active' AND pv.stock_quantity > 0
     ORDER BY p.name ASC, FIELD(pv.size, 'S', 'M', 'L', 'XL', 'XXL'), pv.colour ASC"
)->fetchAll();

$saleHeader = null;
$saleItems  = [];

if ($selectedSaleId > 0) {
    $saleStmt = $pdo->prepare(
        "SELECT s.*, COALESCE(c.full_name, 'Walk-in Customer') AS customer_name, c.mobile AS customer_mobile
         FROM sales s
         LEFT JOIN customers c ON c.id = s.customer_id
         WHERE s.id = :id
         LIMIT 1"
    );
    $saleStmt->execute([':id' => $selectedSaleId]);
    $saleHeader = $saleStmt->fetch() ?: null;

    if ($saleHeader) {
        $itemsStmt = $pdo->prepare(
            "SELECT
                si.id AS sale_item_id,
                si.variant_id,
                si.quantity AS sold_qty,
                si.unit_price,
                si.line_total,
                pv.product_id,
                pv.size,
                pv.colour,
                pv.sku_variant,
                p.name AS product_name,
                COALESCE((SELECT SUM(ri.quantity) FROM return_items ri WHERE ri.sale_item_id = si.id), 0) AS already_returned
             FROM sale_items si
             INNER JOIN product_variants pv ON pv.id = si.variant_id
             INNER JOIN products p ON p.id = pv.product_id
             WHERE si.sale_id = :sid
             ORDER BY si.id ASC"
        );
        $itemsStmt->execute([':sid' => $selectedSaleId]);
        $saleItems = $itemsStmt->fetchAll();
    }
}

$returnType = (string) ($_POST['return_type'] ?? 'Return');
$reason     = trim((string) ($_POST['reason'] ?? ''));

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verify_csrf((string) ($_POST['csrf_token'] ?? ''))) {
        $errors[] = 'Security token mismatch. Please try again.';
    }
    if (!$saleHeader) {
        $errors[] = 'Please select a valid original sales invoice.';
    }
    if (!in_array($returnType, ['Return', 'Exchange'], true)) {
        $returnType = 'Return';
    }
    if ($reason === '' || mb_strlen($reason) < 4) {
        $errors[] = 'Please enter a brief reason for the return or exchange.';
    }

    $qtyInputs  = $_POST['return_qty'] ?? [];
    $condInputs = $_POST['item_condition'] ?? [];
    $exchInputs = $_POST['exchange_variant_id'] ?? [];

    $selectedLines = [];
    foreach ($saleItems as $si) {
        $siId      = (int) $si['sale_item_id'];
        $reqQty    = (int) ($qtyInputs[$siId] ?? 0);
        if ($reqQty <= 0) {
            continue;
        }
        $remaining = (int) $si['sold_qty'] - (int) $si['already_returned'];
        if ($reqQty > $remaining) {
            $errors[] = "Cannot return {$reqQty} unit(s) of {$si['product_name']} ({$si['size']}). Only {$remaining} unit(s) remain returnable.";
            continue;
        }
        $condition = (string) ($condInputs[$siId] ?? 'Resalable');
        if (!in_array($condition, ['Resalable', 'Damaged'], true)) {
            $condition = 'Resalable';
        }
        $exchVid = $returnType === 'Exchange' ? (int) ($exchInputs[$siId] ?? 0) : null;
        if ($returnType === 'Exchange' && ($exchVid === null || $exchVid <= 0)) {
            $errors[] = "Please select a replacement size/colour variant for {$si['product_name']} ({$si['size']}).";
            continue;
        }

        $selectedLines[] = [
            'sale_item_id'        => $siId,
            'original_variant_id' => (int) $si['variant_id'],
            'exchange_variant_id' => $exchVid,
            'quantity'            => $reqQty,
            'item_condition'      => $condition,
            'unit_price'          => (float) $si['unit_price'],
        ];
    }

    if (empty($selectedLines) && empty($errors)) {
        $errors[] = 'Set a return/exchange quantity of at least 1 on one or more invoice items.';
    }

    if (empty($errors) && $saleHeader) {
        try {
            $pdo->beginTransaction();

            // Re-verify remaining returnable qty inside the transaction
            $checkReturnedStmt = $pdo->prepare(
                'SELECT COALESCE(SUM(quantity), 0) FROM return_items WHERE sale_item_id = :si_id FOR UPDATE'
            );
            $saleItemLockStmt = $pdo->prepare(
                'SELECT quantity, unit_price FROM sale_items WHERE id = :si_id AND sale_id = :sid LIMIT 1 FOR UPDATE'
            );
            $lockVariantStmt = $pdo->prepare(
                'SELECT pv.id, pv.stock_quantity, p.selling_price, p.name, pv.size, pv.colour
                 FROM product_variants pv
                 INNER JOIN products p ON p.id = pv.product_id
                 WHERE pv.id = :vid
                 LIMIT 1
                 FOR UPDATE'
            );

            $subtotal       = (float) $saleHeader['subtotal'];
            $discountAmount = (float) $saleHeader['discount_amount'];
            $gstRate        = (float) $saleHeader['gst_rate'];
            $discountFactor = $subtotal > 0 ? max(0.0, ($subtotal - $discountAmount) / $subtotal) : 1.0;

            $totalRefund        = 0.0;
            $exchangeDiff       = 0.0;
            $preparedInserts    = [];
            $lockedReplVariants = [];
            $exchangeDemand     = [];

            foreach ($selectedLines as $line) {
                $saleItemLockStmt->execute([':si_id' => $line['sale_item_id'], ':sid' => $selectedSaleId]);
                $lockedSi = $saleItemLockStmt->fetch();
                if (!$lockedSi) {
                    throw new RuntimeException('Selected invoice item no longer exists.');
                }

                $checkReturnedStmt->execute([':si_id' => $line['sale_item_id']]);
                $alreadyReturned = (int) $checkReturnedStmt->fetchColumn();
                $remaining       = (int) $lockedSi['quantity'] - $alreadyReturned;
                if ($line['quantity'] > $remaining) {
                    throw new RuntimeException('Requested return quantity exceeds remaining returnable units.');
                }

                // Effective billed unit value (after proportional discount + GST)
                $netOrigUnit = round((float) $lockedSi['unit_price'] * $discountFactor * (1.0 + ($gstRate / 100.0)), 2);
                $lineRefund  = 0.0;

                if ($returnType === 'Return') {
                    $lineRefund  = round($netOrigUnit * $line['quantity'], 2);
                    $totalRefund = round($totalRefund + $lineRefund, 2);
                } else {
                    $replVid = (int) $line['exchange_variant_id'];
                    if (!isset($lockedReplVariants[$replVid])) {
                        $lockVariantStmt->execute([':vid' => $replVid]);
                        $fetchedRepl = $lockVariantStmt->fetch();
                        if (!$fetchedRepl) {
                            throw new RuntimeException('Selected replacement variant was not found.');
                        }
                        $lockedReplVariants[$replVid] = $fetchedRepl;
                    }
                    $repl = $lockedReplVariants[$replVid];
                    $exchangeDemand[$replVid] = ($exchangeDemand[$replVid] ?? 0) + (int) $line['quantity'];
                    if ((int) $repl['stock_quantity'] < $exchangeDemand[$replVid]) {
                        throw new RuntimeException(
                            "Insufficient stock for replacement {$repl['name']} ({$repl['size']} / {$repl['colour']}). Requested {$exchangeDemand[$replVid]}, only {$repl['stock_quantity']} in stock."
                        );
                    }
                    $netReplUnit  = round((float) $repl['selling_price'] * (1.0 + ($gstRate / 100.0)), 2);
                    $diff         = round(($netReplUnit - $netOrigUnit) * $line['quantity'], 2);
                    $exchangeDiff = round($exchangeDiff + $diff, 2);
                }

                $preparedInserts[] = [
                    'sale_item_id'        => $line['sale_item_id'],
                    'original_variant_id' => $line['original_variant_id'],
                    'exchange_variant_id' => $line['exchange_variant_id'],
                    'quantity'            => $line['quantity'],
                    'item_condition'      => $line['item_condition'],
                    'refund_line_amount'  => $lineRefund,
                ];
            }

            // Generate unique return number RET-YYYYMMDD-XXX
            $nextSeq  = (int) $pdo->query('SELECT COALESCE(MAX(id), 0) + 1 FROM returns')->fetchColumn();
            $returnNo = sprintf('RET-%s-%03d', date('Ymd'), $nextSeq);

            $insReturn = $pdo->prepare(
                'INSERT INTO returns (return_no, sale_id, admin_id, return_type, refund_amount, exchange_difference, reason)
                 VALUES (:return_no, :sale_id, :admin_id, :return_type, :refund_amount, :exchange_difference, :reason)'
            );
            $insReturn->execute([
                ':return_no'           => $returnNo,
                ':sale_id'             => $selectedSaleId,
                ':admin_id'            => $admin['id'],
                ':return_type'         => $returnType,
                ':refund_amount'       => $totalRefund,
                ':exchange_difference' => $exchangeDiff,
                ':reason'              => $reason,
            ]);
            $returnId = (int) $pdo->lastInsertId();

            $insItem = $pdo->prepare(
                'INSERT INTO return_items
                 (return_id, sale_item_id, original_variant_id, exchange_variant_id, quantity, item_condition, refund_line_amount)
                 VALUES
                 (:return_id, :sale_item_id, :orig_vid, :exch_vid, :qty, :cond, :refund_line)'
            );
            $incStock = $pdo->prepare(
                'UPDATE product_variants SET stock_quantity = stock_quantity + :qty WHERE id = :vid'
            );
            $decStock = $pdo->prepare(
                'UPDATE product_variants SET stock_quantity = stock_quantity - :qty WHERE id = :vid AND stock_quantity >= :qty_check'
            );

            foreach ($preparedInserts as $pi) {
                $insItem->execute([
                    ':return_id'   => $returnId,
                    ':sale_item_id'=> $pi['sale_item_id'],
                    ':orig_vid'    => $pi['original_variant_id'],
                    ':exch_vid'    => $pi['exchange_variant_id'],
                    ':qty'         => $pi['quantity'],
                    ':cond'        => $pi['item_condition'],
                    ':refund_line' => $pi['refund_line_amount'],
                ]);

                // Restock original variant ONLY if condition is Resalable
                if ($pi['item_condition'] === 'Resalable') {
                    $incStock->execute([
                        ':qty' => $pi['quantity'],
                        ':vid' => $pi['original_variant_id'],
                    ]);
                }

                // Deduct replacement variant stock on Exchange
                if ($returnType === 'Exchange' && $pi['exchange_variant_id'] !== null) {
                    $decStock->execute([
                        ':qty'       => $pi['quantity'],
                        ':vid'       => $pi['exchange_variant_id'],
                        ':qty_check' => $pi['quantity'],
                    ]);
                    if ($decStock->rowCount() !== 1) {
                        throw new RuntimeException('Replacement variant stock changed concurrently. Transaction cancelled.');
                    }
                }
            }

            // Update original sale payment_status when refund is issued
            if ($returnType === 'Return' && $totalRefund > 0) {
                $qtyTotalsStmt = $pdo->prepare(
                    'SELECT
                        (SELECT COALESCE(SUM(quantity), 0) FROM sale_items WHERE sale_id = :s1) AS sold_total,
                        (SELECT COALESCE(SUM(ri.quantity), 0)
                         FROM return_items ri
                         INNER JOIN returns r ON r.id = ri.return_id
                         WHERE r.sale_id = :s2 AND r.return_type = "Return") AS returned_total'
                );
                $qtyTotalsStmt->execute([':s1' => $selectedSaleId, ':s2' => $selectedSaleId]);
                $totals = $qtyTotalsStmt->fetch();
                $newStatus = ((int) $totals['returned_total'] >= (int) $totals['sold_total'])
                    ? 'Refunded'
                    : 'Partially Refunded';

                $updSale = $pdo->prepare('UPDATE sales SET payment_status = :st WHERE id = :sid');
                $updSale->execute([':st' => $newStatus, ':sid' => $selectedSaleId]);
            }

            $pdo->commit();
            set_flash('success', "{$returnType} {$returnNo} processed and inventory updated accurately.");
            redirect('/modules/returns/index.php');
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            $errors[] = $e instanceof RuntimeException
                ? $e->getMessage()
                : 'Unable to process return/exchange. Transaction rolled back.';
            if (!($e instanceof RuntimeException)) {
                error_log('[VastraFlow Return Error] ' . $e->getMessage());
            }
        }
    }
}

$pageTitle   = 'Process Return / Exchange';
$activePage  = 'returns';
$pageScripts = ['/assets/js/returns.js'];

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header">
  <div>
    <h2 class="vf-page-title">Process Return or Size Exchange</h2>
    <p class="vf-page-subtitle">Select an original invoice, specify returned condition, and optionally issue a size/colour swap.</p>
  </div>
  <a href="<?= e(app_url('/modules/returns/index.php')) ?>" class="btn vf-btn-secondary btn-sm">Back to Returns</a>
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

<section class="vf-card mb-4">
  <div class="vf-card-header"><h3 class="vf-card-title">Step 1: Select Original Sales Invoice</h3></div>
  <div class="vf-card-body">
    <form method="GET" action="<?= e(app_url('/modules/returns/create.php')) ?>" class="row g-2 align-items-end">
      <div class="col-md-9">
        <label for="sale_id" class="form-label">Sales Invoice</label>
        <select class="form-select" id="sale_id" name="sale_id" required>
          <option value="">Choose an invoice to return or exchange...</option>
          <?php foreach ($recentSales as $rs): ?>
            <option value="<?= (int) $rs['id'] ?>" <?= $selectedSaleId === (int) $rs['id'] ? 'selected' : '' ?>>
              <?= e((string) $rs['invoice_no']) ?> — <?= e((string) $rs['customer_name']) ?> (<?= e(date('d M Y', strtotime((string) $rs['sale_date']))) ?> &middot; <?= e(format_inr((float) $rs['grand_total'])) ?> &middot; <?= e((string) $rs['payment_status']) ?>)
            </option>
          <?php endforeach; ?>
        </select>
      </div>
      <div class="col-md-3">
        <button type="submit" class="btn vf-btn-primary w-100">Load Invoice Items</button>
      </div>
    </form>
  </div>
</section>

<?php if ($saleHeader): ?>
  <?php
    $subtotalVal  = (float) $saleHeader['subtotal'];
    $discAmtVal   = (float) $saleHeader['discount_amount'];
    $gstRateVal   = (float) $saleHeader['gst_rate'];
    $discFactor   = $subtotalVal > 0 ? max(0.0, ($subtotalVal - $discAmtVal) / $subtotalVal) : 1.0;
  ?>
  <form method="POST" action="<?= e(app_url('/modules/returns/create.php')) ?>" id="vfReturnForm" data-gst-rate="<?= e((string) $gstRateVal) ?>" data-discount-factor="<?= e((string) $discFactor) ?>">
    <?= csrf_field() ?>
    <input type="hidden" name="sale_id" value="<?= (int) $saleHeader['id'] ?>">

    <section class="vf-card mb-4">
      <div class="vf-card-header">
        <div>
          <h3 class="vf-card-title">Step 2: Configure Return / Exchange</h3>
          <div class="small text-muted">
            Invoice <span class="vf-mono fw-medium"><?= e((string) $saleHeader['invoice_no']) ?></span> &middot;
            Customer: <strong><?= e((string) $saleHeader['customer_name']) ?></strong> &middot;
            GST <?= number_format($gstRateVal, 2) ?>%
          </div>
        </div>
        <div class="vf-segmented" role="group" aria-label="Return type">
          <input type="radio" class="btn-check" name="return_type" id="vfTypeReturn" value="Return" <?= $returnType === 'Return' ? 'checked' : '' ?>>
          <label class="vf-segmented-btn <?= $returnType === 'Return' ? 'is-active' : '' ?>" for="vfTypeReturn" data-return-type-btn="Return">Return (Refund)</label>

          <input type="radio" class="btn-check" name="return_type" id="vfTypeExchange" value="Exchange" <?= $returnType === 'Exchange' ? 'checked' : '' ?>>
          <label class="vf-segmented-btn <?= $returnType === 'Exchange' ? 'is-active' : '' ?>" for="vfTypeExchange" data-return-type-btn="Exchange">Size / Colour Exchange</label>
        </div>
      </div>

      <div class="vf-table-wrap">
        <table class="vf-table">
          <thead>
            <tr>
              <th>Original Garment Variant</th>
              <th class="text-end">Billed Qty</th>
              <th class="text-end">Returnable</th>
              <th style="width: 110px;" class="text-end">Qty</th>
              <th style="width: 150px;">Item Condition</th>
              <th class="vf-exchange-col <?= $returnType === 'Exchange' ? '' : 'd-none' ?>">Replacement Variant (Exchange)</th>
            </tr>
          </thead>
          <tbody>
            <?php foreach ($saleItems as $si): ?>
              <?php
                $siId      = (int) $si['sale_item_id'];
                $remaining = max(0, (int) $si['sold_qty'] - (int) $si['already_returned']);
                $netUnit   = round((float) $si['unit_price'] * $discFactor * (1.0 + ($gstRateVal / 100.0)), 2);
              ?>
              <tr class="vf-return-row" data-net-unit="<?= e(number_format($netUnit, 2, '.', '')) ?>">
                <td>
                  <div class="fw-medium"><?= e((string) $si['product_name']) ?></div>
                  <div class="small text-muted vf-mono">
                    <?= e((string) $si['size']) ?> / <?= e((string) $si['colour']) ?> &middot; Net <?= e(format_inr($netUnit)) ?>/unit
                  </div>
                </td>
                <td class="text-end vf-mono"><?= (int) $si['sold_qty'] ?></td>
                <td class="text-end vf-mono <?= $remaining > 0 ? 'vf-status-ok' : 'text-muted' ?>"><?= $remaining ?></td>
                <td>
                  <input
                    type="number"
                    min="0"
                    max="<?= $remaining ?>"
                    class="form-control form-control-sm text-end vf-mono vf-ret-qty"
                    name="return_qty[<?= $siId ?>]"
                    value="0"
                    <?= $remaining === 0 ? 'disabled' : '' ?>
                  >
                </td>
                <td>
                  <select class="form-select form-select-sm vf-ret-cond" name="item_condition[<?= $siId ?>]" <?= $remaining === 0 ? 'disabled' : '' ?>>
                    <option value="Resalable">Resalable (+Stock)</option>
                    <option value="Damaged">Damaged (No Restock)</option>
                  </select>
                </td>
                <td class="vf-exchange-col <?= $returnType === 'Exchange' ? '' : 'd-none' ?>">
                  <select class="form-select form-select-sm vf-ret-exch" name="exchange_variant_id[<?= $siId ?>]" <?= $remaining === 0 ? 'disabled' : '' ?>>
                    <option value="">Select Replacement Size / Colour...</option>
                    <?php foreach ($exchangeVariants as $ev): ?>
                      <?php
                        $sameProd = (int) $ev['product_id'] === (int) $si['product_id'];
                        $replNet  = round((float) $ev['selling_price'] * (1.0 + ($gstRateVal / 100.0)), 2);
                      ?>
                      <option value="<?= (int) $ev['id'] ?>" data-repl-net="<?= e(number_format($replNet, 2, '.', '')) ?>">
                        <?= $sameProd ? '[Same Garment] ' : '' ?><?= e((string) $ev['product_name']) ?> — <?= e((string) $ev['size']) ?> / <?= e((string) $ev['colour']) ?> (In stock: <?= (int) $ev['stock_quantity'] ?>)
                      </option>
                    <?php endforeach; ?>
                  </select>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>

      <div class="vf-card-body border-top" style="background: var(--vf-surface-subtle);">
        <div class="row g-3 align-items-end">
          <div class="col-md-7">
            <label for="reason" class="form-label">Return / Exchange Reason *</label>
            <input type="text" class="form-control" id="reason" name="reason" value="<?= e($reason) ?>" placeholder="e.g., Size exchange from M to L for better shoulder fit" required>
          </div>
          <div class="col-md-5">
            <div class="vf-bill-summary border-0 pt-0 mb-2">
              <div class="vf-bill-row vf-bill-grand">
                <span id="vfRetSummaryLabel"><?= $returnType === 'Exchange' ? 'Net Exchange Difference' : 'Estimated Refund (INR)' ?></span>
                <span class="vf-mono" id="vfRetSummaryAmount">₹0.00</span>
              </div>
            </div>
            <button type="submit" class="btn vf-btn-primary w-100 py-2">
              Confirm &amp; Update Inventory
            </button>
          </div>
        </div>
      </div>
    </section>
  </form>
<?php endif; ?>

<?php require_once dirname(__DIR__, 2) . '/includes/footer.php'; ?>
