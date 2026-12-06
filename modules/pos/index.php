<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/pos/index.php
 * Module 4: Billing & Point of Sale (POS Counter Console)
 * ============================================================================
 *
 * BCA Academic Explanation — Frontend-to-Backend POS Architecture:
 * ----------------------------------------------------------------
 * 1. PHP loads active garments, their size/colour variants with live stock,
 *    registered customers, and the configured GST rate from MySQL.
 * 2. assets/js/pos.js runs instant client-side search, variant picking, cart
 *    quantity capping, and live INR/GST calculations with zero page reloads.
 * 3. Clicking "Complete Sale" sends a CSRF-protected JSON POST request to
 *    modules/pos/checkout.php, which re-verifies stock & prices on the server
 *    inside a MySQL transaction and redirects to modules/pos/invoice.php.
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

$pageTitle   = 'Billing & POS';
$activePage  = 'pos';
$pageScripts = ['/assets/js/pos.js'];

$pdo          = get_db();
$shopSettings = get_shop_settings();

// Load categories for quick POS filtering
$categories = $pdo->query('SELECT id, name FROM categories ORDER BY name ASC')->fetchAll();

// Load active products and variants with stock quantities
$variantRows = $pdo->query(
    "SELECT
        pv.id AS variant_id,
        pv.product_id,
        pv.size,
        pv.colour,
        pv.colour_hex,
        pv.sku_variant,
        pv.stock_quantity,
        p.product_code,
        p.name AS product_name,
        p.brand,
        p.selling_price,
        p.category_id,
        c.name AS category_name
     FROM product_variants pv
     INNER JOIN products p ON p.id = pv.product_id
     INNER JOIN categories c ON c.id = p.category_id
     WHERE p.status = 'active'
     ORDER BY p.name ASC, FIELD(pv.size, 'S', 'M', 'L', 'XL', 'XXL'), pv.colour ASC"
)->fetchAll();

// Group variants under each product for a clean POS product-card selector
$catalog = [];
foreach ($variantRows as $row) {
    $pid = (int) $row['product_id'];
    if (!isset($catalog[$pid])) {
        $catalog[$pid] = [
            'id'            => $pid,
            'product_code'  => (string) $row['product_code'],
            'name'          => (string) $row['product_name'],
            'brand'         => (string) ($row['brand'] ?? ''),
            'category_id'   => (int) $row['category_id'],
            'category_name' => (string) $row['category_name'],
            'selling_price' => (float) $row['selling_price'],
            'variants'      => [],
        ];
    }
    $catalog[$pid]['variants'][] = [
        'id'             => (int) $row['variant_id'],
        'size'           => (string) $row['size'],
        'colour'         => (string) $row['colour'],
        'colour_hex'     => (string) $row['colour_hex'],
        'sku_variant'    => (string) $row['sku_variant'],
        'stock_quantity' => (int) $row['stock_quantity'],
    ];
}

$customers = $pdo->query(
    'SELECT id, full_name, mobile FROM customers ORDER BY full_name ASC'
)->fetchAll();

$recentInvoices = $pdo->query(
    "SELECT s.id, s.invoice_no, s.grand_total, s.payment_method, s.sale_date,
            COALESCE(c.full_name, 'Walk-in Customer') AS customer_name
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     ORDER BY s.id DESC
     LIMIT 6"
)->fetchAll();

$posBootstrap = [
    'catalog'         => array_values($catalog),
    'defaultGstRate'  => (float) $shopSettings['default_gst_rate'],
    'checkoutUrl'     => app_url('/modules/pos/checkout.php'),
    'csrfToken'       => csrf_token(),
];

require_once dirname(__DIR__, 2) . '/includes/header.php';
?>

<div class="vf-page-header">
  <div>
    <h2 class="vf-page-title">Billing &amp; Point of Sale (POS)</h2>
    <p class="vf-page-subtitle">
      Select size &amp; colour variants, apply discounts and configurable GST, and generate printable INR tax invoices.
    </p>
  </div>
  <a href="<?= e(app_url('/modules/inventory/index.php')) ?>" class="btn vf-btn-secondary btn-sm">
    Check Inventory
  </a>
</div>

<div class="row g-4 align-items-start">
  <!-- Left Column: Product Search & Size/Colour Variant Selector -->
  <div class="col-lg-7">
    <section class="vf-card mb-4">
      <div class="vf-card-body py-3 border-bottom">
        <div class="row g-2">
          <div class="col-md-7">
            <input
              type="search"
              class="form-control"
              id="vfPosSearch"
              placeholder="Search garment name, product code, or variant SKU..."
              autocomplete="off"
            >
          </div>
          <div class="col-md-5">
            <select class="form-select" id="vfPosCategoryFilter" aria-label="Filter by category">
              <option value="0">All Clothing Categories</option>
              <?php foreach ($categories as $cat): ?>
                <option value="<?= (int) $cat['id'] ?>"><?= e((string) $cat['name']) ?></option>
              <?php endforeach; ?>
            </select>
          </div>
        </div>
      </div>

      <div class="vf-card-body" id="vfPosCatalogContainer">
        <!-- Populated dynamically by assets/js/pos.js -->
      </div>
    </section>

    <!-- Recent Invoices Strip -->
    <section class="vf-card">
      <div class="vf-card-header">
        <h3 class="vf-card-title">Recent Invoices</h3>
        <span class="small text-muted">Click any invoice to reprint</span>
      </div>
      <div class="vf-table-wrap">
        <table class="vf-table">
          <thead>
            <tr>
              <th>Invoice No</th>
              <th>Customer</th>
              <th>Payment</th>
              <th class="text-end">Total</th>
              <th class="text-end">Invoice</th>
            </tr>
          </thead>
          <tbody>
            <?php if (empty($recentInvoices)): ?>
              <tr><td colspan="5" class="vf-empty-state">No invoices generated yet.</td></tr>
            <?php else: ?>
              <?php foreach ($recentInvoices as $inv): ?>
                <tr>
                  <td class="vf-mono fw-medium"><?= e((string) $inv['invoice_no']) ?></td>
                  <td><?= e((string) $inv['customer_name']) ?></td>
                  <td class="text-muted"><?= e((string) $inv['payment_method']) ?></td>
                  <td class="text-end vf-mono"><?= e(format_inr((float) $inv['grand_total'])) ?></td>
                  <td class="text-end">
                    <a href="<?= e(app_url('/modules/pos/invoice.php?id=' . (int) $inv['id'])) ?>" class="btn vf-btn-secondary btn-sm py-0 px-2">
                      View / Print
                    </a>
                  </td>
                </tr>
              <?php endforeach; ?>
            <?php endif; ?>
          </tbody>
        </table>
      </div>
    </section>
  </div>

  <!-- Right Column: Active POS Cart & Tax Checkout -->
  <div class="col-lg-5">
    <section class="vf-card vf-pos-cart-card">
      <div class="vf-card-header">
        <h3 class="vf-card-title">Current Bill Cart</h3>
        <button type="button" class="vf-text-action" id="vfPosClearCartBtn">Clear Cart</button>
      </div>

      <div class="vf-card-body border-bottom py-3">
        <label for="vfPosCustomer" class="form-label">Customer</label>
        <select class="form-select form-select-sm" id="vfPosCustomer">
          <option value="">Walk-in Customer (No profile)</option>
          <?php foreach ($customers as $cust): ?>
            <option value="<?= (int) $cust['id'] ?>">
              <?= e((string) $cust['full_name']) ?> (<?= e((string) $cust['mobile']) ?>)
            </option>
          <?php endforeach; ?>
        </select>
      </div>

      <div id="vfPosCartItems" class="vf-pos-cart-list">
        <!-- Populated dynamically by assets/js/pos.js -->
      </div>

      <div class="vf-card-body border-top" style="background: var(--vf-surface-subtle);">
        <div class="row g-2 mb-3">
          <div class="col-6">
            <label for="vfPosDiscountType" class="form-label">Discount Type</label>
            <select class="form-select form-select-sm" id="vfPosDiscountType">
              <option value="flat">Flat (₹)</option>
              <option value="percent">Percent (%)</option>
            </select>
          </div>
          <div class="col-6">
            <label for="vfPosDiscountValue" class="form-label">Discount Value</label>
            <input type="number" step="0.01" min="0" class="form-control form-control-sm vf-mono text-end" id="vfPosDiscountValue" value="0">
          </div>
          <div class="col-6">
            <label for="vfPosGstRate" class="form-label">GST Rate (%)</label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="28"
              class="form-control form-control-sm vf-mono text-end"
              id="vfPosGstRate"
              value="<?= e(number_format((float) $shopSettings['default_gst_rate'], 2, '.', '')) ?>"
            >
          </div>
          <div class="col-6">
            <label for="vfPosPaymentMethod" class="form-label">Payment Method</label>
            <select class="form-select form-select-sm" id="vfPosPaymentMethod">
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Card">Card</option>
              <option value="Split">Split</option>
            </select>
          </div>
        </div>

        <div class="vf-bill-summary">
          <div class="vf-bill-row">
            <span class="text-muted">Subtotal</span>
            <span class="vf-mono" id="vfBillSubtotal">₹0.00</span>
          </div>
          <div class="vf-bill-row">
            <span class="text-muted">Discount</span>
            <span class="vf-mono vf-status-ok" id="vfBillDiscount">-₹0.00</span>
          </div>
          <div class="vf-bill-row">
            <span class="text-muted">GST (<span id="vfBillGstLabel"><?= e(number_format((float) $shopSettings['default_gst_rate'], 2)) ?></span>%)</span>
            <span class="vf-mono" id="vfBillGst">₹0.00</span>
          </div>
          <div class="vf-bill-row vf-bill-grand">
            <span>Grand Total</span>
            <span class="vf-mono" id="vfBillGrandTotal">₹0.00</span>
          </div>
        </div>

        <div id="vfPosErrorBox" class="alert vf-alert vf-alert-danger mt-3 mb-0 d-none" role="alert"></div>

        <button type="button" class="btn vf-btn-primary w-100 py-2 mt-3" id="vfPosCheckoutBtn" disabled>
          Complete Sale &amp; Print Invoice
        </button>
      </div>
    </section>
  </div>
</div>

<script id="vfPosBootstrapData" type="application/json">
<?= json_encode($posBootstrap, JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE) ?>
</script>

<?php require_once dirname(__DIR__, 2) . '/includes/footer.php'; ?>
