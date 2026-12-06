-- ============================================================================
-- VastraFlow – Smart Clothing Shop Management System
-- File: database/vastraflow_db.sql
-- Engine: MySQL 8.0+ / MariaDB 10.4+ (XAMPP Compatible, InnoDB, utf8mb4)
-- ============================================================================
--
-- RELATIONAL ARCHITECTURE OVERVIEW (13 Normalized Tables):
--   1.  admins            – Authenticated shop administrators (bcrypt hashed)
--   2.  shop_settings     – Persistent shop profile, GST % & invoice prefix
--   3.  categories        – Clothing taxonomy (Shirts, Kurtas, Denim, etc.)
--   4.  products          – Garment master catalog with unique product codes
--   5.  product_variants  – Size (S–XXL) x Colour stock rows (prevents < 0)
--   6.  customers         – Retail customer profiles with unique mobile numbers
--   7.  suppliers         – Wholesale garment vendors & manufacturers
--   8.  purchases         – Inbound stock purchase headers linked to suppliers
--   9.  purchase_items    – Variant-wise purchased quantities & unit costs
--   10. sales             – POS billing invoices with discount, GST & payment
--   11. sale_items        – Variant-wise sold lines + cost_price_snapshot
--   12. returns           – Return & size-exchange headers linked to sales
--   13. return_items      – Returned/exchanged variants with item condition
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `vastraflow_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `vastraflow_db`;

SET SQL_MODE = 'STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION';
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `return_items`;
DROP TABLE IF EXISTS `returns`;
DROP TABLE IF EXISTS `sale_items`;
DROP TABLE IF EXISTS `sales`;
DROP TABLE IF EXISTS `purchase_items`;
DROP TABLE IF EXISTS `purchases`;
DROP TABLE IF EXISTS `product_variants`;
DROP TABLE IF EXISTS `products`;
DROP TABLE IF EXISTS `categories`;
DROP TABLE IF EXISTS `customers`;
DROP TABLE IF EXISTS `suppliers`;
DROP TABLE IF EXISTS `shop_settings`;
DROP TABLE IF EXISTS `admins`;

SET FOREIGN_KEY_CHECKS = 1;

-- ----------------------------------------------------------------------------
-- Table 1: admins
-- Stores shop administrators with bcrypt-hashed passwords (password_hash).
-- ----------------------------------------------------------------------------
CREATE TABLE `admins` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `full_name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(150) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('Owner', 'Manager', 'Cashier') NOT NULL DEFAULT 'Owner',
  `phone` VARCHAR(20) DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `last_login_at` DATETIME DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_admins_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Table 2: shop_settings
-- Single-row persistent store profile & GST / Invoice configuration.
-- ----------------------------------------------------------------------------
CREATE TABLE `shop_settings` (
  `id` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `shop_name` VARCHAR(120) NOT NULL,
  `tagline` VARCHAR(160) DEFAULT NULL,
  `address` VARCHAR(255) NOT NULL,
  `city` VARCHAR(80) NOT NULL,
  `state` VARCHAR(80) NOT NULL,
  `pincode` VARCHAR(12) NOT NULL,
  `phone` VARCHAR(25) NOT NULL,
  `email` VARCHAR(150) NOT NULL,
  `gstin` VARCHAR(20) DEFAULT NULL,
  `default_gst_rate` DECIMAL(5,2) NOT NULL DEFAULT 12.00,
  `invoice_prefix` VARCHAR(12) NOT NULL DEFAULT 'ST',
  `currency_symbol` VARCHAR(6) NOT NULL DEFAULT '₹',
  `receipt_footer` VARCHAR(300) DEFAULT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `chk_shop_gst_range` CHECK (`default_gst_rate` >= 0.00 AND `default_gst_rate` <= 28.00)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Table 3: categories
-- Organizes garments by apparel type for filtering & category analytics.
-- ----------------------------------------------------------------------------
CREATE TABLE `categories` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(80) NOT NULL,
  `slug` VARCHAR(90) NOT NULL,
  `description` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_categories_name` (`name`),
  UNIQUE KEY `uq_categories_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Table 4: products
-- Master garment definitions with unique SKU code & purchase/selling prices.
-- ----------------------------------------------------------------------------
CREATE TABLE `products` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `category_id` INT UNSIGNED NOT NULL,
  `product_code` VARCHAR(30) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `brand` VARCHAR(80) DEFAULT NULL,
  `fabric` VARCHAR(80) DEFAULT NULL,
  `description` TEXT DEFAULT NULL,
  `purchase_price` DECIMAL(10,2) NOT NULL,
  `selling_price` DECIMAL(10,2) NOT NULL,
  `image_path` VARCHAR(255) DEFAULT NULL,
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_products_code` (`product_code`),
  KEY `idx_products_category` (`category_id`),
  KEY `idx_products_name` (`name`),
  CONSTRAINT `fk_products_category`
    FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `chk_products_prices` CHECK (`purchase_price` >= 0.00 AND `selling_price` >= 0.00)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Table 5: product_variants
-- Normalized size (S, M, L, XL, XXL) and colour inventory tracking.
-- Enforces non-negative stock_quantity at the database level.
-- ----------------------------------------------------------------------------
CREATE TABLE `product_variants` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `product_id` INT UNSIGNED NOT NULL,
  `size` ENUM('S', 'M', 'L', 'XL', 'XXL') NOT NULL,
  `colour` VARCHAR(50) NOT NULL,
  `colour_hex` VARCHAR(7) NOT NULL DEFAULT '#1E293B',
  `sku_variant` VARCHAR(50) NOT NULL,
  `stock_quantity` INT UNSIGNED NOT NULL DEFAULT 0,
  `low_stock_threshold` INT UNSIGNED NOT NULL DEFAULT 5,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_variant_sku` (`sku_variant`),
  UNIQUE KEY `uq_product_size_colour` (`product_id`, `size`, `colour`),
  KEY `idx_variants_stock` (`stock_quantity`),
  CONSTRAINT `fk_variants_product`
    FOREIGN KEY (`product_id`) REFERENCES `products` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `chk_variant_stock_non_negative` CHECK (`stock_quantity` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Table 6: customers
-- Stores retail customers for repeat billing & lifetime spend analytics.
-- ----------------------------------------------------------------------------
CREATE TABLE `customers` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `full_name` VARCHAR(120) NOT NULL,
  `mobile` VARCHAR(15) NOT NULL,
  `email` VARCHAR(150) DEFAULT NULL,
  `address` VARCHAR(255) DEFAULT NULL,
  `city` VARCHAR(80) DEFAULT NULL,
  `notes` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_customers_mobile` (`mobile`),
  KEY `idx_customers_name` (`full_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Table 7: suppliers
-- Stores wholesale textile & apparel suppliers for purchase management.
-- ----------------------------------------------------------------------------
CREATE TABLE `suppliers` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `company_name` VARCHAR(140) NOT NULL,
  `contact_person` VARCHAR(100) NOT NULL,
  `phone` VARCHAR(20) NOT NULL,
  `email` VARCHAR(150) DEFAULT NULL,
  `gstin` VARCHAR(20) DEFAULT NULL,
  `address` VARCHAR(255) NOT NULL,
  `city` VARCHAR(80) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_suppliers_company` (`company_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Table 8: purchases
-- Inbound inventory replenishment headers from suppliers.
-- ----------------------------------------------------------------------------
CREATE TABLE `purchases` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `purchase_no` VARCHAR(32) NOT NULL,
  `supplier_id` INT UNSIGNED NOT NULL,
  `admin_id` INT UNSIGNED NOT NULL,
  `supplier_invoice_no` VARCHAR(60) DEFAULT NULL,
  `purchase_date` DATE NOT NULL,
  `subtotal` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `tax_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `total_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `payment_status` ENUM('Paid', 'Partial', 'Pending') NOT NULL DEFAULT 'Paid',
  `notes` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_purchases_no` (`purchase_no`),
  KEY `idx_purchases_supplier` (`supplier_id`),
  KEY `idx_purchases_date` (`purchase_date`),
  CONSTRAINT `fk_purchases_supplier`
    FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_purchases_admin`
    FOREIGN KEY (`admin_id`) REFERENCES `admins` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Table 9: purchase_items
-- Individual variant quantities purchased; increases product_variants.stock_quantity.
-- ----------------------------------------------------------------------------
CREATE TABLE `purchase_items` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `purchase_id` INT UNSIGNED NOT NULL,
  `variant_id` INT UNSIGNED NOT NULL,
  `quantity` INT UNSIGNED NOT NULL,
  `unit_cost` DECIMAL(10,2) NOT NULL,
  `line_total` DECIMAL(10,2) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_purchase_items_purchase` (`purchase_id`),
  KEY `idx_purchase_items_variant` (`variant_id`),
  CONSTRAINT `fk_purchase_items_purchase`
    FOREIGN KEY (`purchase_id`) REFERENCES `purchases` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_purchase_items_variant`
    FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `chk_purchase_item_qty` CHECK (`quantity` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Table 10: sales
-- POS invoices storing subtotal, discount, configurable GST, and payment mode.
-- ----------------------------------------------------------------------------
CREATE TABLE `sales` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `invoice_no` VARCHAR(36) NOT NULL,
  `customer_id` INT UNSIGNED DEFAULT NULL,
  `admin_id` INT UNSIGNED NOT NULL,
  `subtotal` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `discount_type` ENUM('flat', 'percent') NOT NULL DEFAULT 'flat',
  `discount_value` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `discount_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `gst_rate` DECIMAL(5,2) NOT NULL DEFAULT 12.00,
  `gst_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `grand_total` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `payment_method` ENUM('Cash', 'UPI', 'Card', 'Split') NOT NULL DEFAULT 'UPI',
  `payment_status` ENUM('Paid', 'Partially Refunded', 'Refunded') NOT NULL DEFAULT 'Paid',
  `sale_date` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `notes` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sales_invoice_no` (`invoice_no`),
  KEY `idx_sales_customer` (`customer_id`),
  KEY `idx_sales_date` (`sale_date`),
  CONSTRAINT `fk_sales_customer`
    FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT `fk_sales_admin`
    FOREIGN KEY (`admin_id`) REFERENCES `admins` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Table 11: sale_items
-- Line items per POS invoice. Captures cost_price_snapshot for accurate
-- historical gross profit reporting even if purchase prices change later.
-- ----------------------------------------------------------------------------
CREATE TABLE `sale_items` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `sale_id` INT UNSIGNED NOT NULL,
  `variant_id` INT UNSIGNED NOT NULL,
  `quantity` INT UNSIGNED NOT NULL,
  `unit_price` DECIMAL(10,2) NOT NULL,
  `cost_price_snapshot` DECIMAL(10,2) NOT NULL,
  `line_total` DECIMAL(10,2) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_sale_items_sale` (`sale_id`),
  KEY `idx_sale_items_variant` (`variant_id`),
  CONSTRAINT `fk_sale_items_sale`
    FOREIGN KEY (`sale_id`) REFERENCES `sales` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_sale_items_variant`
    FOREIGN KEY (`variant_id`) REFERENCES `product_variants` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `chk_sale_item_qty` CHECK (`quantity` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Table 12: returns
-- Tracks customer returns and clothing size exchanges against original invoices.
-- ----------------------------------------------------------------------------
CREATE TABLE `returns` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `return_no` VARCHAR(36) NOT NULL,
  `sale_id` INT UNSIGNED NOT NULL,
  `admin_id` INT UNSIGNED NOT NULL,
  `return_type` ENUM('Return', 'Exchange') NOT NULL DEFAULT 'Return',
  `refund_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `exchange_difference` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `reason` VARCHAR(255) NOT NULL,
  `return_date` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_returns_no` (`return_no`),
  KEY `idx_returns_sale` (`sale_id`),
  KEY `idx_returns_date` (`return_date`),
  CONSTRAINT `fk_returns_sale`
    FOREIGN KEY (`sale_id`) REFERENCES `sales` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_returns_admin`
    FOREIGN KEY (`admin_id`) REFERENCES `admins` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Table 13: return_items
-- Detailed returned variant + optional replacement variant for size exchanges.
-- Inventory is restocked ONLY when item_condition = 'Resalable'.
-- ----------------------------------------------------------------------------
CREATE TABLE `return_items` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `return_id` INT UNSIGNED NOT NULL,
  `sale_item_id` INT UNSIGNED NOT NULL,
  `original_variant_id` INT UNSIGNED NOT NULL,
  `exchange_variant_id` INT UNSIGNED DEFAULT NULL,
  `quantity` INT UNSIGNED NOT NULL,
  `item_condition` ENUM('Resalable', 'Damaged') NOT NULL DEFAULT 'Resalable',
  `refund_line_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_return_items_return` (`return_id`),
  KEY `idx_return_items_orig_variant` (`original_variant_id`),
  KEY `idx_return_items_exch_variant` (`exchange_variant_id`),
  CONSTRAINT `fk_return_items_return`
    FOREIGN KEY (`return_id`) REFERENCES `returns` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_return_items_sale_item`
    FOREIGN KEY (`sale_item_id`) REFERENCES `sale_items` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_return_items_orig_variant`
    FOREIGN KEY (`original_variant_id`) REFERENCES `product_variants` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_return_items_exch_variant`
    FOREIGN KEY (`exchange_variant_id`) REFERENCES `product_variants` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `chk_return_item_qty` CHECK (`quantity` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ============================================================================
-- INITIAL DEMONSTRATION SEED DATA (For BCA Project Evaluation in XAMPP)
-- Default Demo Admin Login:
--   Email:    admin@storetrack.in
--   Password: password   (bcrypt hash via PHP password_hash; change in Settings)
-- ============================================================================

INSERT INTO `admins` (`id`, `full_name`, `email`, `password_hash`, `role`, `phone`, `is_active`) VALUES
(1, 'Aarav Kulkarni', 'admin@storetrack.in', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Owner', '+91 98201 44510', 1);

INSERT INTO `shop_settings`
(`id`, `shop_name`, `tagline`, `address`, `city`, `state`, `pincode`, `phone`, `email`, `gstin`, `default_gst_rate`, `invoice_prefix`, `currency_symbol`, `receipt_footer`)
VALUES
(1, 'StoreTrack Apparel', 'Contemporary Clothing & Ethnic Wear', '42 MG Road, Heritage Plaza, Ground Floor', 'Pune', 'Maharashtra', '411001', '+91 98201 44510', 'billing@storetrack.in', '27AABCV4829K1Z5', 12.00, 'ST', '₹', 'Thank you for shopping with StoreTrack. Size exchanges accepted within 7 days with original price tag and invoice.');

INSERT INTO `categories` (`id`, `name`, `slug`, `description`) VALUES
(1, 'Men\'s Shirts', 'mens-shirts', 'Formal, linen, and casual tailored cotton shirts'),
(2, 'Denim & Trousers', 'denim-trousers', 'Slim-fit jeans, stretch chinos, and formal trousers'),
(3, 'Ethnic Kurtas', 'ethnic-kurtas', 'Festive cotton, silk-blend, and chikankari kurtas'),
(4, 'Women\'s Kurtis & Sets', 'womens-kurtis-sets', 'Block-print cotton kurtis and festive co-ord sets'),
(5, 'T-Shirts & Polos', 'tshirts-polos', 'Combed cotton crew necks and knitted pique polos'),
(6, 'Outerwear & Jackets', 'outerwear-jackets', 'Denim overshirts, Nehru jackets, and light layers');

INSERT INTO `products`
(`id`, `category_id`, `product_code`, `name`, `brand`, `fabric`, `description`, `purchase_price`, `selling_price`, `image_path`, `status`)
VALUES
(1, 1, 'VF-SH-101', 'Oxford Button-Down Shirt', 'Vastra Studio', '100% Combed Cotton', 'Tailored regular-fit Oxford weave shirt suitable for workwear and smart casual outings.', 680.00, 1299.00, NULL, 'active'),
(2, 1, 'VF-SH-102', 'Pure Linen Mandarin Shirt', 'Kora Looms', 'European Flax Linen', 'Breathable summer mandarin-collar shirt with mother-of-pearl buttons.', 920.00, 1799.00, NULL, 'active'),
(3, 2, 'VF-DN-201', 'Selvedge Tapered Denim Jeans', 'Indigo Craft', '12oz Stretch Denim', 'Mid-rise tapered denim with 2% elastane comfort stretch and reinforced bar-tacks.', 1050.00, 1999.00, NULL, 'active'),
(4, 2, 'VF-TR-202', 'Stretch Cotton Twill Chinos', 'Vastra Studio', 'Cotton Elastane Twill', 'Clean flat-front chinos with crisp crease retention and side pockets.', 760.00, 1499.00, NULL, 'active'),
(5, 3, 'VF-KU-301', 'Jaipur Handblock Cotton Kurta', 'Aangan Ethnic', 'Mulmul Cotton', 'Straight-cut festive kurta featuring traditional artisanal handblock motifs.', 620.00, 1249.00, NULL, 'active'),
(6, 3, 'VF-KU-302', 'Silk-Blend Festive Kurta', 'Aangan Ethnic', 'Art Silk Cotton Blend', 'Subtle sheen festive kurta with concealed placket and mandarin collar.', 1180.00, 2299.00, NULL, 'active'),
(7, 4, 'VF-WK-401', 'Anarkali Printed Kurti Set', 'Meera Weaves', 'Cambric Cotton', 'Three-piece printed kurti set with coordinated cotton dupatta and straight pants.', 1100.00, 2199.00, NULL, 'active'),
(8, 4, 'VF-WK-402', 'A-Line Pastel Chikankari Kurti', 'Meera Weaves', 'Modal Viscose', 'Lightweight everyday chikankari embroidered kurti with three-quarter sleeves.', 790.00, 1599.00, NULL, 'active'),
(9, 5, 'VF-TS-501', 'Pique Knit Collar Polo', 'Vastra Basics', '220 GSM Cotton Pique', 'Structured collar pique polo with ribbed cuffs and breathable weave.', 410.00, 849.00, NULL, 'active'),
(10, 6, 'VF-JK-601', 'Textured Linen Nehru Jacket', 'Aangan Ethnic', 'Linen Cotton Blend', 'Sleeveless tailored bandhgala Nehru jacket with welt chest pocket.', 1250.00, 2499.00, NULL, 'active');

INSERT INTO `product_variants`
(`id`, `product_id`, `size`, `colour`, `colour_hex`, `sku_variant`, `stock_quantity`, `low_stock_threshold`)
VALUES
-- Product 1: Oxford Button-Down Shirt
(1,  1, 'M',   'Crisp White',  '#F8FAFC', 'VF-SH-101-M-WHT',  18, 5),
(2,  1, 'L',   'Crisp White',  '#F8FAFC', 'VF-SH-101-L-WHT',  14, 5),
(3,  1, 'XL',  'Sky Blue',     '#38BDF8', 'VF-SH-101-XL-SKY',  3, 5),
(4,  1, 'L',   'Navy Blue',    '#1E3A8A', 'VF-SH-101-L-NVY',  11, 5),
-- Product 2: Pure Linen Mandarin Shirt
(5,  2, 'M',   'Sand Beige',   '#D6C6B2', 'VF-SH-102-M-BGE',   9, 5),
(6,  2, 'L',   'Olive Green',  '#4D7C0F', 'VF-SH-102-L-OLV',   4, 5),
(7,  2, 'XL',  'Sand Beige',   '#D6C6B2', 'VF-SH-102-XL-BGE',  7, 5),
-- Product 3: Selvedge Tapered Denim Jeans
(8,  3, 'M',   'Dark Indigo',  '#1E293B', 'VF-DN-201-M-IND',  12, 5),
(9,  3, 'L',   'Dark Indigo',  '#1E293B', 'VF-DN-201-L-IND',   2, 5),
(10, 3, 'XL',  'Charcoal Black','#111827','VF-DN-201-XL-BLK',  8, 5),
-- Product 4: Stretch Cotton Twill Chinos
(11, 4, 'M',   'Khaki',        '#B49A78', 'VF-TR-202-M-KHK',  15, 5),
(12, 4, 'L',   'Slate Grey',   '#475569', 'VF-TR-202-L-GRY',  10, 5),
(13, 4, 'XXL', 'Khaki',        '#B49A78', 'VF-TR-202-XXL-KHK', 4, 5),
-- Product 5: Jaipur Handblock Cotton Kurta
(14, 5, 'M',   'Indigo Print', '#1D4ED8', 'VF-KU-301-M-IND',  16, 5),
(15, 5, 'L',   'Indigo Print', '#1D4ED8', 'VF-KU-301-L-IND',  12, 5),
(16, 5, 'XL',  'Rust Terracotta','#B45309','VF-KU-301-XL-RST', 6, 5),
-- Product 6: Silk-Blend Festive Kurta
(17, 6, 'M',   'Ivory Gold',   '#FEF3C7', 'VF-KU-302-M-IVR',   8, 4),
(18, 6, 'L',   'Deep Teal',    '#0F766E', 'VF-KU-302-L-TEL',   3, 4),
(19, 6, 'XL',  'Deep Teal',    '#0F766E', 'VF-KU-302-XL-TEL',  6, 4),
-- Product 7: Anarkali Printed Kurti Set
(20, 7, 'S',   'Rose Mauve',   '#BE185D', 'VF-WK-401-S-ROS',  10, 4),
(21, 7, 'M',   'Rose Mauve',   '#BE185D', 'VF-WK-401-M-ROS',   2, 4),
(22, 7, 'L',   'Sage Green',   '#15803D', 'VF-WK-401-L-SGE',   9, 4),
-- Product 8: A-Line Pastel Chikankari Kurti
(23, 8, 'S',   'Powder Blue',  '#7DD3FC', 'VF-WK-402-S-PBL',  11, 5),
(24, 8, 'M',   'Mint Teal',    '#14B8A6', 'VF-WK-402-M-MNT',  13, 5),
(25, 8, 'L',   'Powder Blue',  '#7DD3FC', 'VF-WK-402-L-PBL',   7, 5),
-- Product 9: Pique Knit Collar Polo
(26, 9, 'M',   'Midnight Navy','#0F172A', 'VF-TS-501-M-NVY',  22, 6),
(27, 9, 'L',   'Forest Green', '#166534', 'VF-TS-501-L-GRN',  19, 6),
(28, 9, 'XL',  'Burgundy',     '#881337', 'VF-TS-501-XL-BRG',  5, 6),
-- Product 10: Textured Linen Nehru Jacket
(29, 10, 'M',  'Warm Charcoal','#334155', 'VF-JK-601-M-CHR',   7, 4),
(30, 10, 'L',  'Royal Navy',   '#1E3A8A', 'VF-JK-601-L-NVY',   3, 4);

-- Customers table starts empty; real customer records are added via Customer Management.

INSERT INTO `suppliers` (`id`, `company_name`, `contact_person`, `phone`, `email`, `gstin`, `address`, `city`) VALUES
(1, 'Surat Textile Guild Pvt. Ltd.', 'Mahesh Agarwal',  '+91 98250 61200', 'orders@surattextileguild.in', '24AAECS1192M1Z2', 'Plot 18, Ring Road Textile Market', 'Surat'),
(2, 'Jaipur Looms & Craft House',    'Devendra Rathore','+91 94140 77315', 'wholesale@jaipurlooms.in',    '08AABCJ8841D1Z8', '45 Johari Bazar Industrial Area',   'Jaipur'),
(3, 'Tiruppur Knitwear Exports',     'Karthik Subramanian','+91 98422 50911','sales@tiruppurknits.in',     '33AADCT3310P1Z1', '12 Avinashi Road Apparel Park',     'Tiruppur'),
(4, 'Mumbai Denim & Twill Co.',      'Farhan Merchant', '+91 98204 88123', 'supply@mumbaidenim.in',       '27AABCM6502R1Z4', 'Unit 9, Lower Parel Mill Compound', 'Mumbai');

INSERT INTO `purchases`
(`id`, `purchase_no`, `supplier_id`, `admin_id`, `supplier_invoice_no`, `purchase_date`, `subtotal`, `tax_amount`, `total_amount`, `payment_status`, `notes`)
VALUES
(1, 'PO-20261118-001', 1, 1, 'STG-8841', DATE_SUB(CURDATE(), INTERVAL 18 DAY), 29320.00, 3518.40, 32838.40, 'Paid', 'Monthly formal & linen shirt restock'),
(2, 'PO-20261125-002', 2, 1, 'JLC-4190', DATE_SUB(CURDATE(), INTERVAL 10 DAY), 33960.00, 4075.20, 38035.20, 'Paid', 'Festive ethnic kurta & kurti arrival'),
(3, 'PO-20261202-003', 4, 1, 'MDT-2055', DATE_SUB(CURDATE(), INTERVAL 3 DAY),  29430.00, 3531.60, 32961.60, 'Partial', 'Winter denim and twill chinos replenishment');

INSERT INTO `purchase_items` (`purchase_id`, `variant_id`, `quantity`, `unit_cost`, `line_total`) VALUES
(1, 1,  20, 680.00,  13600.00),
(1, 2,  15, 680.00,  10200.00),
(1, 5,   6, 920.00,   5520.00),
(2, 14, 18, 620.00,  11160.00),
(2, 17, 10, 1180.00, 11800.00),
(2, 20, 10, 1100.00, 11000.00),
(3, 8,  15, 1050.00, 15750.00),
(3, 11, 18, 760.00,  13680.00);

-- Sample realistic sales distributed across today, this week, and this month
INSERT INTO `sales`
(`id`, `invoice_no`, `customer_id`, `admin_id`, `subtotal`, `discount_type`, `discount_value`, `discount_amount`, `gst_rate`, `gst_amount`, `grand_total`, `payment_method`, `payment_status`, `sale_date`, `notes`)
VALUES
(1, 'ST-20261122-0001', NULL, 1, 4597.00, 'flat',    200.00, 200.00, 12.00, 527.64,  4924.64, 'UPI',  'Paid',               DATE_SUB(NOW(), INTERVAL 14 DAY), 'Weekend wardrobe refresh'),
(2, 'ST-20261128-0002', NULL, 1, 5397.00, 'percent', 5.00,   269.85, 12.00, 615.26,  5742.41, 'Card', 'Paid',               DATE_SUB(NOW(), INTERVAL 8 DAY),  'Festive shopping'),
(3, 'ST-20261202-0003', NULL, 1, 4297.00, 'flat',    0.00,   0.00,   12.00, 515.64,  4812.64, 'Card', 'Partially Refunded', DATE_SUB(NOW(), INTERVAL 4 DAY),  'Office shirts & chinos'),
(4, 'ST-20261204-0004', NULL, 1, 4798.00, 'flat',    250.00, 250.00, 12.00, 545.76,  5093.76, 'UPI',  'Paid',               DATE_SUB(NOW(), INTERVAL 2 DAY),  'Wedding guest attire'),
(5, 'ST-20261205-0005', NULL, 1, 3697.00, 'flat',    100.00, 100.00, 12.00, 431.64,  4028.64, 'Cash', 'Paid',               DATE_SUB(NOW(), INTERVAL 1 DAY),  'Casual weekend wear'),
(6, 'ST-20261206-0006', NULL, 1, 5197.00, 'percent', 5.00,   259.85, 12.00, 592.46,  5529.61, 'UPI',  'Paid',               NOW(),                            'Today morning counter sale');

INSERT INTO `sale_items` (`id`, `sale_id`, `variant_id`, `quantity`, `unit_price`, `cost_price_snapshot`, `line_total`) VALUES
(1,  1, 2,  2, 1299.00, 680.00,  2598.00),
(2,  1, 8,  1, 1999.00, 1050.00, 1999.00),
(3,  2, 20, 1, 2199.00, 1100.00, 2199.00),
(4,  2, 24, 2, 1599.00, 790.00,  3198.00),
(5,  3, 1,  1, 1299.00, 680.00,  1299.00),
(6,  3, 11, 2, 1499.00, 760.00,  2998.00),
(7,  4, 18, 1, 2299.00, 1180.00, 2299.00),
(8,  4, 30, 1, 2499.00, 1250.00, 2499.00),
(9,  5, 26, 2, 849.00,  410.00,  1698.00),
(10, 5, 9,  1, 1999.00, 1050.00, 1999.00),
(11, 6, 21, 1, 2199.00, 1100.00, 2199.00),
(12, 6, 12, 2, 1499.00, 760.00,  2998.00);

INSERT INTO `returns`
(`id`, `return_no`, `sale_id`, `admin_id`, `return_type`, `refund_amount`, `exchange_difference`, `reason`, `return_date`)
VALUES
(1, 'RET-20261203-001', 3, 1, 'Return',   1678.88, 0.00, 'Customer preferred darker trouser shade', DATE_SUB(NOW(), INTERVAL 3 DAY)),
(2, 'RET-20261205-002', 4, 1, 'Exchange', 0.00,    0.00, 'Size exchange from L to XL for better shoulder fit', DATE_SUB(NOW(), INTERVAL 1 DAY));

INSERT INTO `return_items`
(`return_id`, `sale_item_id`, `original_variant_id`, `exchange_variant_id`, `quantity`, `item_condition`, `refund_line_amount`)
VALUES
(1, 6, 11, NULL, 1, 'Resalable', 1678.88),
(2, 7, 18, 19,   1, 'Resalable', 0.00);
