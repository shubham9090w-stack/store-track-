<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/inventory/index.php
 * Module 3: Inventory & Variant Management (Catalog, Search, Filter & Delete)
 * ============================================================================
 *
 * BCA Academic Explanation — Relational JOINs & Safe Deletion:
 * ------------------------------------------------------------
 * 1. Product-to-Variant Aggregation:
 *    One row in `products` maps to many rows in `product_variants` (1:N).
 *    We aggregate variant count and total units via LEFT JOIN + GROUP BY,
 *    then fetch child variants grouped by product_id to avoid N+1 SQL queries.
 *
 * 2. Foreign-Key Safe Deletion:
 *    If a product's variants have already been sold or purchased, MySQL
 *    foreign keys (ON DELETE RESTRICT) protect historical invoices. Instead
 *    of crashing, we detect linked transactions and archive the product
 *    (`status = 'inactive'`), deleting permanently only when unreferenced.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$pdo = get_db();

// Handle CSRF-protected Product Delete / Archive action
if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($_POST['action'] ?? '') === 'delete_product') {
    if (!verify_csrf((string) ($_POST['csrf_token'] ?? ''))) {
        set_flash('danger', 'Security token mismatch. Please try again.');
        redirect('/modules/inventory/index.php');
    }

    $productId = (int) ($_POST['product_id'] ?? 0);
    if ($productId > 0) {
        try {
            // Check whether any variant of this product is referenced in sales, purchases, or returns
            $refStmt = $pdo->prepare(
                "SELECT
                    (SELECT COUNT(*) FROM sale_items si
                     INNER JOIN product_variants pv ON pv.id = si.variant_id
                     WHERE pv.product_id = :pid1) +
                    (SELECT COUNT(*) FROM purchase_items pi
                     INNER JOIN product_variants pv2 ON pv2.id = pi.variant_id
                     WHERE pv2.product_id = :pid2) +
                    (SELECT COUNT(*) FROM return_items ri
                     INNER JOIN product_variants pv3
                       ON pv3.id = ri.original_variant_id OR pv3.id = ri.exchange_variant_id
                     WHERE pv3.product_id = :pid3) AS total_refs"
            );
            $refStmt->execute([':pid1' => $productId, ':pid2' => $productId, ':pid3' => $productId]);
            $refs = (int) $refStmt->fetchColumn();

            if ($refs > 0) {
                $archiveStmt = $pdo->prepare("UPDATE products SET status = 'inactive' WHERE id = :id");
                $archiveStmt->execute([':id' => $productId]);
                set_flash('warning', 'Product is linked to historical sales, purchases, or returns, so it was archived (inactive) to preserve financial records.');
            } else {
                $delStmt = $pdo->prepare('DELETE FROM products WHERE id = :id');
                $delStmt->execute([':id' => $productId]);
                set_flash('success', 'Product and its variants were deleted permanently.');
            }
        } catch (PDOException $e) {
            error_log('[VastraFlow Inventory Delete Error] ' . $e->getMessage());
            set_flash('danger', 'Unable to remove product right now.');
        }
    }

    redirect('/modules/inventory/index.php');
}

$pageTitle  = 'Inventory Management';
$activePage = 'inventory';

// Read & sanitize GET filter parameters
$searchQuery  = trim((string) ($_GET['q'] ?? ''));
$categoryId   = (int) ($_GET['category_id'] ?? 0);
$stockFilter  = (string) ($_GET['stock'] ?? 'all'); // all | low | out
$showInactive = ((string) ($_GET['show_inactive'] ?? '0')) === '1';

// Load categories for dropdown & Category Manager modal
$categories = $pdo->query(
    "SELECT c.id, c.name, c.slug, c.description, COUNT(p.id) AS product_count
     FROM categories c
     LEFT JOIN products p ON p.category_id = c.id AND p.status = 'active'
     GROUP BY c.id, c.name, c.slug, c.description
     ORDER BY c.name ASC"
)->fetchAll();

// Build dynamic parameterized SQL query for filtered product listing
$whereParts = [];
$params     = [];

if (!$showInactive) {
    $whereParts[] = "p.status = 'active'";
}
if ($categoryId > 0) {
    $whereParts[] = 'p.category_id = :category_id';
    $params[':category_id'] = $categoryId;
}
if ($searchQuery !== '') {
    $whereParts[] = '(p.name LIKE :q1 OR p.product_code LIKE :q2 OR p.brand LIKE :q3 OR p.fabric LIKE :q4)';
    $like = '%' . $searchQuery . '%';
    $params[':q1'] = $like;
    $params[':q2'] = $like;
    $params[':q3'] = $like;
    $params[':q4'] = $like;
}

$whereSql = $whereParts ? ('WHERE ' . implode(' AND ', $whereParts)) : '';

$havingSql = '';
if ($stockFilter === 'low') {
    $havingSql = 'HAVING low_variant_count > 0';
} elseif ($stockFilter === 'out') {
    $havingSql = 'HAVING total_stock = 0';
}

$sql = "SELECT
            p.id,
            p.product_code,
            p.name,
            p.brand,
            p.fabric,
            p.purchase_price,
            p.selling_price,
            p.image_path,
            p.status,
            c.name AS category_name,
            COUNT(pv.id) AS variant_count,
            COALESCE(SUM(pv.stock_quantity), 0) AS total_stock,
            SUM(CASE WHEN pv.stock_quantity <= pv.low_stock_threshold THEN 1 ELSE 0 END) AS low_variant_count
        FROM products p
        INNER JOIN categories c ON c.id = p.category_id
        LEFT JOIN product_variants pv ON pv.product_id = p.id
        {$whereSql}
        GROUP BY p.id, p.product_code, p.name, p.brand, p.fabric, p.purchase_price, p.selling_price, p.image_path, p.status, c.name
        {$havingSql}
        ORDER BY p.id DESC";

$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$products = $stmt->fetchAll();

// Fetch child variants for all displayed products in ONE batched query (avoids N+1 queries)
$variantsByProduct = [];
if (!empty($products)) {
    $ids = array_map(static fn(array $p): int => (int) $p['id'], $products);
    $placeholders = implode(',', array_fill(0, count($ids), '?'));
    $vStmt = $pdo->prepare(
        "SELECT id, product_id, size, colour, colour_hex, sku_variant, stock_quantity, low_stock_threshold
         FROM product_variants
         WHERE product_id IN ({$placeholders})
         ORDER BY FIELD(size, 'S', 'M', 'L', 'XL', 'XXL'), colour ASC"
    );
    $vStmt->execute($ids);
    foreach ($vStmt->fetchAll() as $v) {
        $variantsByProduct[(int) $v['product_id']][] = $v;
    }
}

// Compute summary strip across active inventory
$summary = $pdo->query(
    "SELECT
        COUNT(DISTINCT p.id) AS active_products,
        COUNT(pv.id) AS total_variants,
        COALESCE(SUM(pv.stock_quantity), 0) AS total_units,
        COALESCE(SUM(pv.stock_quantity * p.purchase_price), 0) AS stock_cost_value
     FROM products p
     LEFT JOIN product_variants pv ON pv.product_id = p.id
     WHERE p.status = 'active'"
)->fetch() ?: ['active_products' => 0, 'total_variants' => 0, 'total_units' => 0, 'stock_cost_value' => 0];

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header">
  <div>
    <h2 class="vf-page-title">Clothing Inventory &amp; Variants</h2>
    <p class="vf-page-subtitle">
      Manage garments, unique product codes, pricing, clothing categories, and size-by-colour stock quantities.
    </p>
  </div>
  <div class="d-flex align-items-center gap-2">
    <button type="button" class="btn vf-btn-secondary btn-sm" data-bs-toggle="modal" data-bs-target="#vfCategoriesModal">
      Manage Categories
    </button>
    <a href="<?= e(app_url('/modules/inventory/form.php')) ?>" class="btn vf-btn-primary btn-sm">
      Add New Product
    </a>
  </div>
</div>

<!-- Inventory KPI Strip -->
<section class="vf-kpi-grid mb-4" aria-label="Inventory summary">
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Active Garments</div>
    <div class="vf-kpi-value"><?= (int) $summary['active_products'] ?></div>
    <div class="vf-kpi-meta">Across <?= count($categories) ?> clothing categories</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Size &amp; Colour Variants</div>
    <div class="vf-kpi-value"><?= (int) $summary['total_variants'] ?></div>
    <div class="vf-kpi-meta">Tracked individually (S, M, L, XL, XXL)</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Total Stock Units</div>
    <div class="vf-kpi-value"><?= (int) $summary['total_units'] ?></div>
    <div class="vf-kpi-meta">Ready for counter POS billing</div>
  </div>
  <div class="vf-kpi-card">
    <div class="vf-kpi-label">Inventory Valuation (Cost)</div>
    <div class="vf-kpi-value"><?= e(format_inr((float) $summary['stock_cost_value'])) ?></div>
    <div class="vf-kpi-meta">Computed at purchase price</div>
  </div>
</section>

<!-- Filter Toolbar -->
<section class="vf-card mb-4">
  <div class="vf-card-body py-3">
    <form method="GET" action="<?= e(app_url('/modules/inventory/index.php')) ?>" class="row g-3 align-items-end">
      <div class="col-md-4">
        <label for="q" class="form-label">Search Products</label>
        <input
          type="search"
          class="form-control"
          id="q"
          name="q"
          value="<?= e($searchQuery) ?>"
          placeholder="Name, code (VF-SH-101), brand or fabric..."
        >
      </div>
      <div class="col-md-3">
        <label for="category_id" class="form-label">Category</label>
        <select class="form-select" id="category_id" name="category_id">
          <option value="0">All Categories</option>
          <?php foreach ($categories as $cat): ?>
            <option value="<?= (int) $cat['id'] ?>" <?= $categoryId === (int) $cat['id'] ? 'selected' : '' ?>>
              <?= e((string) $cat['name']) ?> (<?= (int) $cat['product_count'] ?>)
            </option>
          <?php endforeach; ?>
        </select>
      </div>
      <div class="col-md-2">
        <label for="stock" class="form-label">Stock Health</label>
        <select class="form-select" id="stock" name="stock">
          <option value="all" <?= $stockFilter === 'all' ? 'selected' : '' ?>>All Stock</option>
          <option value="low" <?= $stockFilter === 'low' ? 'selected' : '' ?>>Low-Stock Variants</option>
          <option value="out" <?= $stockFilter === 'out' ? 'selected' : '' ?>>Out of Stock</option>
        </select>
      </div>
      <div class="col-md-3 d-flex gap-2">
        <button type="submit" class="btn vf-btn-primary flex-grow-1">Apply Filter</button>
        <a href="<?= e(app_url('/modules/inventory/index.php')) ?>" class="btn vf-btn-secondary">Reset</a>
      </div>
    </form>
  </div>
</section>

<!-- Catalog & Variant Matrix Table -->
<section class="vf-card">
  <div class="vf-card-header">
    <h3 class="vf-card-title">Product Catalog</h3>
    <span class="small text-muted vf-mono"><?= count($products) ?> garment(s)</span>
  </div>
  <div class="vf-table-wrap">
    <table class="vf-table">
      <thead>
        <tr>
          <th>Garment &amp; Code</th>
          <th>Category</th>
          <th class="text-end">Purchase</th>
          <th class="text-end">Selling</th>
          <th class="text-end">Stock</th>
          <th>Size &amp; Colour Matrix</th>
          <th class="text-end">Actions</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($products)): ?>
          <tr>
            <td colspan="7" class="vf-empty-state">
              No garments matched your current filter. Try resetting filters or add a new clothing product.
            </td>
          </tr>
        <?php else: ?>
          <?php foreach ($products as $prod): ?>
            <?php
              $pid      = (int) $prod['id'];
              $variants = $variantsByProduct[$pid] ?? [];
              $margin   = (float) $prod['selling_price'] - (float) $prod['purchase_price'];
              $stockCls = (int) $prod['total_stock'] === 0
                ? 'vf-status-danger'
                : ((int) $prod['low_variant_count'] > 0 ? 'vf-status-warn' : 'vf-status-ok');
            ?>
            <tr>
              <td>
                <div class="d-flex align-items-center gap-3">
                  <?php if (!empty($prod['image_path'])): ?>
                    <img
                      src="<?= e(app_url('/' . ltrim((string) $prod['image_path'], '/'))) ?>"
                      alt="<?= e((string) $prod['name']) ?>"
                      class="vf-product-thumb"
                    >
                  <?php else: ?>
                    <div class="vf-product-thumb vf-product-thumb-fallback" aria-hidden="true">
                      <?= e(strtoupper(substr((string) $prod['name'], 0, 2))) ?>
                    </div>
                  <?php endif; ?>
                  <div>
                    <div class="fw-medium">
                      <?= e((string) $prod['name']) ?>
                      <?php if ($prod['status'] === 'inactive'): ?>
                        <span class="small text-muted">(Archived)</span>
                      <?php endif; ?>
                    </div>
                    <div class="small text-muted">
                      <span class="vf-mono"><?= e((string) $prod['product_code']) ?></span>
                      <?php if (!empty($prod['brand'])): ?>
                        <span aria-hidden="true">&middot;</span>
                        <span><?= e((string) $prod['brand']) ?></span>
                      <?php endif; ?>
                    </div>
                  </div>
                </div>
              </td>
              <td class="text-muted"><?= e((string) $prod['category_name']) ?></td>
              <td class="text-end vf-mono text-muted"><?= e(format_inr((float) $prod['purchase_price'])) ?></td>
              <td class="text-end">
                <div class="vf-mono fw-medium"><?= e(format_inr((float) $prod['selling_price'])) ?></div>
                <div class="small text-muted vf-mono">+<?= e(format_inr($margin)) ?></div>
              </td>
              <td class="text-end">
                <div class="vf-mono <?= $stockCls ?>"><?= (int) $prod['total_stock'] ?> pcs</div>
                <div class="small text-muted"><?= (int) $prod['variant_count'] ?> variants</div>
              </td>
              <td>
                <div class="vf-variant-summary-list">
                  <?php foreach ($variants as $v): ?>
                    <?php
                      $vLow = (int) $v['stock_quantity'] <= (int) $v['low_stock_threshold'];
                      $vCls = (int) $v['stock_quantity'] === 0 ? 'vf-status-danger' : ($vLow ? 'vf-status-warn' : '');
                    ?>
                    <div class="small">
                      <span class="vf-mono fw-medium"><?= e((string) $v['size']) ?></span>
                      <span class="text-muted">/</span>
                      <span class="vf-swatch" style="background: <?= e((string) $v['colour_hex']) ?>;"></span>
                      <span><?= e((string) $v['colour']) ?></span>
                      <span class="text-muted">&mdash;</span>
                      <span class="vf-mono <?= $vCls ?>"><?= (int) $v['stock_quantity'] ?></span>
                    </div>
                  <?php endforeach; ?>
                </div>
              </td>
              <td class="text-end text-nowrap">
                <a
                  href="<?= e(app_url('/modules/inventory/form.php?id=' . $pid)) ?>"
                  class="btn vf-btn-secondary btn-sm me-1"
                >
                  Edit
                </a>
                <form
                  method="POST"
                  action="<?= e(app_url('/modules/inventory/index.php')) ?>"
                  class="d-inline"
                  data-confirm-title="Delete or Archive Product"
                  data-confirm-message="Delete or archive this product? Products linked to sales or purchases will be archived to preserve invoice history."
                >
                  <?= csrf_field() ?>
                  <input type="hidden" name="action" value="delete_product">
                  <input type="hidden" name="product_id" value="<?= $pid ?>">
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

<!-- Category Manager Modal -->
<div class="modal fade" id="vfCategoriesModal" tabindex="-1" aria-labelledby="vfCategoriesModalLabel" aria-hidden="true">
  <div class="modal-dialog modal-dialog-centered">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title" id="vfCategoriesModalLabel">Clothing Categories</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body">
        <form method="POST" action="<?= e(app_url('/modules/inventory/categories.php')) ?>" class="mb-4">
          <?= csrf_field() ?>
          <input type="hidden" name="action" value="add">
          <div class="mb-2">
            <label for="cat_name" class="form-label">New Category Name</label>
            <input type="text" class="form-control" id="cat_name" name="name" placeholder="e.g., Festive Sarees" required>
          </div>
          <div class="mb-3">
            <label for="cat_desc" class="form-label">Description (Optional)</label>
            <input type="text" class="form-control" id="cat_desc" name="description" placeholder="Short description for staff">
          </div>
          <button type="submit" class="btn vf-btn-primary btn-sm">Add Category</button>
        </form>

        <div class="vf-table-wrap border rounded">
          <table class="vf-table">
            <thead>
              <tr>
                <th>Category</th>
                <th class="text-end">Products</th>
                <th class="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              <?php foreach ($categories as $cat): ?>
                <tr>
                  <td class="fw-medium"><?= e((string) $cat['name']) ?></td>
                  <td class="text-end vf-mono"><?= (int) $cat['product_count'] ?></td>
                  <td class="text-end">
                    <?php if ((int) $cat['product_count'] === 0): ?>
                      <form method="POST" action="<?= e(app_url('/modules/inventory/categories.php')) ?>" class="d-inline">
                        <?= csrf_field() ?>
                        <input type="hidden" name="action" value="delete">
                        <input type="hidden" name="category_id" value="<?= (int) $cat['id'] ?>">
                        <button type="submit" class="btn vf-btn-danger-outline btn-sm py-0 px-2">Remove</button>
                      </form>
                    <?php else: ?>
                      <span class="small text-muted">In use</span>
                    <?php endif; ?>
                  </td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</div>

<?php require_once dirname(__DIR__, 2) . '/includes/footer.php'; ?>
