<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/returns/index.php
 * Module 8: Returns & Size Exchanges History + Condition Audit
 * ============================================================================
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$pdo        = get_db();
$typeFilter = (string) ($_GET['type'] ?? 'all');
$search     = trim((string) ($_GET['q'] ?? ''));

$whereParts = [];
$params     = [];

if (in_array($typeFilter, ['Return', 'Exchange'], true)) {
    $whereParts[]    = 'r.return_type = :rtype';
    $params[':rtype'] = $typeFilter;
}
if ($search !== '') {
    $whereParts[] = '(r.return_no LIKE :q1 OR s.invoice_no LIKE :q2 OR COALESCE(c.full_name, "") LIKE :q3 OR r.reason LIKE :q4)';
    $like = '%' . $search . '%';
    $params[':q1'] = $like;
    $params[':q2'] = $like;
    $params[':q3'] = $like;
    $params[':q4'] = $like;
}

$whereSql = $whereParts ? ('WHERE ' . implode(' AND ', $whereParts)) : '';

$sql = "SELECT
            r.id,
            r.return_no,
            r.sale_id,
            r.return_type,
            r.refund_amount,
            r.exchange_difference,
            r.reason,
            r.return_date,
            s.invoice_no,
            COALESCE(c.full_name, 'Walk-in Customer') AS customer_name,
            a.full_name AS processed_by
        FROM returns r
        INNER JOIN sales s ON s.id = r.sale_id
        LEFT JOIN customers c ON c.id = s.customer_id
        INNER JOIN admins a ON a.id = r.admin_id
        {$whereSql}
        ORDER BY r.return_date DESC, r.id DESC";

$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$returns = $stmt->fetchAll();

// Batch load return_items for displayed returns to avoid N+1 queries
$itemsByReturn = [];
if (!empty($returns)) {
    $ids          = array_map(static fn (array $r): int => (int) $r['id'], $returns);
    $placeholders = implode(',', array_fill(0, count($ids), '?'));
    $itemStmt     = $pdo->prepare(
        "SELECT
            ri.return_id,
            ri.quantity,
            ri.item_condition,
            ri.refund_line_amount,
            op.name AS orig_product_name,
            ov.size AS orig_size,
            ov.colour AS orig_colour,
            ep.name AS exch_product_name,
            ev.size AS exch_size,
            ev.colour AS exch_colour
         FROM return_items ri
         INNER JOIN product_variants ov ON ov.id = ri.original_variant_id
         INNER JOIN products op ON op.id = ov.product_id
         LEFT JOIN product_variants ev ON ev.id = ri.exchange_variant_id
         LEFT JOIN products ep ON ep.id = ev.product_id
         WHERE ri.return_id IN ({$placeholders})
         ORDER BY ri.id ASC"
    );
    $itemStmt->execute($ids);
    foreach ($itemStmt->fetchAll() as $row) {
        $itemsByReturn[(int) $row['return_id']][] = $row;
    }
}

$summary = $pdo->query(
    "SELECT
        COUNT(*) AS total_records,
        SUM(CASE WHEN return_type = 'Return' THEN 1 ELSE 0 END) AS total_returns,
        SUM(CASE WHEN return_type = 'Exchange' THEN 1 ELSE 0 END) AS total_exchanges,
        COALESCE(SUM(refund_amount), 0) AS total_refunded,
        (SELECT COALESCE(SUM(quantity), 0) FROM return_items WHERE item_condition = 'Resalable') AS restocked_units,
        (SELECT COALESCE(SUM(quantity), 0) FROM return_items WHERE item_condition = 'Damaged') AS damaged_units
     FROM returns"
)->fetch() ?: [
    'total_records'   => 0,
    'total_returns'   => 0,
    'total_exchanges' => 0,
    'total_refunded'  => 0,
    'restocked_units' => 0,
    'damaged_units'   => 0,
];

$pageTitle  = 'Returns & Exchanges';
$activePage = 'returns';

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header">
  <div>
    <h2 class="vf-page-title">Returns &amp; Exchanges</h2>
    <p class="vf-page-subtitle">
      Process garment returns, size/colour exchanges, customer refunds, and condition-aware inventory updates.
    </p>
  </div>
  <a href="<?= e(app_url('/modules/returns/create.php')) ?>" class="btn vf-btn-primary btn-sm">
    Process Return / Exchange
  </a>
</div>

<section class="vf-kpi-grid mb-4" aria-label="Returns summary">
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Total Processed</div>
    <div class="vf-kpi-value"><?= (int) $summary['total_records'] ?></div>
    <div class="vf-kpi-meta"><?= (int) $summary['total_returns'] ?> returns &middot; <?= (int) $summary['total_exchanges'] ?> exchanges</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Total Refunded</div>
    <div class="vf-kpi-value"><?= e(format_inr((float) $summary['total_refunded'])) ?></div>
    <div class="vf-kpi-meta">Issued against customer invoices</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Restocked (Resalable)</div>
    <div class="vf-kpi-value vf-status-ok"><?= (int) $summary['restocked_units'] ?></div>
    <div class="vf-kpi-meta">Units returned to sellable stock</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Damaged Write-Offs</div>
    <div class="vf-kpi-value <?= (int) $summary['damaged_units'] > 0 ? 'vf-status-warn' : '' ?>">
      <?= (int) $summary['damaged_units'] ?>
    </div>
    <div class="vf-kpi-meta">Excluded from sellable stock</div>
  </div>
</section>

<section class="vf-card mb-4">
  <div class="vf-card-body py-3">
    <form method="GET" action="<?= e(app_url('/modules/returns/index.php')) ?>" class="row g-2 align-items-end">
      <div class="col-md-5">
        <label for="q" class="form-label">Search Return / Invoice / Customer</label>
        <input type="search" class="form-control" id="q" name="q" value="<?= e($search) ?>" placeholder="e.g., RET-2026, VF-2026, customer name...">
      </div>
      <div class="col-md-3">
        <label for="type" class="form-label">Transaction Type</label>
        <select class="form-select" id="type" name="type">
          <option value="all" <?= $typeFilter === 'all' ? 'selected' : '' ?>>All Types</option>
          <option value="Return" <?= $typeFilter === 'Return' ? 'selected' : '' ?>>Return (Refund)</option>
          <option value="Exchange" <?= $typeFilter === 'Exchange' ? 'selected' : '' ?>>Size / Colour Exchange</option>
        </select>
      </div>
      <div class="col-md-4 d-flex gap-2">
        <button type="submit" class="btn vf-btn-primary flex-grow-1">Apply Filter</button>
        <a href="<?= e(app_url('/modules/returns/index.php')) ?>" class="btn vf-btn-secondary">Reset</a>
      </div>
    </form>
  </div>
</section>

<section class="vf-card">
  <div class="vf-card-header">
    <h3 class="vf-card-title">Return &amp; Exchange Ledger</h3>
    <span class="small text-muted vf-mono"><?= count($returns) ?> record(s)</span>
  </div>
  <div class="vf-table-wrap">
    <table class="vf-table">
      <thead>
        <tr>
          <th>Return No</th>
          <th>Invoice &amp; Customer</th>
          <th>Type</th>
          <th>Garment Movement &amp; Condition</th>
          <th>Reason</th>
          <th class="text-end">Refund / Diff</th>
          <th>Date</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($returns)): ?>
          <tr>
            <td colspan="7" class="vf-empty-state">No returns or exchanges match the current filter.</td>
          </tr>
        <?php else: ?>
          <?php foreach ($returns as $ret): ?>
            <?php
              $lines = $itemsByReturn[(int) $ret['id']] ?? [];
              $isExchange = $ret['return_type'] === 'Exchange';
            ?>
            <tr>
              <td class="vf-mono fw-medium"><?= e((string) $ret['return_no']) ?></td>
              <td>
                <a href="<?= e(app_url('/modules/pos/invoice.php?id=' . (int) $ret['sale_id'])) ?>" class="vf-mono fw-medium text-decoration-none">
                  <?= e((string) $ret['invoice_no']) ?>
                </a>
                <div class="small text-muted"><?= e((string) $ret['customer_name']) ?></div>
              </td>
              <td class="<?= $isExchange ? 'vf-status-ok' : 'vf-status-warn' ?>">
                <?= e((string) $ret['return_type']) ?>
              </td>
              <td>
                <?php foreach ($lines as $ln): ?>
                  <div class="small mb-1">
                    <span class="fw-medium"><?= e((string) $ln['orig_product_name']) ?></span>
                    <span class="vf-mono text-muted">(<?= e((string) $ln['orig_size']) ?> / <?= e((string) $ln['orig_colour']) ?> &times; <?= (int) $ln['quantity'] ?>)</span>
                    <?php if (!empty($ln['exch_size'])): ?>
                      <span class="text-muted">&rarr;</span>
                      <span class="fw-medium"><?= e((string) $ln['exch_product_name']) ?></span>
                      <span class="vf-mono vf-status-ok">(<?= e((string) $ln['exch_size']) ?> / <?= e((string) $ln['exch_colour']) ?>)</span>
                    <?php endif; ?>
                    <span class="text-muted">&middot;</span>
                    <span class="<?= $ln['item_condition'] === 'Resalable' ? 'vf-status-ok' : 'vf-status-danger' ?>">
                      <?= e((string) $ln['item_condition']) ?>
                    </span>
                  </div>
                <?php endforeach; ?>
              </td>
              <td class="small text-muted"><?= e((string) $ret['reason']) ?></td>
              <td class="text-end vf-mono fw-medium">
                <?php if ($isExchange): ?>
                  <?php $diff = (float) $ret['exchange_difference']; ?>
                  <?= $diff == 0.0 ? 'Even Swap' : (($diff > 0 ? '+' : '') . e(format_inr($diff))) ?>
                <?php else: ?>
                  <span class="vf-status-danger">-<?= e(format_inr((float) $ret['refund_amount'])) ?></span>
                <?php endif; ?>
              </td>
              <td class="vf-mono small text-muted"><?= e(date('d M Y', strtotime((string) $ret['return_date']))) ?></td>
            </tr>
          <?php endforeach; ?>
        <?php endif; ?>
      </tbody>
    </table>
  </div>
</section>

<?php require_once dirname(__DIR__, 2) . '/includes/footer.php'; ?>
