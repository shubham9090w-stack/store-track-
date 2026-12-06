# BCA Academic Project Report
# StoreTrack – Smart Clothing Shop Management System

---

## 1. Abstract
Small and medium-sized clothing shops frequently rely on paper bill books or generic spreadsheets that fail to track garment inventory at the **size (`S`, `M`, `L`, `XL`, `XXL`) and colour** level. This results in stock mismatches during peak seasons, slow GST billing, inaccurate gross profit estimates, and messy manual tracking of clothing size exchanges.

**StoreTrack – Smart Clothing Shop Management System** is a full-stack web application built with **HTML5, CSS3, Bootstrap 5, Vanilla JavaScript, Chart.js, Core PHP (PDO), and MySQL (`vastraflow_db`)**. It centralizes variant-level inventory management, counter Point-of-Sale (POS) GST billing, customer and supplier ledgers, supplier stock purchases, condition-aware returns and size exchanges, and financial profitability reports inside a responsive commercial SaaS dashboard.

---

## 2. Problem Statement
Conventional retail shop management suffers from five practical challenges:
1. **Variant Blindness**: Knowing that "12 Oxford Shirts" exist does not tell the cashier whether Size `M` in *Crisp White* is available.
2. **Inventory Drift**: Manual billing does not automatically deduct sold pieces, and inbound supplier deliveries or customer size exchanges often leave stock registers out of sync.
3. **Tax & Invoice Errors**: Hand-calculated discounts and GST percentages lead to billing mistakes and unprofessional receipts.
4. **Return Condition Confusion**: Restocking a damaged garment accidentally puts unsellable goods back into active inventory.
5. **Profitability Guesswork**: Without recording historical purchase costs at sale time, shop owners cannot determine real gross profit margins per garment.

---

## 3. Project Objectives
- Design a normalized **13-table MySQL relational database** (`vastraflow_db`) with strict primary keys, foreign keys, unique constraints, `DECIMAL(10,2)` currency precision, and `CHECK (stock_quantity >= 0)` rules.
- Implement secure **Core PHP** backend logic using PDO prepared statements, bcrypt password hashing, CSRF tokens, and ACID transactions.
- Build a clean, distraction-free commercial dashboard interface with dark navy navigation, crisp light-grey canvas, and subtle teal accents.
- Guarantee **automatic inventory synchronization** across POS sales (`-qty`), supplier purchases (`+qty`), resalable returns (`+qty`), damaged returns (`0`), and size exchanges (`+orig`, `-replacement`).
- Provide actionable **Daily, Weekly, Monthly, and Custom** business reports with Chart.js graphs and CSV export.

---

## 4. Existing System vs. Proposed System

| Aspect | Existing Manual / Basic System | Proposed System (StoreTrack) |
| :--- | :--- | :--- |
| **Inventory Tracking** | Product-level count on paper/Excel | Variant-level matrix (`Size S–XXL` × `Colour` × `SKU`) |
| **Counter Billing** | Manual calculator & handwritten bills | Instant POS cart with configurable GST & printable tax invoices |
| **Stock Accuracy** | Updated manually at day-end; frequent negative discrepancies | Real-time MySQL PDO transactions with `SELECT ... FOR UPDATE` locks |
| **Size Exchanges** | Informal note; wrong size remains in stock count | Structured swap updating both original and replacement variants atomically |
| **Gross Profit** | Rough end-of-month estimate | Exact COGS vs. Net Sales using `sale_items.cost_price_snapshot` |
| **Security** | Unprotected spreadsheets or shared files | Bcrypt auth, regenerated PHP sessions, CSRF protection, XSS escaping |

---

## 5. System Architecture (3-Tier Web Architecture)

1. **Presentation Tier (Frontend)**:
   - Semantic HTML5 pages styled with `assets/css/style.css` and Bootstrap 5.3 grid/components.
   - Modular Vanilla JavaScript controllers (`main.js`, `dashboard.js`, `inventory.js`, `pos.js`, `purchases.js`, `returns.js`, `reports.js`) for live math, dynamic form rows, fetch-based POS checkout, and Chart.js visualizations.
2. **Application Tier (Core PHP 8 Backend)**:
   - Centralized bootstrap (`config/app.php`) and PDO singleton (`config/database.php`).
   - Reusable layout partials (`includes/header.php`, `sidebar.php`, `topbar.php`, `footer.php`) and strict route middleware (`includes/auth_check.php`).
   - Separate, maintainable module folders under `/auth/` and `/modules/`.
3. **Data Tier (MySQL InnoDB — `vastraflow_db`)**:
   - 13 normalized tables enforcing referential integrity (`ON DELETE RESTRICT / CASCADE / SET NULL`), composite unique variant keys, and transactional durability.

---

## 6. Module Breakdown

1. **Module 1 — Admin Authentication (`auth/login.php`, `auth/logout.php`, `includes/auth_check.php`)**: Secure login with bcrypt verification, session fixation protection (`session_regenerate_id`), 5-attempt lockout, and CSRF-verified POST logout.
2. **Module 2 — Executive Dashboard (`modules/dashboard/index.php`)**: Live SQL KPIs (Today's Revenue, Monthly Revenue, Total Sales, Customers, Products, Total Units, Low-Stock Count, GST Rate), Best-Sellers, Low-Stock Alerts, Recent Invoices, and 7/14/30-day Chart.js sales trends.
3. **Module 3 — Inventory Management (`modules/inventory/*`)**: Garment CRUD, category manager, MIME-verified product image uploads, live profit margin preview, and transactional Size/Colour Variant Matrix.
4. **Module 4 — Billing & POS (`modules/pos/*`)**: Searchable garment catalog, variant buttons with live stock counts, cart quantity controls, flat ₹ / % discounts, configurable GST, atomic checkout API (`checkout.php`), and printable Tax Invoice (`invoice.php`).
5. **Module 5 — Customer Management (`modules/customers/*`)**: Customer directory with unique mobile validation, search, lifetime spending rollups, and detailed purchase history.
6. **Module 6 — Supplier Management (`modules/suppliers/*`)**: Wholesale supplier directory with GSTIN, address, procurement spend rollups, purchase history, and FK-safe deletion.
7. **Module 7 — Purchase Management (`modules/purchases/*`)**: Multi-row supplier purchase entry that atomically inserts `purchases`, `purchase_items`, and increments `product_variants.stock_quantity`, plus printable PO receipts.
8. **Module 8 — Returns & Exchanges (`modules/returns/*`)**: Invoice lookup with remaining returnable quantity enforcement, Resalable vs. Damaged inventory handling, atomic Size/Colour Exchanges, and automatic invoice status updates.
9. **Module 9 — Business Reports (`modules/reports/index.php`)**: Daily, Weekly, Monthly, All-Time, and Custom Date financial reports, COGS & Gross Profit charts, Product Performance table, Low-Stock Reorder Cost report, print layout, and safe CSV export.
10. **Module 10 — Settings (`modules/settings/index.php`)**: Shop profile, GSTIN, configurable default GST %, invoice prefix, receipt footer, admin profile management, and secure bcrypt password change.

---

## 7. Security & Data Integrity Controls
- **SQL Injection Prevention**: `PDO::ATTR_EMULATE_PREPARES => false` with bound prepared statements across every query.
- **Cross-Site Scripting (XSS) Prevention**: Strict HTML entity encoding via `e()` (`htmlspecialchars(..., ENT_QUOTES, 'UTF-8')`) in PHP and `VastraFlow.escapeHTML()` in JS.
- **Cross-Site Request Forgery (CSRF) Protection**: Cryptographically random session token verified via `hash_equals()` on every POST form and JSON API request (`X-CSRF-Token`).
- **Concurrency & Negative Stock Protection**: InnoDB row locking (`SELECT ... FOR UPDATE`) inside database transactions paired with unsigned integer columns and `CHECK (stock_quantity >= 0)`.
- **Safe File Uploads**: Product images verified server-side via `finfo_file()` MIME inspection, size limits (2 MB), and randomized filenames.

---

## 8. Future Enhancements
- Barcode / QR hang-tag printing and USB barcode scanner integration on the POS counter.
- Multi-branch stock transfer support for clothing chains with multiple retail outlets.
- Role-based access control separating Cashier permissions from Owner financial reports.
- Automated WhatsApp / Email digital invoice dispatch to customers.

---

## 9. Conclusion
**StoreTrack** successfully addresses the day-to-day operational needs of a modern clothing store using clean Core PHP, MySQL PDO, HTML5, CSS3, and Vanilla JavaScript. Its normalized variant schema, ACID-compliant inventory transactions, configurable GST billing, and live profitability analytics make it a reliable commercial-style solution and a thorough, well-documented BCA academic project.
