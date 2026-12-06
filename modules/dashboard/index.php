<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/dashboard/index.php
 * Module 2: Executive Dashboard (Live MySQL Analytics & Chart.js Visuals)
 * ============================================================================
 *
 * BCA Academic Explanation — How Dashboard Queries Work:
 * ------------------------------------------------------
 * Every KPI card, chart point, best-seller row, and low-stock alert below is
 * calculated directly from MySQL using PDO aggregate queries (COUNT, SUM,
 * GROUP BY, JOIN, COALESCE) — zero hardcoded values.
 *
 * Frontend <-> Backend Communication:
 *   1. PHP executes SQL queries against vastraflow_db on the server.
 *   2. Structured chart series are safely serialized into JSON via
 *      json_encode() with hex escaping flags.
 *   3. assets/js/dashboard.js reads that JSON payload and renders interactive
 *      Chart.js visualizations formatted in Indian Rupees (₹).
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$pageTitle   = 'Dashboard';
$activePage  = 'dashboard';
$pageScripts = ['/assets/js/dashboard.js'];

$pdo = get_db();

// 1. Core KPI Aggregations (Products, Inventory Units, Low-Stock, Customers, Sales)
$totalProducts = (int) $pdo->query("SELECT COUNT(*) FROM products WHERE status = 'active'")->fetchColumn();

$inventoryStats = $pdo->query(
    "SELECT
        COALESCE(SUM(pv.stock_quantity), 0) AS total_units,
        COUNT(pv.id) AS total_variants,
        SUM(CASE WHEN pv.stock_quantity <= pv.low_stock_threshold THEN 1 ELSE 0 END) AS low_stock_count
     FROM product_variants pv
     INNER JOIN products p ON p.id = pv.product_id
     WHERE p.status = 'active'"
)->fetch() ?: ['total_units' => 0, 'total_variants' => 0, 'low_stock_count' => 0];

$totalCustomers = (int) $pdo->query('SELECT COUNT(*) FROM customers')->fetchColumn();

$salesStats = $pdo->query(
    "SELECT
        COUNT(*) AS total_sales_count,
        COALESCE(SUM(grand_total), 0) AS lifetime_revenue,
        COALESCE(SUM(CASE WHEN DATE(sale_date) = CURDATE() THEN grand_total ELSE 0 END), 0) AS today_revenue,
        SUM(CASE WHEN DATE(sale_date) = CURDATE() THEN 1 ELSE 0 END) AS today_orders,
        COALESCE(SUM(CASE WHEN YEAR(sale_date) = YEAR(CURDATE()) AND MONTH(sale_date) = MONTH(CURDATE()) THEN grand_total ELSE 0 END), 0) AS monthly_revenue,
        SUM(CASE WHEN YEAR(sale_date) = YEAR(CURDATE()) AND MONTH(sale_date) = MONTH(CURDATE()) THEN 1 ELSE 0 END) AS monthly_orders
     FROM sales"
)->fetch() ?: [
    'total_sales_count' => 0,
    'lifetime_revenue'  => 0,
    'today_revenue'     => 0,
    'today_orders'      => 0,
    'monthly_revenue'   => 0,
    'monthly_orders'    => 0,
];

// 2. Daily Revenue Series for Last 30 Days (used by Chart.js 7-Day & 30-Day toggles)
$dailySalesRows = $pdo->query(
    "SELECT
        DATE(sale_date) AS sale_day,
        COALESCE(SUM(grand_total), 0) AS revenue,
        COUNT(*) AS order_count
     FROM sales
     WHERE sale_date >= DATE_SUB(CURDATE(), INTERVAL 29 DAY)
     GROUP BY DATE(sale_date)
     ORDER BY sale_day ASC"
)->fetchAll();

// Map DB rows by YYYY-MM-DD and fill zero-revenue days so chart timeline is continuous
$salesByDayMap = [];
foreach ($dailySalesRows as $row) {
    $salesByDayMap[(string) $row['sale_day']] = [
        'revenue' => (float) $row['revenue'],
        'orders'  => (int) $row['order_count'],
    ];
}

$trend30 = [];
for ($i = 29; $i >= 0; $i--) {
    $dateObj = new DateTimeImmutable("-{$i} days");
    $isoDay  = $dateObj->format('Y-m-d');
    $trend30[] = [
        'date'    => $isoDay,
        'label'   => $dateObj->format('d M'),
        'revenue' => $salesByDayMap[$isoDay]['revenue'] ?? 0.0,
        'orders'  => $salesByDayMap[$isoDay]['orders'] ?? 0,
    ];
}

// 3. Category Revenue Breakdown (JOIN categories -> products -> product_variants -> sale_items)
$categoryRevenueRows = $pdo->query(
    "SELECT
        c.name AS category_name,
        COALESCE(SUM(si.line_total), 0) AS revenue,
        COALESCE(SUM(si.quantity), 0) AS units_sold
     FROM categories c
     LEFT JOIN products p ON p.category_id = c.id
     LEFT JOIN product_variants pv ON pv.product_id = p.id
     LEFT JOIN sale_items si ON si.variant_id = pv.id
     GROUP BY c.id, c.name
     ORDER BY revenue DESC"
)->fetchAll();

// 4. Best-Selling Products (Top 6 by units sold & revenue)
$bestSellers = $pdo->query(
    "SELECT
        p.id,
        p.product_code,
        p.name AS product_name,
        c.name AS category_name,
        p.selling_price,
        SUM(si.quantity) AS units_sold,
        SUM(si.line_total) AS total_revenue,
        SUM((si.unit_price - si.cost_price_snapshot) * si.quantity) AS est_profit
     FROM sale_items si
     INNER JOIN product_variants pv ON pv.id = si.variant_id
     INNER JOIN products p ON p.id = pv.product_id
     INNER JOIN categories c ON c.id = p.category_id
     GROUP BY p.id, p.product_code, p.name, c.name, p.selling_price
     ORDER BY units_sold DESC, total_revenue DESC
     LIMIT 6"
)->fetchAll();

// 5. Low-Stock Variant Alerts (stock_quantity <= low_stock_threshold)
$lowStockVariants = $pdo->query(
    "SELECT
        pv.id AS variant_id,
        pv.sku_variant,
        pv.size,
        pv.colour,
        pv.colour_hex,
        pv.stock_quantity,
        pv.low_stock_threshold,
        p.id AS product_id,
        p.name AS product_name,
        c.name AS category_name
     FROM product_variants pv
     INNER JOIN products p ON p.id = pv.product_id
     INNER JOIN categories c ON c.id = p.category_id
     WHERE p.status = 'active'
       AND pv.stock_quantity <= pv.low_stock_threshold
     ORDER BY pv.stock_quantity ASC, p.name ASC
     LIMIT 8"
)->fetchAll();

// 6. Recent Invoices
$recentSales = $pdo->query(
    "SELECT
        s.id,
        s.invoice_no,
        s.grand_total,
        s.payment_method,
        s.payment_status,
        s.sale_date,
        COALESCE(c.full_name, 'Walk-in Customer') AS customer_name
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     ORDER BY s.sale_date DESC, s.id DESC
     LIMIT 5"
)->fetchAll();

// Safely encode Chart.js payload for dashboard.js
$chartPayload = [
    'trend30'    => $trend30,
    'categories' => array_map(static function (array $row): array {
        return [
            'name'    => (string) $row['category_name'],
            'revenue' => (float) $row['revenue'],
            'units'   => (int) $row['units_sold'],
        ];
    }, $categoryRevenueRows),
];

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header">
  <div>
    <h2 class="vf-page-title">Store Overview</h2>
    <p class="vf-page-subtitle">
      Live sales, inventory health, and variant performance sourced directly from MySQL.
    </p>
  </div>
  <div class="d-flex align-items-center gap-2">
    <a href="<?= e(app_url('/modules/purchases/index.php')) ?>" class="btn vf-btn-secondary btn-sm">
      Record Purchase
    </a>
    <a href="<?= e(app_url('/modules/pos/index.php')) ?>" class="btn vf-btn-primary btn-sm">
      Open Billing POS
    </a>
  </div>
</div>

<!-- Row 1: Revenue & Order KPIs -->
<section class="vf-kpi-grid mb-3" aria-label="Revenue overview">
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Today's Revenue</div>
    <div class="vf-kpi-value"><?= e(format_inr((float) $salesStats['today_revenue'])) ?></div>
    <div class="vf-kpi-meta"><?= (int) $salesStats['today_orders'] ?> invoice(s) billed today</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Monthly Revenue</div>
    <div class="vf-kpi-value"><?= e(format_inr((float) $salesStats['monthly_revenue'])) ?></div>
    <div class="vf-kpi-meta"><?= (int) $salesStats['monthly_orders'] ?> orders in <?= e(date('F Y')) ?></div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Total Sales</div>
    <div class="vf-kpi-value"><?= (int) $salesStats['total_sales_count'] ?></div>
    <div class="vf-kpi-meta">Lifetime <?= e(format_inr((float) $salesStats['lifetime_revenue'])) ?></div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Total Customers</div>
    <div class="vf-kpi-value"><?= $totalCustomers ?></div>
    <div class="vf-kpi-meta">Registered retail directory</div>
  </div>
</section>

<!-- Row 2: Inventory & Catalog KPIs -->
<section class="vf-kpi-grid mb-4" aria-label="Inventory overview">
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Total Products</div>
    <div class="vf-kpi-value"><?= $totalProducts ?></div>
    <div class="vf-kpi-meta"><?= (int) $inventoryStats['total_variants'] ?> active size &amp; colour variants</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Total Inventory Units</div>
    <div class="vf-kpi-value"><?= (int) $inventoryStats['total_units'] ?></div>
    <div class="vf-kpi-meta">Available pieces across all sizes</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Low-Stock Alerts</div>
    <div class="vf-kpi-value <?= (int) $inventoryStats['low_stock_count'] > 0 ? 'vf-status-warn' : 'vf-status-ok' ?>">
      <?= (int) $inventoryStats['low_stock_count'] ?>
    </div>
    <div class="vf-kpi-meta">Variants at or below reorder threshold</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Configured GST Rate</div>
    <div class="vf-kpi-value"><?= e(number_format((float) $shopSettings['default_gst_rate'], 2)) ?>%</div>
    <div class="vf-kpi-meta">Invoice prefix <span class="vf-mono"><?= e((string) $shopSettings['invoice_prefix']) ?></span></div>
  </div>
</section>

<!-- Row 3: Chart.js Sales & Category Analytics -->
<div class="row g-4 mb-4">
  <div class="col-lg-8">
    <section class="vf-card h-100">
      <div class="vf-card-header flex-wrap">
        <div>
          <h3 class="vf-card-title">Sales Revenue Trend</h3>
          <div class="small text-muted">Daily billed revenue in INR (incl. GST)</div>
        </div>
        <div class="vf-segmented" role="group" aria-label="Chart range">
          <button type="button" class="vf-segmented-btn is-active" data-dashboard-range="14">14 Days</button>
          <button type="button" class="vf-segmented-btn" data-dashboard-range="30">30 Days</button>
          <button type="button" class="vf-segmented-btn" data-dashboard-range="7">7 Days</button>
        </div>
      </div>
      <div class="vf-card-body">
        <div class="vf-chart-box">
          <canvas id="vfSalesTrendChart" aria-label="Daily sales revenue chart"></canvas>
        </div>
      </div>
    </section>
  </div>

  <div class="col-lg-4">
    <section class="vf-card h-100">
      <div class="vf-card-header">
        <div>
          <h3 class="vf-card-title">Revenue by Category</h3>
          <div class="small text-muted">Apparel category contribution</div>
        </div>
      </div>
      <div class="vf-card-body">
        <div class="vf-chart-box">
          <canvas id="vfCategoryChart" aria-label="Revenue by clothing category chart"></canvas>
        </div>
      </div>
    </section>
  </div>
</div>

<!-- Row 4: Best-Selling Products & Low-Stock Variants -->
<div class="row g-4 mb-4">
  <div class="col-lg-6">
    <section class="vf-card h-100">
      <div class="vf-card-header">
        <h3 class="vf-card-title">Best-Selling Products</h3>
        <a href="<?= e(app_url('/modules/reports/index.php')) ?>" class="vf-text-action">Full Report</a>
      </div>
      <div class="vf-table-wrap">
        <table class="vf-table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Category</th>
              <th class="text-end">Units</th>
              <th class="text-end">Revenue</th>
            </tr>
          </thead>
          <tbody>
            <?php if (empty($bestSellers)): ?>
              <tr>
                <td colspan="4" class="vf-empty-state">No sales recorded yet. Complete a POS bill to see top performers.</td>
              </tr>
            <?php else: ?>
              <?php foreach ($bestSellers as $item): ?>
                <tr>
                  <td>
                    <div class="fw-medium"><?= e((string) $item['product_name']) ?></div>
                    <div class="small text-muted vf-mono"><?= e((string) $item['product_code']) ?></div>
                  </td>
                  <td class="text-muted"><?= e((string) $item['category_name']) ?></td>
                  <td class="text-end vf-mono"><?= (int) $item['units_sold'] ?></td>
                  <td class="text-end vf-mono fw-medium"><?= e(format_inr((float) $item['total_revenue'])) ?></td>
                </tr>
              <?php endforeach; ?>
            <?php endif; ?>
          </tbody>
        </table>
      </div>
    </section>
  </div>

  <div class="col-lg-6">
    <section class="vf-card h-100">
      <div class="vf-card-header">
        <h3 class="vf-card-title">Low-Stock Products</h3>
        <a href="<?= e(app_url('/modules/purchases/index.php')) ?>" class="vf-text-action">Restock Now</a>
      </div>
      <div class="vf-table-wrap">
        <table class="vf-table">
          <thead>
            <tr>
              <th>Garment &amp; Variant</th>
              <th>Size / Colour</th>
              <th class="text-end">In Stock</th>
              <th class="text-end">Min</th>
            </tr>
          </thead>
          <tbody>
            <?php if (empty($lowStockVariants)): ?>
              <tr>
                <td colspan="4" class="vf-empty-state">All active variants are comfortably above their low-stock threshold.</td>
              </tr>
            <?php else: ?>
              <?php foreach ($lowStockVariants as $v): ?>
                <?php $isOut = (int) $v['stock_quantity'] === 0; ?>
                <tr>
                  <td>
                    <div class="fw-medium"><?= e((string) $v['product_name']) ?></div>
                    <div class="small text-muted vf-mono"><?= e((string) $v['sku_variant']) ?></div>
                  </td>
                  <td>
                    <span class="vf-mono fw-medium"><?= e((string) $v['size']) ?></span>
                    <span class="text-muted" aria-hidden="true">&middot;</span>
                    <span class="vf-swatch" style="background: <?= e((string) $v['colour_hex']) ?>;"></span>
                    <span><?= e((string) $v['colour']) ?></span>
                  </td>
                  <td class="text-end vf-mono <?= $isOut ? 'vf-status-danger' : 'vf-status-warn' ?>">
                    <?= (int) $v['stock_quantity'] ?>
                  </td>
                  <td class="text-end vf-mono text-muted"><?= (int) $v['low_stock_threshold'] ?></td>
                </tr>
              <?php endforeach; ?>
            <?php endif; ?>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</div>

<!-- Row 5: Recent Invoices -->
<section class="vf-card">
  <div class="vf-card-header">
    <h3 class="vf-card-title">Recent Sales Invoices</h3>
    <a href="<?= e(app_url('/modules/pos/index.php')) ?>" class="vf-text-action">New Invoice</a>
  </div>
  <div class="vf-table-wrap">
    <table class="vf-table">
      <thead>
        <tr>
          <th>Invoice No</th>
          <th>Customer</th>
          <th>Date</th>
          <th>Payment</th>
          <th>Status</th>
          <th class="text-end">Grand Total</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($recentSales)): ?>
          <tr>
            <td colspan="6" class="vf-empty-state">No invoices found.</td>
          </tr>
        <?php else: ?>
          <?php foreach ($recentSales as $sale): ?>
            <?php
              $statusClass = $sale['payment_status'] === 'Paid'
                ? 'vf-status-ok'
                : ($sale['payment_status'] === 'Refunded' ? 'vf-status-danger' : 'vf-status-warn');
            ?>
            <tr>
              <td class="vf-mono fw-medium">
                <a href="<?= e(app_url('/modules/pos/invoice.php?id=' . (int) $sale['id'])) ?>" class="text-decoration-none">
                  <?= e((string) $sale['invoice_no']) ?>
                </a>
              </td>
              <td><?= e((string) $sale['customer_name']) ?></td>
              <td class="vf-mono text-muted"><?= e(date('d M Y, h:i A', strtotime((string) $sale['sale_date']))) ?></td>
              <td><?= e((string) $sale['payment_method']) ?></td>
              <td class="<?= $statusClass ?>"><?= e((string) $sale['payment_status']) ?></td>
              <td class="text-end vf-mono fw-medium"><?= e(format_inr((float) $sale['grand_total'])) ?></td>
            </tr>
          <?php endforeach; ?>
        <?php endif; ?>
      </tbody>
    </table>
  </div>
</section>

<script id="vfDashboardChartData" type="application/json">
<?= json_encode($chartPayload, JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE) ?>
</script>

<?php require_once dirname(__DIR__, 2) . '/includes/footer.php'; ?>
