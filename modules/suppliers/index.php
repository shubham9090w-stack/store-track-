<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/suppliers/index.php
 * Module 6: Supplier Management (Directory, Search, Spend Rollup & Safe Delete)
 * ============================================================================
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$pdo = get_db();

// Handle CSRF-protected Supplier Delete with Foreign-Key integrity check
if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($_POST['action'] ?? '') === 'delete_supplier') {
    if (!verify_csrf((string) ($_POST['csrf_token'] ?? ''))) {
        set_flash('danger', 'Security token mismatch. Please try again.');
        redirect('/modules/suppliers/index.php');
    }

    $supplierId = (int) ($_POST['supplier_id'] ?? 0);
    if ($supplierId > 0) {
        try {
            $refStmt = $pdo->prepare('SELECT COUNT(*) FROM purchases WHERE supplier_id = :id');
            $refStmt->execute([':id' => $supplierId]);
            if ((int) $refStmt->fetchColumn() > 0) {
                set_flash('warning', 'Cannot delete this supplier because historical purchase orders are linked to them.');
            } else {
                $delStmt = $pdo->prepare('DELETE FROM suppliers WHERE id = :id');
                $delStmt->execute([':id' => $supplierId]);
                set_flash('success', 'Supplier record deleted successfully.');
            }
        } catch (PDOException $e) {
            error_log('[VastraFlow Supplier Delete Error] ' . $e->getMessage());
            set_flash('danger', 'Unable to delete supplier right now.');
        }
    }

    redirect('/modules/suppliers/index.php');
}

$searchQuery = trim((string) ($_GET['q'] ?? ''));
$whereSql    = '';
$params      = [];

if ($searchQuery !== '') {
    $whereSql = 'WHERE sp.company_name LIKE :q1 OR sp.contact_person LIKE :q2 OR sp.phone LIKE :q3 OR sp.city LIKE :q4 OR sp.gstin LIKE :q5';
    $like     = '%' . $searchQuery . '%';
    $params   = [':q1' => $like, ':q2' => $like, ':q3' => $like, ':q4' => $like, ':q5' => $like];
}

$sql = "SELECT
            sp.id,
            sp.company_name,
            sp.contact_person,
            sp.phone,
            sp.email,
            sp.gstin,
            sp.address,
            sp.city,
            COUNT(p.id) AS total_orders,
            COALESCE(SUM(p.total_amount), 0) AS total_purchased,
            MAX(p.purchase_date) AS last_purchase_date
        FROM suppliers sp
        LEFT JOIN purchases p ON p.supplier_id = sp.id
        {$whereSql}
        GROUP BY sp.id, sp.company_name, sp.contact_person, sp.phone, sp.email, sp.gstin, sp.address, sp.city
        ORDER BY total_purchased DESC, sp.company_name ASC";

$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$suppliers = $stmt->fetchAll();

$summary = $pdo->query(
    "SELECT
        COUNT(*) AS total_suppliers,
        SUM(CASE WHEN ord_cnt > 0 THEN 1 ELSE 0 END) AS active_suppliers,
        COALESCE(SUM(ord_cnt), 0) AS total_purchase_orders,
        COALESCE(SUM(spend), 0) AS total_wholesale_spend
     FROM (
        SELECT sp.id, COUNT(p.id) AS ord_cnt, COALESCE(SUM(p.total_amount), 0) AS spend
        FROM suppliers sp
        LEFT JOIN purchases p ON p.supplier_id = sp.id
        GROUP BY sp.id
     ) AS sup_rollup"
)->fetch() ?: [
    'total_suppliers'       => 0,
    'active_suppliers'      => 0,
    'total_purchase_orders' => 0,
    'total_wholesale_spend' => 0,
];

$pageTitle  = 'Supplier Management';
$activePage = 'suppliers';

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header">
  <div>
    <h2 class="vf-page-title">Supplier Management</h2>
    <p class="vf-page-subtitle">
      Manage wholesale apparel suppliers, GSTIN details, addresses, and historical stock purchase volumes.
    </p>
  </div>
  <a href="<?= e(app_url('/modules/suppliers/form.php')) ?>" class="btn vf-btn-primary btn-sm">
    Add Supplier
  </a>
</div>

<section class="vf-kpi-grid mb-4" aria-label="Supplier summary">
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Registered Suppliers</div>
    <div class="vf-kpi-value"><?= (int) $summary['total_suppliers'] ?></div>
    <div class="vf-kpi-meta"><?= (int) $summary['active_suppliers'] ?> with purchase history</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Total Purchase Orders</div>
    <div class="vf-kpi-value"><?= (int) $summary['total_purchase_orders'] ?></div>
    <div class="vf-kpi-meta">Inbound stock replenishments</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Total Wholesale Spend</div>
    <div class="vf-kpi-value"><?= e(format_inr((float) $summary['total_wholesale_spend'])) ?></div>
    <div class="vf-kpi-meta">Cumulative stock procurement</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Quick Action</div>
    <div class="mt-2">
      <a href="<?= e(app_url('/modules/purchases/index.php')) ?>" class="btn vf-btn-secondary btn-sm w-100">
        Record New Stock Purchase
      </a>
    </div>
  </div>
</section>

<section class="vf-card mb-4">
  <div class="vf-card-body py-3">
    <form method="GET" action="<?= e(app_url('/modules/suppliers/index.php')) ?>" class="row g-2 align-items-end">
      <div class="col-md-8">
        <label for="q" class="form-label">Search Suppliers</label>
        <input
          type="search"
          class="form-control"
          id="q"
          name="q"
          value="<?= e($searchQuery) ?>"
          placeholder="Company name, contact person, phone, GSTIN, or city..."
        >
      </div>
      <div class="col-md-4 d-flex gap-2">
        <button type="submit" class="btn vf-btn-primary flex-grow-1">Search</button>
        <a href="<?= e(app_url('/modules/suppliers/index.php')) ?>" class="btn vf-btn-secondary">Reset</a>
      </div>
    </form>
  </div>
</section>

<section class="vf-card">
  <div class="vf-card-header">
    <h3 class="vf-card-title">Wholesale Supplier Directory</h3>
    <span class="small text-muted vf-mono"><?= count($suppliers) ?> supplier(s)</span>
  </div>
  <div class="vf-table-wrap">
    <table class="vf-table">
      <thead>
        <tr>
          <th>Company &amp; GSTIN</th>
          <th>Contact Person</th>
          <th>Location</th>
          <th class="text-end">Orders</th>
          <th class="text-end">Total Purchased</th>
          <th class="text-end">Actions</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($suppliers)): ?>
          <tr>
            <td colspan="6" class="vf-empty-state">No suppliers found matching your search.</td>
          </tr>
        <?php else: ?>
          <?php foreach ($suppliers as $sp): ?>
            <tr>
              <td>
                <div class="fw-medium"><?= e((string) $sp['company_name']) ?></div>
                <?php if (!empty($sp['gstin'])): ?>
                  <div class="small text-muted vf-mono">GSTIN: <?= e((string) $sp['gstin']) ?></div>
                <?php endif; ?>
              </td>
              <td>
                <div><?= e((string) $sp['contact_person']) ?></div>
                <div class="small text-muted vf-mono"><?= e((string) $sp['phone']) ?></div>
              </td>
              <td>
                <div><?= e((string) ($sp['city'] ?? '—')) ?></div>
                <div class="small text-muted"><?= e((string) $sp['address']) ?></div>
              </td>
              <td class="text-end vf-mono"><?= (int) $sp['total_orders'] ?></td>
              <td class="text-end vf-mono fw-medium"><?= e(format_inr((float) $sp['total_purchased'])) ?></td>
              <td class="text-end text-nowrap">
                <a href="<?= e(app_url('/modules/suppliers/view.php?id=' . (int) $sp['id'])) ?>" class="btn vf-btn-secondary btn-sm me-1">
                  History
                </a>
                <a href="<?= e(app_url('/modules/suppliers/form.php?id=' . (int) $sp['id'])) ?>" class="btn vf-btn-secondary btn-sm me-1">
                  Edit
                </a>
                <form
                  method="POST"
                  action="<?= e(app_url('/modules/suppliers/index.php')) ?>"
                  class="d-inline"
                  data-confirm-title="Delete Supplier"
                  data-confirm-message="Delete this supplier record? Suppliers with purchase history cannot be removed."
                >
                  <?= csrf_field() ?>
                  <input type="hidden" name="action" value="delete_supplier">
                  <input type="hidden" name="supplier_id" value="<?= (int) $sp['id'] ?>">
                  <button type="submit" class="btn vf-btn-danger-outline btn-sm">Delete</button>
                </form>
              </td>
            </tr>
          <?php endforeach; ?>
        <?php endif; ?>
      </tbody>
    </table>
  </div>
</section>

<?php require_once dirname(__DIR__, 2) . '/includes/footer.php'; ?>
