<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/pos/checkout.php
 * Module 4: Atomic POS Sale Checkout API (PDO Transaction + Row Locking)
 * ============================================================================
 *
 * BCA Academic Explanation — Why Transactions & FOR UPDATE Locking Matter:
 * ------------------------------------------------------------------------
 * A retail sale modifies THREE tables (`sales`, `sale_items`, `product_variants`).
 * 1. `$pdo->beginTransaction()` ensures all-or-nothing execution.
 * 2. `SELECT ... FOR UPDATE` locks each variant row while we check stock
 *    (`stock_quantity >= requested_qty`), making negative inventory impossible
 *    even if two billing counters sell the last shirt simultaneously.
 * 3. Server-side price authority: unit prices and purchase cost snapshots are
 *    fetched directly from MySQL (`products`), never trusted from browser JSON.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

header('Content-Type: application/json; charset=UTF-8');

function json_response(int $statusCode, array $payload): never
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(405, ['ok' => false, 'error' => 'Method not allowed.']);
}

$rawBody = file_get_contents('php://input');
$data    = json_decode($rawBody !== false ? $rawBody : '', true);

if (!is_array($data)) {
    json_response(400, ['ok' => false, 'error' => 'Invalid JSON checkout payload.']);
}

$csrfHeader = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? ($data['csrf_token'] ?? '');
if (!verify_csrf((string) $csrfHeader)) {
    json_response(403, ['ok' => false, 'error' => 'Security token expired. Please reload the page.']);
}

$items = $data['items'] ?? [];
if (!is_array($items) || count($items) === 0) {
    json_response(422, ['ok' => false, 'error' => 'Your cart is empty. Add at least one garment before checkout.']);
}

$customerId    = isset($data['customer_id']) && (int) $data['customer_id'] > 0 ? (int) $data['customer_id'] : null;
$discountType  = in_array($data['discount_type'] ?? 'flat', ['flat', 'percent'], true) ? (string) $data['discount_type'] : 'flat';
$discountValue = max(0.0, (float) ($data['discount_value'] ?? 0));
$gstRate       = max(0.0, min(28.0, (float) ($data['gst_rate'] ?? get_shop_settings()['default_gst_rate'])));
$paymentMethod = in_array($data['payment_method'] ?? 'UPI', ['Cash', 'UPI', 'Card', 'Split'], true)
    ? (string) $data['payment_method']
    : 'UPI';
$notes         = trim((string) ($data['notes'] ?? ''));

// Consolidate duplicate variant IDs in cart payload
$requestedByVariant = [];
foreach ($items as $item) {
    $vid = (int) ($item['variant_id'] ?? 0);
    $qty = (int) ($item['quantity'] ?? 0);
    if ($vid <= 0 || $qty <= 0) {
        json_response(422, ['ok' => false, 'error' => 'Invalid cart item quantity or variant.']);
    }
    $requestedByVariant[$vid] = ($requestedByVariant[$vid] ?? 0) + $qty;
}

$pdo          = get_db();
$admin        = current_admin();
$shopSettings = get_shop_settings();

try {
    $pdo->beginTransaction();

    // Verify optional customer exists
    if ($customerId !== null) {
        $custCheck = $pdo->prepare('SELECT id FROM customers WHERE id = :id LIMIT 1');
        $custCheck->execute([':id' => $customerId]);
        if (!$custCheck->fetchColumn()) {
            throw new RuntimeException('Selected customer record was not found.');
        }
    }

    // Lock each variant row and compute authoritative server-side line totals
    $lockStmt = $pdo->prepare(
        "SELECT
            pv.id AS variant_id,
            pv.size,
            pv.colour,
            pv.stock_quantity,
            p.name AS product_name,
            p.selling_price,
            p.purchase_price,
            p.status
         FROM product_variants pv
         INNER JOIN products p ON p.id = pv.product_id
         WHERE pv.id = :vid
         FOR UPDATE"
    );

    $verifiedLines = [];
    $subtotal      = 0.0;

    foreach ($requestedByVariant as $vid => $qty) {
        $lockStmt->execute([':vid' => $vid]);
        $row = $lockStmt->fetch();

        if (!$row || $row['status'] !== 'active') {
            throw new RuntimeException('One of the garments in your cart is no longer active.');
        }

        $available = (int) $row['stock_quantity'];
        if ($available < $qty) {
            throw new RuntimeException(
                sprintf(
                    'Insufficient stock for %s (%s / %s). Requested %d, available %d.',
                    (string) $row['product_name'],
                    (string) $row['size'],
                    (string) $row['colour'],
                    $qty,
                    $available
                )
            );
        }

        $unitPrice = (float) $row['selling_price'];
        $costSnap  = (float) $row['purchase_price'];
        $lineTotal = round($unitPrice * $qty, 2);
        $subtotal  = round($subtotal + $lineTotal, 2);

        $verifiedLines[] = [
            'variant_id'          => $vid,
            'quantity'            => $qty,
            'unit_price'          => $unitPrice,
            'cost_price_snapshot' => $costSnap,
            'line_total'          => $lineTotal,
        ];
    }

    // Compute discount, taxable amount, GST, and final grand total on server
    if ($discountType === 'percent') {
        $clampedPct     = min(100.0, $discountValue);
        $discountAmount = round($subtotal * ($clampedPct / 100.0), 2);
        $discountValue  = $clampedPct;
    } else {
        $discountAmount = round(min($subtotal, $discountValue), 2);
        $discountValue  = $discountAmount;
    }

    $taxableAmount = round(max(0.0, $subtotal - $discountAmount), 2);
    $gstAmount     = round($taxableAmount * ($gstRate / 100.0), 2);
    $grandTotal    = round($taxableAmount + $gstAmount, 2);

    // Generate unique sequential daily invoice number (e.g., ST-20261206-0007)
    $prefix     = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) ($shopSettings['invoice_prefix'] ?? 'ST')));
    $datePart   = date('Ymd');
    $countToday = (int) $pdo->query('SELECT COUNT(*) FROM sales WHERE DATE(sale_date) = CURDATE()')->fetchColumn();
    $invoiceNo  = sprintf('%s-%s-%04d', $prefix !== '' ? $prefix : 'ST', $datePart, $countToday + 1);

    // Ensure uniqueness even under same-second edge cases
    $dupCheck = $pdo->prepare('SELECT COUNT(*) FROM sales WHERE invoice_no = :inv');
    $dupCheck->execute([':inv' => $invoiceNo]);
    if ((int) $dupCheck->fetchColumn() > 0) {
        $invoiceNo .= '-' . substr((string) time(), -3);
    }

    // 1. Insert sale invoice header
    $insSale = $pdo->prepare(
        'INSERT INTO sales
         (invoice_no, customer_id, admin_id, subtotal, discount_type, discount_value, discount_amount,
          gst_rate, gst_amount, grand_total, payment_method, payment_status, sale_date, notes)
         VALUES
         (:invoice_no, :customer_id, :admin_id, :subtotal, :discount_type, :discount_value, :discount_amount,
          :gst_rate, :gst_amount, :grand_total, :payment_method, :payment_status, NOW(), :notes)'
    );
    $insSale->execute([
        ':invoice_no'      => $invoiceNo,
        ':customer_id'     => $customerId,
        ':admin_id'        => $admin['id'],
        ':subtotal'        => $subtotal,
        ':discount_type'   => $discountType,
        ':discount_value'  => $discountValue,
        ':discount_amount' => $discountAmount,
        ':gst_rate'        => $gstRate,
        ':gst_amount'      => $gstAmount,
        ':grand_total'     => $grandTotal,
        ':payment_method'  => $paymentMethod,
        ':payment_status'  => 'Paid',
        ':notes'           => $notes !== '' ? $notes : null,
    ]);
    $saleId = (int) $pdo->lastInsertId();

    // 2. Insert sale_items and 3. Deduct variant stock safely
    $insItem = $pdo->prepare(
        'INSERT INTO sale_items
         (sale_id, variant_id, quantity, unit_price, cost_price_snapshot, line_total)
         VALUES
         (:sale_id, :variant_id, :quantity, :unit_price, :cost_price_snapshot, :line_total)'
    );
    $deductStock = $pdo->prepare(
        'UPDATE product_variants
         SET stock_quantity = stock_quantity - :qty
         WHERE id = :vid AND stock_quantity >= :qty_check'
    );

    foreach ($verifiedLines as $line) {
        $insItem->execute([
            ':sale_id'             => $saleId,
            ':variant_id'          => $line['variant_id'],
            ':quantity'            => $line['quantity'],
            ':unit_price'          => $line['unit_price'],
            ':cost_price_snapshot' => $line['cost_price_snapshot'],
            ':line_total'          => $line['line_total'],
        ]);

        $deductStock->execute([
            ':qty'       => $line['quantity'],
            ':vid'       => $line['variant_id'],
            ':qty_check' => $line['quantity'],
        ]);

        if ($deductStock->rowCount() !== 1) {
            throw new RuntimeException('Stock verification failed during deduction. Transaction rolled back.');
        }
    }

    $pdo->commit();

    json_response(200, [
        'ok'          => true,
        'sale_id'     => $saleId,
        'invoice_no'  => $invoiceNo,
        'grand_total' => $grandTotal,
        'invoice_url' => app_url('/modules/pos/invoice.php?id=' . $saleId),
    ]);
} catch (RuntimeException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    json_response(409, ['ok' => false, 'error' => $e->getMessage()]);
} catch (PDOException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[VastraFlow POS Checkout Error] ' . $e->getMessage());
    json_response(500, ['ok' => false, 'error' => 'Could not finalize sale due to a database error.']);
}
