/**
 * ============================================================================
 * VastraFlow – Interactive Browser Preview Data Store
 * File: assets/js/preview-db.js
 * Purpose: Pure Vanilla JS relational mirror of database/vastraflow_db.sql
 *          (13 tables) so every module can be tested interactively in the
 *          AI Studio HTML preview without requiring XAMPP/MySQL locally.
 *          In XAMPP, Core PHP + MySQL PDO handles all persistence.
 * ============================================================================
 */

(function (window) {
  'use strict';

  const STORAGE_KEY = 'storetrack_preview_db_v3';

  function daysAgoISO(days) {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d.toISOString().slice(0, 19).replace('T', ' ');
  }

  function daysAgoDate(days) {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d.toISOString().slice(0, 10);
  }

  function buildSeedData() {
    return {
      admins: [
        {
          id: 1,
          full_name: 'Aarav Kulkarni',
          email: 'admin@storetrack.in',
          role: 'Owner',
          phone: '+91 98201 44510',
          is_active: 1,
          last_login_at: daysAgoISO(0),
        },
      ],
      shop_settings: [
        {
          id: 1,
          shop_name: 'StoreTrack Apparel',
          tagline: 'Contemporary Clothing & Ethnic Wear',
          address: '42 MG Road, Heritage Plaza, Ground Floor',
          city: 'Pune',
          state: 'Maharashtra',
          pincode: '411001',
          phone: '+91 98201 44510',
          email: 'billing@storetrack.in',
          gstin: '27AABCV4829K1Z5',
          default_gst_rate: 12.0,
          invoice_prefix: 'ST',
          currency_symbol: '₹',
          receipt_footer:
            'Thank you for shopping with StoreTrack. Size exchanges accepted within 7 days with original price tag and invoice.',
        },
      ],
      categories: [
        { id: 1, name: "Men's Shirts", slug: 'mens-shirts', description: 'Formal, linen, and casual tailored cotton shirts' },
        { id: 2, name: 'Denim & Trousers', slug: 'denim-trousers', description: 'Slim-fit jeans, stretch chinos, and formal trousers' },
        { id: 3, name: 'Ethnic Kurtas', slug: 'ethnic-kurtas', description: 'Festive cotton, silk-blend, and chikankari kurtas' },
        { id: 4, name: "Women's Kurtis & Sets", slug: 'womens-kurtis-sets', description: 'Block-print cotton kurtis and festive co-ord sets' },
        { id: 5, name: 'T-Shirts & Polos', slug: 'tshirts-polos', description: 'Combed cotton crew necks and knitted pique polos' },
        { id: 6, name: 'Outerwear & Jackets', slug: 'outerwear-jackets', description: 'Denim overshirts, Nehru jackets, and light layers' },
      ],
      products: [
        { id: 1, category_id: 1, product_code: 'VF-SH-101', name: 'Oxford Button-Down Shirt', brand: 'Vastra Studio', fabric: '100% Combed Cotton', purchase_price: 680.0, selling_price: 1299.0, status: 'active' },
        { id: 2, category_id: 1, product_code: 'VF-SH-102', name: 'Pure Linen Mandarin Shirt', brand: 'Kora Looms', fabric: 'European Flax Linen', purchase_price: 920.0, selling_price: 1799.0, status: 'active' },
        { id: 3, category_id: 2, product_code: 'VF-DN-201', name: 'Selvedge Tapered Denim Jeans', brand: 'Indigo Craft', fabric: '12oz Stretch Denim', purchase_price: 1050.0, selling_price: 1999.0, status: 'active' },
        { id: 4, category_id: 2, product_code: 'VF-TR-202', name: 'Stretch Cotton Twill Chinos', brand: 'Vastra Studio', fabric: 'Cotton Elastane Twill', purchase_price: 760.0, selling_price: 1499.0, status: 'active' },
        { id: 5, category_id: 3, product_code: 'VF-KU-301', name: 'Jaipur Handblock Cotton Kurta', brand: 'Aangan Ethnic', fabric: 'Mulmul Cotton', purchase_price: 620.0, selling_price: 1249.0, status: 'active' },
        { id: 6, category_id: 3, product_code: 'VF-KU-302', name: 'Silk-Blend Festive Kurta', brand: 'Aangan Ethnic', fabric: 'Art Silk Cotton Blend', purchase_price: 1180.0, selling_price: 2299.0, status: 'active' },
        { id: 7, category_id: 4, product_code: 'VF-WK-401', name: 'Anarkali Printed Kurti Set', brand: 'Meera Weaves', fabric: 'Cambric Cotton', purchase_price: 1100.0, selling_price: 2199.0, status: 'active' },
        { id: 8, category_id: 4, product_code: 'VF-WK-402', name: 'A-Line Pastel Chikankari Kurti', brand: 'Meera Weaves', fabric: 'Modal Viscose', purchase_price: 790.0, selling_price: 1599.0, status: 'active' },
        { id: 9, category_id: 5, product_code: 'VF-TS-501', name: 'Pique Knit Collar Polo', brand: 'Vastra Basics', fabric: '220 GSM Cotton Pique', purchase_price: 410.0, selling_price: 849.0, status: 'active' },
        { id: 10, category_id: 6, product_code: 'VF-JK-601', name: 'Textured Linen Nehru Jacket', brand: 'Aangan Ethnic', fabric: 'Linen Cotton Blend', purchase_price: 1250.0, selling_price: 2499.0, status: 'active' },
      ],
      product_variants: [
        { id: 1, product_id: 1, size: 'M', colour: 'Crisp White', colour_hex: '#F8FAFC', sku_variant: 'VF-SH-101-M-WHT', stock_quantity: 18, low_stock_threshold: 5 },
        { id: 2, product_id: 1, size: 'L', colour: 'Crisp White', colour_hex: '#F8FAFC', sku_variant: 'VF-SH-101-L-WHT', stock_quantity: 14, low_stock_threshold: 5 },
        { id: 3, product_id: 1, size: 'XL', colour: 'Sky Blue', colour_hex: '#38BDF8', sku_variant: 'VF-SH-101-XL-SKY', stock_quantity: 3, low_stock_threshold: 5 },
        { id: 4, product_id: 1, size: 'L', colour: 'Navy Blue', colour_hex: '#1E3A8A', sku_variant: 'VF-SH-101-L-NVY', stock_quantity: 11, low_stock_threshold: 5 },
        { id: 5, product_id: 2, size: 'M', colour: 'Sand Beige', colour_hex: '#D6C6B2', sku_variant: 'VF-SH-102-M-BGE', stock_quantity: 9, low_stock_threshold: 5 },
        { id: 6, product_id: 2, size: 'L', colour: 'Olive Green', colour_hex: '#4D7C0F', sku_variant: 'VF-SH-102-L-OLV', stock_quantity: 4, low_stock_threshold: 5 },
        { id: 7, product_id: 2, size: 'XL', colour: 'Sand Beige', colour_hex: '#D6C6B2', sku_variant: 'VF-SH-102-XL-BGE', stock_quantity: 7, low_stock_threshold: 5 },
        { id: 8, product_id: 3, size: 'M', colour: 'Dark Indigo', colour_hex: '#1E293B', sku_variant: 'VF-DN-201-M-IND', stock_quantity: 12, low_stock_threshold: 5 },
        { id: 9, product_id: 3, size: 'L', colour: 'Dark Indigo', colour_hex: '#1E293B', sku_variant: 'VF-DN-201-L-IND', stock_quantity: 2, low_stock_threshold: 5 },
        { id: 10, product_id: 3, size: 'XL', colour: 'Charcoal Black', colour_hex: '#111827', sku_variant: 'VF-DN-201-XL-BLK', stock_quantity: 8, low_stock_threshold: 5 },
        { id: 11, product_id: 4, size: 'M', colour: 'Khaki', colour_hex: '#B49A78', sku_variant: 'VF-TR-202-M-KHK', stock_quantity: 15, low_stock_threshold: 5 },
        { id: 12, product_id: 4, size: 'L', colour: 'Slate Grey', colour_hex: '#475569', sku_variant: 'VF-TR-202-L-GRY', stock_quantity: 10, low_stock_threshold: 5 },
        { id: 13, product_id: 4, size: 'XXL', colour: 'Khaki', colour_hex: '#B49A78', sku_variant: 'VF-TR-202-XXL-KHK', stock_quantity: 4, low_stock_threshold: 5 },
        { id: 14, product_id: 5, size: 'M', colour: 'Indigo Print', colour_hex: '#1D4ED8', sku_variant: 'VF-KU-301-M-IND', stock_quantity: 16, low_stock_threshold: 5 },
        { id: 15, product_id: 5, size: 'L', colour: 'Indigo Print', colour_hex: '#1D4ED8', sku_variant: 'VF-KU-301-L-IND', stock_quantity: 12, low_stock_threshold: 5 },
        { id: 16, product_id: 5, size: 'XL', colour: 'Rust Terracotta', colour_hex: '#B45309', sku_variant: 'VF-KU-301-XL-RST', stock_quantity: 6, low_stock_threshold: 5 },
        { id: 17, product_id: 6, size: 'M', colour: 'Ivory Gold', colour_hex: '#FEF3C7', sku_variant: 'VF-KU-302-M-IVR', stock_quantity: 8, low_stock_threshold: 4 },
        { id: 18, product_id: 6, size: 'L', colour: 'Deep Teal', colour_hex: '#0F766E', sku_variant: 'VF-KU-302-L-TEL', stock_quantity: 3, low_stock_threshold: 4 },
        { id: 19, product_id: 6, size: 'XL', colour: 'Deep Teal', colour_hex: '#0F766E', sku_variant: 'VF-KU-302-XL-TEL', stock_quantity: 6, low_stock_threshold: 4 },
        { id: 20, product_id: 7, size: 'S', colour: 'Rose Mauve', colour_hex: '#BE185D', sku_variant: 'VF-WK-401-S-ROS', stock_quantity: 10, low_stock_threshold: 4 },
        { id: 21, product_id: 7, size: 'M', colour: 'Rose Mauve', colour_hex: '#BE185D', sku_variant: 'VF-WK-401-M-ROS', stock_quantity: 2, low_stock_threshold: 4 },
        { id: 22, product_id: 7, size: 'L', colour: 'Sage Green', colour_hex: '#15803D', sku_variant: 'VF-WK-401-L-SGE', stock_quantity: 9, low_stock_threshold: 4 },
        { id: 23, product_id: 8, size: 'S', colour: 'Powder Blue', colour_hex: '#7DD3FC', sku_variant: 'VF-WK-402-S-PBL', stock_quantity: 11, low_stock_threshold: 5 },
        { id: 24, product_id: 8, size: 'M', colour: 'Mint Teal', colour_hex: '#14B8A6', sku_variant: 'VF-WK-402-M-MNT', stock_quantity: 13, low_stock_threshold: 5 },
        { id: 25, product_id: 8, size: 'L', colour: 'Powder Blue', colour_hex: '#7DD3FC', sku_variant: 'VF-WK-402-L-PBL', stock_quantity: 7, low_stock_threshold: 5 },
        { id: 26, product_id: 9, size: 'M', colour: 'Midnight Navy', colour_hex: '#0F172A', sku_variant: 'VF-TS-501-M-NVY', stock_quantity: 22, low_stock_threshold: 6 },
        { id: 27, product_id: 9, size: 'L', colour: 'Forest Green', colour_hex: '#166534', sku_variant: 'VF-TS-501-L-GRN', stock_quantity: 19, low_stock_threshold: 6 },
        { id: 28, product_id: 9, size: 'XL', colour: 'Burgundy', colour_hex: '#881337', sku_variant: 'VF-TS-501-XL-BRG', stock_quantity: 5, low_stock_threshold: 6 },
        { id: 29, product_id: 10, size: 'M', colour: 'Warm Charcoal', colour_hex: '#334155', sku_variant: 'VF-JK-601-M-CHR', stock_quantity: 7, low_stock_threshold: 4 },
        { id: 30, product_id: 10, size: 'L', colour: 'Royal Navy', colour_hex: '#1E3A8A', sku_variant: 'VF-JK-601-L-NVY', stock_quantity: 3, low_stock_threshold: 4 },
      ],
      customers: [],
      suppliers: [
        { id: 1, company_name: 'Surat Textile Guild Pvt. Ltd.', contact_person: 'Mahesh Agarwal', phone: '+91 98250 61200', email: 'orders@surattextileguild.in', gstin: '24AAECS1192M1Z2', address: 'Plot 14, Ring Road Textile Market', city: 'Surat' },
        { id: 2, company_name: 'Jaipur Looms & Craft House', contact_person: 'Devendra Rathore', phone: '+91 94140 77315', email: 'wholesale@jaipurlooms.in', gstin: '08AABCJ8841D1Z8', address: 'Bapu Bazaar Heritage Complex, Block B', city: 'Jaipur' },
        { id: 3, company_name: 'Tiruppur Knitwear Exports', contact_person: 'Karthik Subramanian', phone: '+91 98422 50911', email: 'sales@tiruppurknits.in', gstin: '33AADCT3310P1Z1', address: 'Avinashi Road Apparel Park, Unit 9', city: 'Tiruppur' },
        { id: 4, company_name: 'Mumbai Denim & Twill Co.', contact_person: 'Farhan Merchant', phone: '+91 98204 88123', email: 'supply@mumbaidenim.in', gstin: '27AABCM6502R1Z4', address: 'Lower Parel Industrial Estate, Gala 22', city: 'Mumbai' },
      ],
      purchases: [
        { id: 1, purchase_no: 'PO-20261118-001', supplier_id: 1, supplier_invoice_no: 'STG-8841', purchase_date: daysAgoDate(18), subtotal: 29320.0, tax_amount: 3518.4, total_amount: 32838.4, payment_status: 'Paid' },
        { id: 2, purchase_no: 'PO-20261125-002', supplier_id: 2, supplier_invoice_no: 'JLC-4190', purchase_date: daysAgoDate(10), subtotal: 33960.0, tax_amount: 4075.2, total_amount: 38035.2, payment_status: 'Paid' },
        { id: 3, purchase_no: 'PO-20261202-003', supplier_id: 4, supplier_invoice_no: 'MDT-2055', purchase_date: daysAgoDate(3), subtotal: 29430.0, tax_amount: 3531.6, total_amount: 32961.6, payment_status: 'Partial' },
      ],
      purchase_items: [
        { id: 1, purchase_id: 1, variant_id: 1, quantity: 20, unit_cost: 680.0, line_total: 13600.0 },
        { id: 2, purchase_id: 1, variant_id: 2, quantity: 15, unit_cost: 680.0, line_total: 10200.0 },
        { id: 3, purchase_id: 1, variant_id: 5, quantity: 6, unit_cost: 920.0, line_total: 5520.0 },
        { id: 4, purchase_id: 2, variant_id: 14, quantity: 18, unit_cost: 620.0, line_total: 11160.0 },
        { id: 5, purchase_id: 2, variant_id: 17, quantity: 10, unit_cost: 1180.0, line_total: 11800.0 },
        { id: 6, purchase_id: 2, variant_id: 20, quantity: 10, unit_cost: 1100.0, line_total: 11000.0 },
        { id: 7, purchase_id: 3, variant_id: 8, quantity: 15, unit_cost: 1050.0, line_total: 15750.0 },
        { id: 8, purchase_id: 3, variant_id: 11, quantity: 18, unit_cost: 760.0, line_total: 13680.0 },
      ],
      sales: [
        { id: 1, invoice_no: 'ST-20261122-0001', customer_id: null, subtotal: 4597.0, discount_type: 'flat', discount_value: 200.0, discount_amount: 200.0, gst_rate: 12.0, gst_amount: 527.64, grand_total: 4924.64, payment_method: 'UPI', payment_status: 'Paid', sale_date: daysAgoISO(14) },
        { id: 2, invoice_no: 'ST-20261128-0002', customer_id: null, subtotal: 5397.0, discount_type: 'percent', discount_value: 5.0, discount_amount: 269.85, gst_rate: 12.0, gst_amount: 615.26, grand_total: 5742.41, payment_method: 'Card', payment_status: 'Paid', sale_date: daysAgoISO(8) },
        { id: 3, invoice_no: 'ST-20261202-0003', customer_id: null, subtotal: 4297.0, discount_type: 'flat', discount_value: 0.0, discount_amount: 0.0, gst_rate: 12.0, gst_amount: 515.64, grand_total: 4812.64, payment_method: 'Card', payment_status: 'Partially Refunded', sale_date: daysAgoISO(4) },
        { id: 4, invoice_no: 'ST-20261204-0004', customer_id: null, subtotal: 4798.0, discount_type: 'flat', discount_value: 250.0, discount_amount: 250.0, gst_rate: 12.0, gst_amount: 545.76, grand_total: 5093.76, payment_method: 'UPI', payment_status: 'Paid', sale_date: daysAgoISO(2) },
        { id: 5, invoice_no: 'ST-20261205-0005', customer_id: null, subtotal: 3697.0, discount_type: 'flat', discount_value: 100.0, discount_amount: 100.0, gst_rate: 12.0, gst_amount: 431.64, grand_total: 4028.64, payment_method: 'Cash', payment_status: 'Paid', sale_date: daysAgoISO(1) },
        { id: 6, invoice_no: 'ST-20261206-0006', customer_id: null, subtotal: 5197.0, discount_type: 'percent', discount_value: 5.0, discount_amount: 259.85, gst_rate: 12.0, gst_amount: 592.46, grand_total: 5529.61, payment_method: 'UPI', payment_status: 'Paid', sale_date: daysAgoISO(0) },
      ],
      sale_items: [
        { id: 1, sale_id: 1, variant_id: 2, quantity: 2, unit_price: 1299.0, cost_price_snapshot: 680.0, line_total: 2598.0 },
        { id: 2, sale_id: 1, variant_id: 8, quantity: 1, unit_price: 1999.0, cost_price_snapshot: 1050.0, line_total: 1999.0 },
        { id: 3, sale_id: 2, variant_id: 20, quantity: 1, unit_price: 2199.0, cost_price_snapshot: 1100.0, line_total: 2199.0 },
        { id: 4, sale_id: 2, variant_id: 24, quantity: 2, unit_price: 1599.0, cost_price_snapshot: 790.0, line_total: 3198.0 },
        { id: 5, sale_id: 3, variant_id: 1, quantity: 1, unit_price: 1299.0, cost_price_snapshot: 680.0, line_total: 1299.0 },
        { id: 6, sale_id: 3, variant_id: 11, quantity: 2, unit_price: 1499.0, cost_price_snapshot: 760.0, line_total: 2998.0 },
        { id: 7, sale_id: 4, variant_id: 18, quantity: 1, unit_price: 2299.0, cost_price_snapshot: 1180.0, line_total: 2299.0 },
        { id: 8, sale_id: 4, variant_id: 30, quantity: 1, unit_price: 2499.0, cost_price_snapshot: 1250.0, line_total: 2499.0 },
        { id: 9, sale_id: 5, variant_id: 26, quantity: 2, unit_price: 849.0, cost_price_snapshot: 410.0, line_total: 1698.0 },
        { id: 10, sale_id: 5, variant_id: 9, quantity: 1, unit_price: 1999.0, cost_price_snapshot: 1050.0, line_total: 1999.0 },
        { id: 11, sale_id: 6, variant_id: 21, quantity: 1, unit_price: 2199.0, cost_price_snapshot: 1100.0, line_total: 2199.0 },
        { id: 12, sale_id: 6, variant_id: 12, quantity: 2, unit_price: 1499.0, cost_price_snapshot: 760.0, line_total: 2998.0 },
      ],
      returns: [
        { id: 1, return_no: 'RET-20261203-001', sale_id: 3, return_type: 'Return', refund_amount: 1678.88, exchange_difference: 0.0, reason: 'Customer preferred darker trouser shade', return_date: daysAgoISO(3) },
        { id: 2, return_no: 'RET-20261205-002', sale_id: 4, return_type: 'Exchange', refund_amount: 0.0, exchange_difference: 0.0, reason: 'Size exchange from L to XL for better shoulder fit', return_date: daysAgoISO(1) },
      ],
      return_items: [
        { id: 1, return_id: 1, sale_item_id: 6, original_variant_id: 11, exchange_variant_id: null, quantity: 1, item_condition: 'Resalable', refund_line_amount: 1678.88 },
        { id: 2, return_id: 2, sale_item_id: 7, original_variant_id: 18, exchange_variant_id: 19, quantity: 1, item_condition: 'Resalable', refund_line_amount: 0.0 },
      ],
    };
  }

  const REQUIRED_TABLES = [
    'admins',
    'shop_settings',
    'categories',
    'products',
    'product_variants',
    'customers',
    'suppliers',
    'purchases',
    'purchase_items',
    'sales',
    'sale_items',
    'returns',
    'return_items',
  ];

  function load() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          parsed &&
          REQUIRED_TABLES.every((key) => Array.isArray(parsed[key])) &&
          parsed.admins.length > 0 &&
          parsed.shop_settings.length > 0
        ) {
          return parsed;
        }
      }
    } catch (_) {
      // Fallback cleanly to seed data
    }
    const seeded = buildSeedData();
    save(seeded);
    return seeded;
  }

  function save(db) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (_) {
      // Ignore quota errors in restricted sandboxes
    }
  }

  function reset() {
    const seeded = buildSeedData();
    save(seeded);
    return seeded;
  }

  window.VastraFlowDB = {
    load,
    save,
    reset,
    tableMeta: [
      { key: 'admins', label: 'admins', fk: 'Root auth table' },
      { key: 'shop_settings', label: 'shop_settings', fk: 'Singleton store config' },
      { key: 'categories', label: 'categories', fk: '1:N -> products' },
      { key: 'products', label: 'products', fk: 'FK category_id -> categories' },
      { key: 'product_variants', label: 'product_variants', fk: 'FK product_id -> products (CHECK >= 0)' },
      { key: 'customers', label: 'customers', fk: '1:N -> sales (UNIQUE mobile)' },
      { key: 'suppliers', label: 'suppliers', fk: '1:N -> purchases' },
      { key: 'purchases', label: 'purchases', fk: 'FK supplier_id, admin_id' },
      { key: 'purchase_items', label: 'purchase_items', fk: 'FK purchase_id, variant_id' },
      { key: 'sales', label: 'sales', fk: 'FK customer_id, admin_id' },
      { key: 'sale_items', label: 'sale_items', fk: 'FK sale_id, variant_id' },
      { key: 'returns', label: 'returns', fk: 'FK sale_id, admin_id' },
      { key: 'return_items', label: 'return_items', fk: 'FK return_id, sale_item_id, variants' },
    ],
  };
})(window);
