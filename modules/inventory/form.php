<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/inventory/form.php
 * Module 3: Add / Edit Clothing Product & Size/Colour Variants
 * ============================================================================
 *
 * BCA Academic Explanation — Atomic Product + Variant Persistence:
 * ----------------------------------------------------------------
 * Creating or editing a clothing product touches TWO tables simultaneously:
 *   1. `products`         (master garment info, unique product_code, prices)
 *   2. `product_variants` (size S–XXL, colour, colour_hex, stock_quantity)
 *
 * Both writes run inside a single MySQL PDO transaction (`beginTransaction`
 * -> `commit` / `rollBack`) so a duplicate size/colour pair or validation
 * error never leaves a half-saved product without its variants.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$pdo = get_db();

$allowedSizes = ['S', 'M', 'L', 'XL', 'XXL'];
$editId       = (int) ($_GET['id'] ?? $_POST['product_id'] ?? 0);
$isEdit       = $editId > 0;
$errors       = [];

// Load available clothing categories
$categories = $pdo->query('SELECT id, name FROM categories ORDER BY name ASC')->fetchAll();

// Default form state
$product = [
    'id'             => 0,
    'category_id'    => $categories[0]['id'] ?? 0,
    'product_code'   => '',
    'name'           => '',
    'brand'          => '',
    'fabric'         => '',
    'description'    => '',
    'purchase_price' => '',
    'selling_price'  => '',
    'image_path'     => null,
    'status'         => 'active',
];

$variants = [
    ['id' => 0, 'size' => 'M', 'colour' => 'Navy Blue', 'colour_hex' => '#1E3A8A', 'sku_variant' => '', 'stock_quantity' => 10, 'low_stock_threshold' => 5],
];

// If editing, load existing product & its variants
if ($isEdit && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->prepare('SELECT * FROM products WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => $editId]);
    $found = $stmt->fetch();

    if (!$found) {
        set_flash('danger', 'Requested product was not found.');
        redirect('/modules/inventory/index.php');
    }

    $product = $found;
    $vStmt = $pdo->prepare(
        "SELECT id, size, colour, colour_hex, sku_variant, stock_quantity, low_stock_threshold
         FROM product_variants
         WHERE product_id = :pid
         ORDER BY FIELD(size, 'S', 'M', 'L', 'XL', 'XXL'), colour ASC"
    );
    $vStmt->execute([':pid' => $editId]);
    $loadedVariants = $vStmt->fetchAll();
    if (!empty($loadedVariants)) {
        $variants = $loadedVariants;
    }
}

/**
 * Validates and saves an uploaded product image safely to assets/images/products/.
 * Checks MIME type using PHP finfo (never trusts client-supplied MIME header).
 *
 * @return array{path: ?string, error: ?string}
 */
function handle_product_image_upload(array $file): array
{
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
        return ['path' => null, 'error' => null];
    }

    if (($file['error'] ?? UPLOAD_ERR_OK) !== UPLOAD_ERR_OK) {
        return ['path' => null, 'error' => 'Image upload failed. Please try again.'];
    }

    if ((int) ($file['size'] ?? 0) > UPLOAD_MAX_BYTES) {
        return ['path' => null, 'error' => 'Product image must be smaller than 2 MB.'];
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime  = (string) $finfo->file((string) $file['tmp_name']);
    $allowedMimes = [
        'image/jpeg' => 'jpg',
        'image/png'  => 'png',
        'image/webp' => 'webp',
    ];

    if (!isset($allowedMimes[$mime])) {
        return ['path' => null, 'error' => 'Only JPG, PNG, and WebP images are permitted.'];
    }

    if (!is_dir(UPLOAD_DIR_PRODUCTS)) {
        mkdir(UPLOAD_DIR_PRODUCTS, 0755, true);
    }

    $filename = 'prod_' . bin2hex(random_bytes(8)) . '.' . $allowedMimes[$mime];
    $destPath = UPLOAD_DIR_PRODUCTS . $filename;

    if (!move_uploaded_file((string) $file['tmp_name'], $destPath)) {
        return ['path' => null, 'error' => 'Could not store uploaded image on server.'];
    }

    return ['path' => 'assets/images/products/' . $filename, 'error' => null];
}

// Handle POST submission (Add or Edit Product + Variants)
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verify_csrf((string) ($_POST['csrf_token'] ?? ''))) {
        $errors[] = 'Security token mismatch. Please reload and submit again.';
    }

    $product['category_id']    = (int) ($_POST['category_id'] ?? 0);
    $product['product_code']   = strtoupper(trim((string) ($_POST['product_code'] ?? '')));
    $product['name']           = trim((string) ($_POST['name'] ?? ''));
    $product['brand']          = trim((string) ($_POST['brand'] ?? ''));
    $product['fabric']         = trim((string) ($_POST['fabric'] ?? ''));
    $product['description']    = trim((string) ($_POST['description'] ?? ''));
    $product['purchase_price'] = trim((string) ($_POST['purchase_price'] ?? ''));
    $product['selling_price']  = trim((string) ($_POST['selling_price'] ?? ''));
    $product['status']         = in_array($_POST['status'] ?? 'active', ['active', 'inactive'], true)
        ? (string) $_POST['status']
        : 'active';

    // Preserve existing image path directly from database on edit (never trust client hidden path)
    $product['image_path'] = null;
    if ($isEdit) {
        $imgStmt = $pdo->prepare('SELECT image_path FROM products WHERE id = :id LIMIT 1');
        $imgStmt->execute([':id' => $editId]);
        $existingImg = $imgStmt->fetchColumn();
        $product['image_path'] = is_string($existingImg) && $existingImg !== '' ? $existingImg : null;
    }

    // Validate product master fields
    if ($product['name'] === '') {
        $errors[] = 'Product name is required.';
    }
    if ($product['product_code'] === '' || !preg_match('/^[A-Z0-9\-]{3,30}$/', $product['product_code'])) {
        $errors[] = 'Product code must be 3–30 uppercase letters, digits, or hyphens (e.g., ST-SH-105).';
    }
    if ($product['category_id'] <= 0) {
        $errors[] = 'Please select a clothing category.';
    }
    if (!is_numeric($product['purchase_price']) || (float) $product['purchase_price'] < 0) {
        $errors[] = 'Purchase price must be a non-negative number.';
    }
    if (!is_numeric($product['selling_price']) || (float) $product['selling_price'] < 0) {
        $errors[] = 'Selling price must be a non-negative number.';
    }

    // Parse & validate submitted variant rows
    $vIds        = $_POST['variant_id'] ?? [];
    $vSizes      = $_POST['variant_size'] ?? [];
    $vColours    = $_POST['variant_colour'] ?? [];
    $vHexes      = $_POST['variant_hex'] ?? [];
    $vStocks     = $_POST['variant_stock'] ?? [];
    $vThresholds = $_POST['variant_threshold'] ?? [];

    $parsedVariants = [];
    $seenCombos     = [];

    for ($i = 0, $n = count($vSizes); $i < $n; $i++) {
        $size   = (string) ($vSizes[$i] ?? '');
        $colour = trim((string) ($vColours[$i] ?? ''));
        $hex    = trim((string) ($vHexes[$i] ?? '#1E293B'));
        $stock  = (int) ($vStocks[$i] ?? -1);
        $thresh = max(0, (int) ($vThresholds[$i] ?? 5));
        $vid    = (int) ($vIds[$i] ?? 0);

        if ($colour === '') {
            continue;
        }
        if (!in_array($size, $allowedSizes, true)) {
            $errors[] = 'Invalid garment size detected.';
            continue;
        }
        if ($stock < 0) {
            $errors[] = "Stock quantity cannot be negative for {$size} / {$colour}.";
            continue;
        }
        if (!preg_match('/^#[0-9A-Fa-f]{6}$/', $hex)) {
            $hex = '#1E293B';
        }

        $comboKey = $size . '|' . strtolower($colour);
        if (isset($seenCombos[$comboKey])) {
            $errors[] = "Duplicate size and colour combination: {$size} / {$colour}.";
            continue;
        }
        $seenCombos[$comboKey] = true;

        $colourCode = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $colour));
        $colourCode = substr($colourCode !== '' ? $colourCode : 'CLR', 0, 3);

        $parsedVariants[] = [
            'id'                  => $vid,
            'size'                => $size,
            'colour'              => $colour,
            'colour_hex'          => $hex,
            'sku_variant'         => $product['product_code'] . '-' . $size . '-' . $colourCode,
            'stock_quantity'      => $stock,
            'low_stock_threshold' => $thresh,
        ];
    }

    if (empty($parsedVariants)) {
        $errors[] = 'Add at least one size and colour variant for this garment.';
    } else {
        $variants = $parsedVariants;
    }

    // Handle optional image upload if no validation errors so far
    if (empty($errors) && isset($_FILES['product_image'])) {
        $upload = handle_product_image_upload($_FILES['product_image']);
        if ($upload['error'] !== null) {
            $errors[] = $upload['error'];
        } elseif ($upload['path'] !== null) {
            $product['image_path'] = $upload['path'];
        }
    }

    // Persist inside an atomic MySQL transaction
    if (empty($errors)) {
        try {
            $pdo->beginTransaction();

            if ($isEdit) {
                $updProd = $pdo->prepare(
                    'UPDATE products
                     SET category_id = :category_id,
                         product_code = :product_code,
                         name = :name,
                         brand = :brand,
                         fabric = :fabric,
                         description = :description,
                         purchase_price = :purchase_price,
                         selling_price = :selling_price,
                         image_path = :image_path,
                         status = :status
                     WHERE id = :id'
                );
                $updProd->execute([
                    ':category_id'    => $product['category_id'],
                    ':product_code'   => $product['product_code'],
                    ':name'           => $product['name'],
                    ':brand'          => $product['brand'] !== '' ? $product['brand'] : null,
                    ':fabric'         => $product['fabric'] !== '' ? $product['fabric'] : null,
                    ':description'    => $product['description'] !== '' ? $product['description'] : null,
                    ':purchase_price' => (float) $product['purchase_price'],
                    ':selling_price'  => (float) $product['selling_price'],
                    ':image_path'     => $product['image_path'],
                    ':status'         => $product['status'],
                    ':id'             => $editId,
                ]);
                $productId = $editId;
            } else {
                $insProd = $pdo->prepare(
                    'INSERT INTO products
                     (category_id, product_code, name, brand, fabric, description, purchase_price, selling_price, image_path, status)
                     VALUES
                     (:category_id, :product_code, :name, :brand, :fabric, :description, :purchase_price, :selling_price, :image_path, :status)'
                );
                $insProd->execute([
                    ':category_id'    => $product['category_id'],
                    ':product_code'   => $product['product_code'],
                    ':name'           => $product['name'],
                    ':brand'          => $product['brand'] !== '' ? $product['brand'] : null,
                    ':fabric'         => $product['fabric'] !== '' ? $product['fabric'] : null,
                    ':description'    => $product['description'] !== '' ? $product['description'] : null,
                    ':purchase_price' => (float) $product['purchase_price'],
                    ':selling_price'  => (float) $product['selling_price'],
                    ':image_path'     => $product['image_path'],
                    ':status'         => $product['status'],
                ]);
                $productId = (int) $pdo->lastInsertId();
            }

            // On edit, safely delete removed variants that are not referenced in invoices/purchases/returns
            $preservedRemovedCount = 0;
            if ($isEdit) {
                $existingVarStmt = $pdo->prepare('SELECT id FROM product_variants WHERE product_id = :pid');
                $existingVarStmt->execute([':pid' => $productId]);
                $existingVariantIds = array_map('intval', $existingVarStmt->fetchAll(PDO::FETCH_COLUMN));

                $keptVariantIds = [];
                foreach ($parsedVariants as $v) {
                    if ($v['id'] > 0) {
                        $keptVariantIds[] = (int) $v['id'];
                    }
                }
                $removedVariantIds = array_values(array_diff($existingVariantIds, $keptVariantIds));

                if (!empty($removedVariantIds)) {
                    $checkVarRef = $pdo->prepare(
                        'SELECT
                            (SELECT COUNT(*) FROM sale_items WHERE variant_id = :v1) +
                            (SELECT COUNT(*) FROM purchase_items WHERE variant_id = :v2) +
                            (SELECT COUNT(*) FROM return_items WHERE original_variant_id = :v3 OR exchange_variant_id = :v4) AS refs'
                    );
                    $delVariant = $pdo->prepare('DELETE FROM product_variants WHERE id = :id AND product_id = :pid');

                    foreach ($removedVariantIds as $remId) {
                        $checkVarRef->execute([
                            ':v1' => $remId,
                            ':v2' => $remId,
                            ':v3' => $remId,
                            ':v4' => $remId,
                        ]);
                        if ((int) $checkVarRef->fetchColumn() > 0) {
                            $preservedRemovedCount++;
                        } else {
                            $delVariant->execute([':id' => $remId, ':pid' => $productId]);
                        }
                    }
                }
            }

            // Upsert variants (update existing by ID, insert new rows)
            $updVariant = $pdo->prepare(
                'UPDATE product_variants
                 SET size = :size,
                     colour = :colour,
                     colour_hex = :colour_hex,
                     sku_variant = :sku_variant,
                     stock_quantity = :stock_quantity,
                     low_stock_threshold = :low_stock_threshold
                 WHERE id = :id AND product_id = :product_id'
            );

            $insVariant = $pdo->prepare(
                'INSERT INTO product_variants
                 (product_id, size, colour, colour_hex, sku_variant, stock_quantity, low_stock_threshold)
                 VALUES
                 (:product_id, :size, :colour, :colour_hex, :sku_variant, :stock_quantity, :low_stock_threshold)'
            );

            $usedSkus = [];
            foreach ($parsedVariants as $idx => $v) {
                // Guarantee unique sku_variant even if two colours share same 3-letter prefix
                $sku = $v['sku_variant'];
                if (isset($usedSkus[$sku])) {
                    $sku .= '-' . ($idx + 1);
                }
                $usedSkus[$sku] = true;

                if ($v['id'] > 0 && $isEdit) {
                    $updVariant->execute([
                        ':size'                => $v['size'],
                        ':colour'              => $v['colour'],
                        ':colour_hex'          => $v['colour_hex'],
                        ':sku_variant'         => $sku,
                        ':stock_quantity'      => $v['stock_quantity'],
                        ':low_stock_threshold' => $v['low_stock_threshold'],
                        ':id'                  => $v['id'],
                        ':product_id'          => $productId,
                    ]);
                } else {
                    $insVariant->execute([
                        ':product_id'          => $productId,
                        ':size'                => $v['size'],
                        ':colour'              => $v['colour'],
                        ':colour_hex'          => $v['colour_hex'],
                        ':sku_variant'         => $sku,
                        ':stock_quantity'      => $v['stock_quantity'],
                        ':low_stock_threshold' => $v['low_stock_threshold'],
                    ]);
                }
            }

            $pdo->commit();
            if ($isEdit && $preservedRemovedCount > 0) {
                set_flash('warning', "Product updated. {$preservedRemovedCount} removed variant(s) were preserved because they are linked to historical transactions.");
            } else {
                set_flash('success', $isEdit ? 'Product and variants updated successfully.' : 'New garment added to inventory.');
            }
            redirect('/modules/inventory/index.php');
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            if ((string) $e->getCode() === '23000') {
                $errors[] = 'Product code or variant SKU already exists. Please use a unique product code.';
            } else {
                error_log('[VastraFlow Product Save Error] ' . $e->getMessage());
                $errors[] = 'Could not save product. Please verify inputs and try again.';
            }
        }
    }
}

$pageTitle   = $isEdit ? 'Edit Product' : 'Add Product';
$activePage  = 'inventory';
$pageScripts = ['/assets/js/inventory.js'];

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header">
  <div>
    <h2 class="vf-page-title"><?= $isEdit ? 'Edit Clothing Product' : 'Add New Clothing Product' ?></h2>
    <p class="vf-page-subtitle">
      Define garment specifications, INR pricing, and size-by-colour stock variants.
    </p>
  </div>
  <a href="<?= e(app_url('/modules/inventory/index.php')) ?>" class="btn vf-btn-secondary btn-sm">
    Back to Inventory
  </a>
</div>

<?php if (!empty($errors)): ?>
  <div class="alert vf-alert vf-alert-danger mb-4" role="alert">
    <div class="fw-semibold mb-1">Please fix the following before saving:</div>
    <ul class="mb-0 ps-3">
      <?php foreach ($errors as $err): ?>
        <li><?= e($err) ?></li>
      <?php endforeach; ?>
    </ul>
  </div>
<?php endif; ?>

<form method="POST" action="<?= e(app_url('/modules/inventory/form.php' . ($isEdit ? '?id=' . $editId : ''))) ?>" enctype="multipart/form-data">
  <?= csrf_field() ?>
  <input type="hidden" name="product_id" value="<?= $editId ?>">
  <input type="hidden" name="existing_image_path" value="<?= e((string) ($product['image_path'] ?? '')) ?>">

  <div class="row g-4">
    <!-- Left Column: Product Details -->
    <div class="col-lg-5">
      <section class="vf-card">
        <div class="vf-card-header">
          <h3 class="vf-card-title">Garment Details</h3>
        </div>
        <div class="vf-card-body">
          <div class="row g-3">
            <div class="col-sm-6">
              <label for="product_code" class="form-label">Unique Product Code *</label>
              <input
                type="text"
                class="form-control vf-mono"
                id="product_code"
                name="product_code"
                value="<?= e((string) $product['product_code']) ?>"
                placeholder="ST-SH-105"
                required
              >
            </div>
            <div class="col-sm-6">
              <label for="category_id" class="form-label">Clothing Category *</label>
              <select class="form-select" id="category_id" name="category_id" required>
                <option value="">Select Category</option>
                <?php foreach ($categories as $cat): ?>
                  <option value="<?= (int) $cat['id'] ?>" <?= (int) $product['category_id'] === (int) $cat['id'] ? 'selected' : '' ?>>
                    <?= e((string) $cat['name']) ?>
                  </option>
                <?php endforeach; ?>
              </select>
            </div>

            <div class="col-12">
              <label for="name" class="form-label">Product Name *</label>
              <input
                type="text"
                class="form-control"
                id="name"
                name="name"
                value="<?= e((string) $product['name']) ?>"
                placeholder="e.g., Supima Cotton Formal Shirt"
                required
              >
            </div>

            <div class="col-sm-6">
              <label for="brand" class="form-label">Brand / Label</label>
              <input type="text" class="form-control" id="brand" name="brand" value="<?= e((string) ($product['brand'] ?? '')) ?>" placeholder="StoreTrack Studio">
            </div>
            <div class="col-sm-6">
              <label for="fabric" class="form-label">Fabric Composition</label>
              <input type="text" class="form-control" id="fabric" name="fabric" value="<?= e((string) ($product['fabric'] ?? '')) ?>" placeholder="100% Cotton">
            </div>

            <div class="col-sm-6">
              <label for="purchase_price" class="form-label">Purchase Price (₹) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                class="form-control vf-mono"
                id="purchase_price"
                name="purchase_price"
                value="<?= e((string) $product['purchase_price']) ?>"
                required
              >
            </div>
            <div class="col-sm-6">
              <label for="selling_price" class="form-label">Selling Price (₹) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                class="form-control vf-mono"
                id="selling_price"
                name="selling_price"
                value="<?= e((string) $product['selling_price']) ?>"
                required
              >
            </div>

            <div class="col-12">
              <div class="small text-muted" id="vfMarginPreview">
                Estimated unit margin: <span class="vf-mono fw-medium text-dark">₹0.00</span>
              </div>
            </div>

            <div class="col-12">
              <label for="description" class="form-label">Description</label>
              <textarea class="form-control" id="description" name="description" rows="3" placeholder="Fit, weave, wash care, or styling notes..."><?= e((string) ($product['description'] ?? '')) ?></textarea>
            </div>

            <div class="col-sm-8">
              <label for="product_image" class="form-label">Product Image (JPG/PNG/WebP, max 2 MB)</label>
              <input type="file" class="form-control" id="product_image" name="product_image" accept=".jpg,.jpeg,.png,.webp">
            </div>
            <div class="col-sm-4">
              <label for="status" class="form-label">Status</label>
              <select class="form-select" id="status" name="status">
                <option value="active" <?= $product['status'] === 'active' ? 'selected' : '' ?>>Active</option>
                <option value="inactive" <?= $product['status'] === 'inactive' ? 'selected' : '' ?>>Archived</option>
              </select>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- Right Column: Size & Colour Variant Matrix -->
    <div class="col-lg-7">
      <section class="vf-card">
        <div class="vf-card-header">
          <div>
            <h3 class="vf-card-title">Size &amp; Colour Stock Matrix</h3>
            <div class="small text-muted">Each size (S–XXL) and colour combination maintains its own stock count.</div>
          </div>
          <button type="button" class="btn vf-btn-secondary btn-sm" id="vfAddVariantRowBtn">
            + Add Variant Row
          </button>
        </div>
        <div class="vf-table-wrap">
          <table class="vf-table" id="vfVariantsTable">
            <thead>
              <tr>
                <th style="width: 96px;">Size</th>
                <th>Colour Name</th>
                <th style="width: 72px;">Swatch</th>
                <th style="width: 105px;" class="text-end">Stock Qty</th>
                <th style="width: 105px;" class="text-end">Low Alert</th>
                <th style="width: 64px;" class="text-end"></th>
              </tr>
            </thead>
            <tbody id="vfVariantRowsBody">
              <?php foreach ($variants as $v): ?>
                <tr class="vf-variant-row">
                  <td>
                    <input type="hidden" name="variant_id[]" value="<?= (int) ($v['id'] ?? 0) ?>">
                    <select class="form-select form-select-sm vf-mono" name="variant_size[]" required>
                      <?php foreach ($allowedSizes as $sz): ?>
                        <option value="<?= $sz ?>" <?= ((string) $v['size']) === $sz ? 'selected' : '' ?>><?= $sz ?></option>
                      <?php endforeach; ?>
                    </select>
                  </td>
                  <td>
                    <input
                      type="text"
                      class="form-control form-control-sm"
                      name="variant_colour[]"
                      value="<?= e((string) $v['colour']) ?>"
                      placeholder="e.g., Navy Blue"
                      required
                    >
                  </td>
                  <td>
                    <input
                      type="color"
                      class="form-control form-control-color form-control-sm w-100"
                      name="variant_hex[]"
                      value="<?= e((string) ($v['colour_hex'] ?? '#1E293B')) ?>"
                      title="Choose colour swatch"
                    >
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      class="form-control form-control-sm text-end vf-mono"
                      name="variant_stock[]"
                      value="<?= (int) ($v['stock_quantity'] ?? 0) ?>"
                      required
                    >
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      class="form-control form-control-sm text-end vf-mono"
                      name="variant_threshold[]"
                      value="<?= (int) ($v['low_stock_threshold'] ?? 5) ?>"
                      required
                    >
                  </td>
                  <td class="text-end">
                    <button type="button" class="btn vf-btn-danger-outline btn-sm py-1 px-2 vf-remove-variant-btn" title="Remove row">
                      &times;
                    </button>
                  </td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
        <div class="vf-card-body border-top d-flex justify-content-between align-items-center">
          <span class="small text-muted">Negative stock quantities are blocked at both PHP and MySQL levels.</span>
          <button type="submit" class="btn vf-btn-primary">
            <?= $isEdit ? 'Save Product Changes' : 'Create Product & Variants' ?>
          </button>
        </div>
      </section>
    </div>
  </div>
</form>

<?php require_once dirname(__DIR__, 2) . '/includes/footer.php'; ?>
