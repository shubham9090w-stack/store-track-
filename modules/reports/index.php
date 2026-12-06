<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/reports/index.php
 * Module 9: Business Reports & Profitability Analytics
 * ============================================================================
 *
 * BCA Academic Explanation — Historical Gross Profit Calculation:
 * ---------------------------------------------------------------
 * Instead of multiplying sold units by today's `products.purchase_price`
 * (which could change over time), VastraFlow computes Cost of Goods Sold (COGS)
 * from `sale_items.cost_price_snapshot` recorded at checkout:
 *   Taxable Net Sales = SUM(line_total * ((subtotal - discount_amount) / subtotal))
 *   COGS              = SUM(quantity * cost_price_snapshot)
 *   Est. Gross Profit = Taxable Net Sales - COGS
 *   Gross Margin (%)  = (Est. Gross Profit / Taxable Net Sales) * 100
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$pdo    = get_db();
$period = (string) ($_GET['period'] ?? 'monthly');
$fromIn = trim((string) ($_GET['from'] ?? ''));
$toIn   = trim((string) ($_GET['to'] ?? ''));

$today = date('Y-m-d');
if (!in_array($period, ['daily', 'weekly', 'monthly', 'all', 'custom'], true)) {
    $period = 'monthly';
}

switch ($period) {
    case 'daily':
        $startDate   = $today;
        $endDate     = $today;
        $periodLabel = 'Daily Sales Report (' . date('d M Y') . ')';
        break;
    case 'weekly':
        $startDate   = date('Y-m-d', strtotime('-6 days'));
        $endDate     = $today;
        $periodLabel = 'Weekly Sales Report (Last 7 Days)';
        break;
    case 'all':
        $startDate   = '2000-01-01';
        $endDate     = $today;
        $periodLabel = 'All-Time Business Report';
        break;
    case 'custom':
        $startDate   = preg_match('/^\d{4}-\d{2}-\d{2}$/', $fromIn) ? $fromIn : date('Y-m-d', strtotime('-29 days'));
        $endDate     = preg_match('/^\d{4}-\d{2}-\d{2}$/', $toIn) ? $toIn : $today;
        if ($startDate > $endDate) {
            [$startDate, $endDate] = [$endDate, $startDate];
        }
        $periodLabel = 'Custom Report (' . date('d M Y', strtotime($startDate)) . ' – ' . date('d M Y', strtotime($endDate)) . ')';
        break;
    case 'monthly':
    default:
        $startDate   = date('Y-m-d', strtotime('-29 days'));
        $endDate     = $today;
        $periodLabel = 'Monthly Sales Report (Last 30 Days)';
        break;
}

$rangeStart = $startDate . ' 00:00:00';
$rangeEnd   = $endDate . ' 23:59:59';

// 1. Sales KPI summary for selected period
$salesKpiStmt = $pdo->prepare(
    "SELECT
        COUNT(*) AS invoice_count,
        COALESCE(SUM(grand_total), 0) AS total_billed,
        COALESCE(SUM(subtotal - discount_amount), 0) AS net_taxable_sales,
        COALESCE(SUM(gst_amount), 0) AS total_gst,
        COALESCE(SUM(discount_amount), 0) AS total_discount
     FROM sales
     WHERE sale_date BETWEEN :s AND :e"
);
$salesKpiStmt->execute([':s' => $rangeStart, ':e' => $rangeEnd]);
$salesKpi = $salesKpiStmt->fetch() ?: [
    'invoice_count'     => 0,
    'total_billed'      => 0,
    'net_taxable_sales' => 0,
    'total_gst'         => 0,
    'total_discount'    => 0,
];

// 2. Refunds issued in selected period
$refundStmt = $pdo->prepare(
    "SELECT COALESCE(SUM(refund_amount), 0) FROM returns WHERE return_date BETWEEN :s AND :e"
);
$refundStmt->execute([':s' => $rangeStart, ':e' => $rangeEnd]);
$periodRefunds = (float) $refundStmt->fetchColumn();

// 3. COGS & Estimated Gross Profit using cost_price_snapshot
$profitStmt = $pdo->prepare(
    "SELECT
        COALESCE(SUM(si.quantity), 0) AS units_sold,
        COALESCE(SUM(si.quantity * si.cost_price_snapshot), 0) AS total_cogs,
        COALESCE(SUM(
            si.line_total * (CASE WHEN s.subtotal > 0 THEN (s.subtotal - s.discount_amount) / s.subtotal ELSE 1 END)
        ), 0) AS net_item_revenue
     FROM sale_items si
     INNER JOIN sales s ON s.id = si.sale_id
     WHERE s.sale_date BETWEEN :s AND :e"
);
$profitStmt->execute([':s' => $rangeStart, ':e' => $rangeEnd]);
$profitRow = $profitStmt->fetch() ?: ['units_sold' => 0, 'total_cogs' => 0, 'net_item_revenue' => 0];

$totalBilled     = (float) $salesKpi['total_billed'];
$netTaxableSales = (float) $profitRow['net_item_revenue'];
$totalCogs       = (float) $profitRow['total_cogs'];
$estGrossProfit  = round($netTaxableSales - $totalCogs, 2);
$grossMarginPct  = $netTaxableSales > 0 ? round(($estGrossProfit / $netTaxableSales) * 100, 1) : 0.0;

// 4. Daily Revenue vs. Gross Profit time series for Chart.js
$trendStmt = $pdo->prepare(
    "SELECT
        DATE(s.sale_date) AS sale_day,
        COALESCE(SUM(
            si.line_total * (CASE WHEN s.subtotal > 0 THEN (s.subtotal - s.discount_amount) / s.subtotal ELSE 1 END)
        ), 0) AS net_sales,
        COALESCE(SUM(si.quantity * si.cost_price_snapshot), 0) AS day_cogs
     FROM sales s
     INNER JOIN sale_items si ON si.sale_id = s.id
     WHERE s.sale_date BETWEEN :s AND :e
     GROUP BY DATE(s.sale_date)
     ORDER BY sale_day ASC"
);
$trendStmt->execute([':s' => $rangeStart, ':e' => $rangeEnd]);
$trendData = [];
foreach ($trendStmt->fetchAll() as $tr) {
    $net   = round((float) $tr['net_sales'], 2);
    $cogs  = round((float) $tr['day_cogs'], 2);
    $trendData[] = [
        'label'  => date('d M', strtotime((string) $tr['sale_day'])),
        'sales'  => $net,
        'profit' => round($net - $cogs, 2),
    ];
}

// 5. Payment method distribution
$payStmt = $pdo->prepare(
    "SELECT payment_method, COUNT(*) AS orders, COALESCE(SUM(grand_total), 0) AS amount
     FROM sales
     WHERE sale_date BETWEEN :s AND :e
     GROUP BY payment_method
     ORDER BY amount DESC"
);
$payStmt->execute([':s' => $rangeStart, ':e' => $rangeEnd]);
$paymentBreakdown = $payStmt->fetchAll();

// 6. Product Performance & Best-Selling Products
$perfStmt = $pdo->prepare(
    "SELECT
        p.id,
        p.product_code,
        p.name AS product_name,
        c.name AS category_name,
        COALESCE(SUM(CASE WHEN s.id IS NOT NULL THEN si.quantity ELSE 0 END), 0) AS units_sold,
        COALESCE(SUM(CASE WHEN s.id IS NOT NULL THEN
            si.line_total * (CASE WHEN s.subtotal > 0 THEN (s.subtotal - s.discount_amount) / s.subtotal ELSE 1 END)
        ELSE 0 END), 0) AS net_revenue,
        COALESCE(SUM(CASE WHEN s.id IS NOT NULL THEN si.quantity * si.cost_price_snapshot ELSE 0 END), 0) AS total_cogs,
        (SELECT COALESCE(SUM(v2.stock_quantity), 0) FROM product_variants v2 WHERE v2.product_id = p.id) AS current_stock
     FROM products p
     INNER JOIN categories c ON c.id = p.category_id
     LEFT JOIN product_variants pv ON pv.product_id = p.id
     LEFT JOIN sale_items si ON si.variant_id = pv.id
     LEFT JOIN sales s ON s.id = si.sale_id AND s.sale_date BETWEEN :s AND :e
     WHERE p.status = 'active'
     GROUP BY p.id, p.product_code, p.name, c.name
     ORDER BY units_sold DESC, net_revenue DESC"
);
$perfStmt->execute([':s' => $rangeStart, ':e' => $rangeEnd]);
$productPerformance = $perfStmt->fetchAll();

// 7. Low-Stock Reorder Report
$lowStockList = $pdo->query(
    "SELECT
        pv.id,
        pv.sku_variant,
        pv.size,
        pv.colour,
        pv.colour_hex,
        pv.stock_quantity,
        pv.low_stock_threshold,
        p.name AS product_name,
        p.purchase_price,
        c.name AS category_name
     FROM product_variants pv
     INNER JOIN products p ON p.id = pv.product_id
     INNER JOIN categories c ON c.id = p.category_id
     WHERE p.status = 'active' AND pv.stock_quantity <= pv.low_stock_threshold
     ORDER BY pv.stock_quantity ASC, p.name ASC"
)->fetchAll();

$chartPayload = [
    'trend'    => $trendData,
    'payments' => array_map(static fn (array $r): array => [
        'method' => (string) $r['payment_method'],
        'orders' => (int) $r['orders'],
        'amount' => round((float) $r['amount'], 2),
    ], $paymentBreakdown),
];

$pageTitle   = 'Business Reports';
$activePage  = 'reports';
$pageScripts = ['/assets/js/reports.js'];

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header vf-no-print">
  <div>
    <h2 class="vf-page-title">Business Reports &amp; Analytics</h2>
    <p class="vf-page-subtitle"><?= e($periodLabel) ?> &middot; Live MySQL sales, profitability, and reorder intelligence.</p>
  </div>
  <div class="d-flex gap-2">
    <button type="button" class="btn vf-btn-secondary btn-sm" id="vfExportPerfCsv">Export Product CSV</button>
    <button type="button" class="btn vf-btn-primary btn-sm" onclick="window.print()">Print Report</button>
  </div>
</div>

<!-- Period Switcher & Custom Date Filter -->
<section class="vf-card mb-4 vf-no-print">
  <div class="vf-card-body py-3">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-3">
      <div class="vf-segmented" role="group" aria-label="Report period">
        <a href="<?= e(app_url('/modules/reports/index.php?period=daily')) ?>" class="vf-segmented-btn text-decoration-none <?= $period === 'daily' ? 'is-active' : '' ?>">Daily</a>
        <a href="<?= e(app_url('/modules/reports/index.php?period=weekly')) ?>" class="vf-segmented-btn text-decoration-none <?= $period === 'weekly' ? 'is-active' : '' ?>">Weekly</a>
        <a href="<?= e(app_url('/modules/reports/index.php?period=monthly')) ?>" class="vf-segmented-btn text-decoration-none <?= $period === 'monthly' ? 'is-active' : '' ?>">Monthly</a>
        <a href="<?= e(app_url('/modules/reports/index.php?period=all')) ?>" class="vf-segmented-btn text-decoration-none <?= $period === 'all' ? 'is-active' : '' ?>">All Time</a>
      </div>

      <form method="GET" action="<?= e(app_url('/modules/reports/index.php')) ?>" class="d-flex flex-wrap align-items-center gap-2">
        <input type="hidden" name="period" value="custom">
        <input type="date" class="form-control form-control-sm vf-mono" name="from" value="<?= e($startDate === '2000-01-01' ? date('Y-m-d', strtotime('-29 days')) : $startDate) ?>" aria-label="Start date">
        <span class="small text-muted">to</span>
        <input type="date" class="form-control form-control-sm vf-mono" name="to" value="<?= e($endDate) ?>" aria-label="End date">
        <button type="submit" class="btn vf-btn-secondary btn-sm">Apply Range</button>
      </form>
    </div>
  </div>
</section>

<!-- KPI Row -->
<section class="vf-kpi-grid mb-4" aria-label="Financial KPIs">
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Total Billed Revenue</div>
    <div class="vf-kpi-value"><?= e(format_inr($totalBilled)) ?></div>
    <div class="vf-kpi-meta"><?= (int) $salesKpi['invoice_count'] ?> invoices &middot; GST <?= e(format_inr((float) $salesKpi['total_gst'])) ?></div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Estimated Gross Profit</div>
    <div class="vf-kpi-value vf-status-ok"><?= e(format_inr($estGrossProfit)) ?></div>
    <div class="vf-kpi-meta">Gross margin <?= number_format($grossMarginPct, 1) ?>% on net sales</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Cost of Goods Sold (COGS)</div>
    <div class="vf-kpi-value"><?= e(format_inr($totalCogs)) ?></div>
    <div class="vf-kpi-meta"><?= (int) $profitRow['units_sold'] ?> garment units sold</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Refunds &amp; Discounts</div>
    <div class="vf-kpi-value <?= $periodRefunds > 0 ? 'vf-status-warn' : '' ?>"><?= e(format_inr($periodRefunds)) ?></div>
    <div class="vf-kpi-meta">Discounts granted: <?= e(format_inr((float) $salesKpi['total_discount'])) ?></div>
  </div>
</section>

<!-- Charts Row -->
<div class="row g-4 mb-4">
  <div class="col-lg-8">
    <section class="vf-card h-100">
      <div class="vf-card-header">
        <div>
          <h3 class="vf-card-title">Net Sales vs. Estimated Gross Profit</h3>
          <div class="small text-muted">Computed using historical purchase cost snapshot per sold garment</div>
        </div>
      </div>
      <div class="vf-card-body">
        <div class="vf-chart-box">
          <canvas id="vfReportProfitChart" aria-label="Revenue versus Gross Profit chart"></canvas>
        </div>
      </div>
    </section>
  </div>
  <div class="col-lg-4">
    <section class="vf-card h-100">
      <div class="vf-card-header">
        <div>
          <h3 class="vf-card-title">Revenue by Payment Mode</h3>
          <div class="small text-muted">Cash, UPI, Card, and Split collections</div>
        </div>
      </div>
      <div class="vf-card-body">
        <div class="vf-chart-box">
          <canvas id="vfReportPaymentChart" aria-label="Revenue by payment method chart"></canvas>
        </div>
      </div>
    </section>
  </div>
</div>

<!-- Product Performance & Best Sellers Table -->
<section class="vf-card mb-4">
  <div class="vf-card-header">
    <div>
      <h3 class="vf-card-title">Best-Selling Products &amp; Product Performance</h3>
      <div class="small text-muted">Ranked by units sold during the selected reporting window</div>
    </div>
    <span class="small text-muted vf-mono"><?= count($productPerformance) ?> active garments</span>
  </div>
  <div class="vf-table-wrap">
    <table class="vf-table" id="vfProductPerfTable">
      <thead>
        <tr>
          <th>Product</th>
          <th>Category</th>
          <th class="text-end">Units Sold</th>
          <th class="text-end">Net Revenue</th>
          <th class="text-end">COGS</th>
          <th class="text-end">Est. Profit</th>
          <th class="text-end">Margin</th>
          <th class="text-end">In Stock</th>
        </tr>
      </thead>
      <tbody>
        <?php foreach ($productPerformance as $pp): ?>
          <?php
            $rev    = (float) $pp['net_revenue'];
            $cogs   = (float) $pp['total_cogs'];
            $profit = round($rev - $cogs, 2);
            $margin = $rev > 0 ? round(($profit / $rev) * 100, 1) : 0.0;
          ?>
          <tr>
            <td>
              <div class="fw-medium"><?= e((string) $pp['product_name']) ?></div>
              <div class="small text-muted vf-mono"><?= e((string) $pp['product_code']) ?></div>
            </td>
            <td class="text-muted"><?= e((string) $pp['category_name']) ?></td>
            <td class="text-end vf-mono fw-medium"><?= (int) $pp['units_sold'] ?></td>
            <td class="text-end vf-mono"><?= e(format_inr($rev)) ?></td>
            <td class="text-end vf-mono text-muted"><?= e(format_inr($cogs)) ?></td>
            <td class="text-end vf-mono <?= $profit > 0 ? 'vf-status-ok' : 'text-muted' ?>"><?= e(format_inr($profit)) ?></td>
            <td class="text-end vf-mono"><?= number_format($margin, 1) ?>%</td>
            <td class="text-end vf-mono"><?= (int) $pp['current_stock'] ?></td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</section>

<!-- Low-Stock Reorder Report -->
<section class="vf-card">
  <div class="vf-card-header">
    <div>
      <h3 class="vf-card-title">Low-Stock Reorder Report</h3>
      <div class="small text-muted">Active size &amp; colour variants currently at or below reorder threshold</div>
    </div>
    <a href="<?= e(app_url('/modules/purchases/create.php')) ?>" class="btn vf-btn-secondary btn-sm vf-no-print">
      Create Restock PO
    </a>
  </div>
  <div class="vf-table-wrap">
    <table class="vf-table">
      <thead>
        <tr>
          <th>Garment &amp; SKU</th>
          <th>Category</th>
          <th>Size / Colour</th>
          <th class="text-end">In Stock</th>
          <th class="text-end">Min</th>
          <th class="text-end">Suggested Order</th>
          <th class="text-end">Est. Restock Cost</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($lowStockList)): ?>
          <tr>
            <td colspan="7" class="vf-empty-state">All active garment variants are adequately stocked.</td>
          </tr>
        <?php else: ?>
          <?php foreach ($lowStockList as $ls): ?>
            <?php
              $stock    = (int) $ls['stock_quantity'];
              $min      = (int) $ls['low_stock_threshold'];
              $suggest  = max(10, $min * 3) - $stock;
              $estCost  = round($suggest * (float) $ls['purchase_price'], 2);
            ?>
            <tr>
              <td>
                <div class="fw-medium"><?= e((string) $ls['product_name']) ?></div>
                <div class="small text-muted vf-mono"><?= e((string) $ls['sku_variant']) ?></div>
              </td>
              <td class="text-muted"><?= e((string) $ls['category_name']) ?></td>
              <td>
                <span class="vf-mono fw-medium"><?= e((string) $ls['size']) ?></span>
                <span class="text-muted">&middot;</span>
                <span class="vf-swatch" style="background:<?= e((string) $ls['colour_hex']) ?>;"></span>
                <?= e((string) $ls['colour']) ?>
              </td>
              <td class="text-end vf-mono <?= $stock === 0 ? 'vf-status-danger' : 'vf-status-warn' ?>"><?= $stock ?></td>
              <td class="text-end vf-mono text-muted"><?= $min ?></td>
              <td class="text-end vf-mono fw-medium">+<?= $suggest ?></td>
              <td class="text-end vf-mono"><?= e(format_inr($estCost)) ?></td>
            </tr>
          <?php endforeach; ?>
        <?php endif; ?>
      </tbody>
    </table>
  </div>
</section>

<script id="vfReportChartData" type="application/json"><?= json_encode($chartPayload, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?></script>

<?php require_once dirname(__DIR__, 2) . '/includes/footer.php'; ?>
