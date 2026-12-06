<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/customers/index.php
 * Module 5: Customer Management (Directory, Search & Spending Rollups)
 * ============================================================================
 *
 * BCA Academic Explanation — LEFT JOIN & Customer Spend Aggregation:
 * ------------------------------------------------------------------
 * We use `LEFT JOIN sales s ON s.customer_id = c.id` with `GROUP BY c.id`
 * so newly registered customers who have 0 purchases STILL appear in the
 * directory with `COALESCE(SUM(s.grand_total), 0)` = ₹0.00, while repeat
 * shoppers automatically display their live lifetime spending and last visit.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$pdo         = get_db();
$searchQuery = trim((string) ($_GET['q'] ?? ''));

$whereSql = '';
$params   = [];
if ($searchQuery !== '') {
    $whereSql = 'WHERE c.full_name LIKE :q1 OR c.mobile LIKE :q2 OR c.email LIKE :q3 OR c.city LIKE :q4';
    $like     = '%' . $searchQuery . '%';
    $params   = [':q1' => $like, ':q2' => $like, ':q3' => $like, ':q4' => $like];
}

$sql = "SELECT
            c.id,
            c.full_name,
            c.mobile,
            c.email,
            c.city,
            c.notes,
            COUNT(s.id) AS total_orders,
            COALESCE(SUM(s.grand_total), 0) AS total_spent,
            MAX(s.sale_date) AS last_purchase_date
        FROM customers c
        LEFT JOIN sales s ON s.customer_id = c.id
        {$whereSql}
        GROUP BY c.id, c.full_name, c.mobile, c.email, c.city, c.notes
        ORDER BY total_spent DESC, c.full_name ASC";

$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$customers = $stmt->fetchAll();

// Directory-wide KPI metrics
$summary = $pdo->query(
    "SELECT
        COUNT(*) AS total_customers,
        SUM(CASE WHEN order_cnt >= 2 THEN 1 ELSE 0 END) AS repeat_customers,
        COALESCE(SUM(spent), 0) AS total_customer_revenue,
        COALESCE(AVG(CASE WHEN order_cnt > 0 THEN spent ELSE NULL END), 0) AS avg_active_spend
     FROM (
        SELECT c.id, COUNT(s.id) AS order_cnt, COALESCE(SUM(s.grand_total), 0) AS spent
        FROM customers c
        LEFT JOIN sales s ON s.customer_id = c.id
        GROUP BY c.id
     ) AS cust_rollup"
)->fetch() ?: [
    'total_customers'        => 0,
    'repeat_customers'       => 0,
    'total_customer_revenue' => 0,
    'avg_active_spend'       => 0,
];

$pageTitle  = 'Customer Management';
$activePage = 'customers';

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header">
  <div>
    <h2 class="vf-page-title">Customer Management</h2>
    <p class="vf-page-subtitle">
      Maintain customer contact details, search profiles quickly, and track lifetime spending and purchase history.
    </p>
  </div>
  <a href="<?= e(app_url('/modules/customers/form.php')) ?>" class="btn vf-btn-primary btn-sm">
    Add Customer
  </a>
</div>

<section class="vf-kpi-grid mb-4" aria-label="Customer summary">
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Registered Customers</div>
    <div class="vf-kpi-value"><?= (int) $summary['total_customers'] ?></div>
    <div class="vf-kpi-meta">Unique mobile-verified directory</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Repeat Buyers</div>
    <div class="vf-kpi-value"><?= (int) $summary['repeat_customers'] ?></div>
    <div class="vf-kpi-meta">Customers with 2+ billed invoices</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Customer-Linked Revenue</div>
    <div class="vf-kpi-value"><?= e(format_inr((float) $summary['total_customer_revenue'])) ?></div>
    <div class="vf-kpi-meta">Cumulative billed across profiles</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Avg Spend / Buyer</div>
    <div class="vf-kpi-value"><?= e(format_inr((float) $summary['avg_active_spend'])) ?></div>
    <div class="vf-kpi-meta">Across customers with orders</div>
  </div>
</section>

<section class="vf-card mb-4">
  <div class="vf-card-body py-3">
    <form method="GET" action="<?= e(app_url('/modules/customers/index.php')) ?>" class="row g-2 align-items-end">
      <div class="col-md-8">
        <label for="q" class="form-label">Search Customers</label>
        <input
          type="search"
          class="form-control"
          id="q"
          name="q"
          value="<?= e($searchQuery) ?>"
          placeholder="Search by full name, mobile number, email, or city..."
        >
      </div>
      <div class="col-md-4 d-flex gap-2">
        <button type="submit" class="btn vf-btn-primary flex-grow-1">Search</button>
        <a href="<?= e(app_url('/modules/customers/index.php')) ?>" class="btn vf-btn-secondary">Reset</a>
      </div>
    </form>
  </div>
</section>

<section class="vf-card">
  <div class="vf-card-header">
    <h3 class="vf-card-title">Customer Directory</h3>
    <span class="small text-muted vf-mono"><?= count($customers) ?> record(s)</span>
  </div>
  <div class="vf-table-wrap">
    <table class="vf-table">
      <thead>
        <tr>
          <th>Customer</th>
          <th>Contact</th>
          <th>City</th>
          <th class="text-end">Orders</th>
          <th class="text-end">Total Spending</th>
          <th>Last Purchase</th>
          <th class="text-end">Actions</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($customers)): ?>
          <tr>
            <td colspan="7" class="vf-empty-state">
              <?= $searchQuery === '' ? 'No customers added yet. Click "Add Customer" to create your first customer profile.' : 'No customers matched your search.' ?>
            </td>
          </tr>
        <?php else: ?>
          <?php foreach ($customers as $c): ?>
            <tr>
              <td>
                <div class="fw-medium"><?= e((string) $c['full_name']) ?></div>
                <?php if (!empty($c['notes'])): ?>
                  <div class="small text-muted"><?= e((string) $c['notes']) ?></div>
                <?php endif; ?>
              </td>
              <td>
                <div class="vf-mono"><?= e((string) $c['mobile']) ?></div>
                <?php if (!empty($c['email'])): ?>
                  <div class="small text-muted"><?= e((string) $c['email']) ?></div>
                <?php endif; ?>
              </td>
              <td class="text-muted"><?= e((string) ($c['city'] ?? '—')) ?></td>
              <td class="text-end vf-mono"><?= (int) $c['total_orders'] ?></td>
              <td class="text-end vf-mono fw-medium"><?= e(format_inr((float) $c['total_spent'])) ?></td>
              <td class="vf-mono text-muted">
                <?= !empty($c['last_purchase_date']) ? e(date('d M Y', strtotime((string) $c['last_purchase_date']))) : '—' ?>
              </td>
              <td class="text-end text-nowrap">
                <a href="<?= e(app_url('/modules/customers/view.php?id=' . (int) $c['id'])) ?>" class="btn vf-btn-secondary btn-sm me-1">
                  History
                </a>
                <a href="<?= e(app_url('/modules/customers/form.php?id=' . (int) $c['id'])) ?>" class="btn vf-btn-secondary btn-sm">
                  Edit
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
