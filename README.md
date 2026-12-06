# StoreTrack – Smart Clothing Shop Management System

**StoreTrack** is a commercial-grade web application designed for small and medium-sized Indian clothing shops and retail boutiques. Developed as a **BCA Academic Project**, it solves real-world apparel retail operations including size-and-colour variant inventory (`S`, `M`, `L`, `XL`, `XXL`), GST counter billing and POS, customer and supplier ledgers, wholesale stock purchases, condition-aware returns/size exchanges, and profitability reporting.

---

## 1. Core Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Structure** | HTML5 | Semantic multi-page dashboard & printable invoice layouts |
| **Styling** | CSS3 + Bootstrap 5.3 | Responsive SaaS layout, dark navy sidebar, teal accents, print stylesheets |
| **Client Logic** | Vanilla JavaScript (ES6+) + Chart.js 4 | Dynamic POS cart, variant matrices, purchase calculators, interactive analytics |
| **Backend** | Core PHP 8.x (Strict Types) | Session auth, CSRF guards, server-side validation, business transactions |
| **Database** | MySQL 8.x / MariaDB (InnoDB) via PHP PDO | 13 normalized relational tables (`vastraflow_db`), foreign keys, `CHECK` constraints |

---

## 2. Project Folder Structure

```text
storetrack/
├── index.php                       # PHP root redirect (checks session -> Dashboard or Login)
├── index.html                      # Interactive HTML5/JS browser preview (mirrors all 10 modules)
├── README.md                       # Setup, XAMPP installation, and project overview
├── config/
│   ├── database.php                # Secure PDO singleton connection (ATTR_EMULATE_PREPARES = false)
│   └── app.php                     # Sessions, CSRF helpers, format_inr(), flash messages, shop settings
├── includes/
│   ├── auth_check.php              # Protected-route middleware (no-store headers + active DB check)
│   ├── header.php                  # Shared HTML head, Bootstrap 5, sidebar + topbar shell
│   ├── sidebar.php                 # Dark navy navigation & CSRF-protected Sign Out form
│   ├── topbar.php                  # Store breadcrumb, Quick POS CTA, signed-in admin metadata
│   └── footer.php                  # Shared Bootstrap/Chart.js script loader
├── auth/
│   ├── login.php                   # Bcrypt verification, session_regenerate_id(), 5-attempt lockout
│   └── logout.php                  # CSRF-verified POST logout, cookie expiration & session_destroy()
├── modules/
│   ├── dashboard/index.php         # Module 2: Live MySQL KPIs, Best-Sellers, Low-Stock & Charts
│   ├── inventory/
│   │   ├── index.php               # Module 3: Search/category/stock-health inventory table
│   │   ├── form.php                # Transactional Add/Edit Garment + S-XXL/Colour Variant Matrix
│   │   └── categories.php          # Category manager endpoint
│   ├── pos/
│   │   ├── index.php               # Module 4: Searchable counter POS with variant stock picker
│   │   ├── checkout.php            # JSON POST API with FOR UPDATE lock & atomic stock deduction
│   │   └── invoice.php             # Printable INR GST Tax Invoice
│   ├── customers/
│   │   ├── index.php               # Module 5: Customer directory with lifetime spend rollups
│   │   ├── form.php                # Add/Edit customer (unique mobile validation)
│   │   └── view.php                # Customer profile & itemized purchase history
│   ├── suppliers/
│   │   ├── index.php               # Module 6: Supplier directory with procurement totals
│   │   ├── form.php                # Add/Edit supplier with GSTIN & address
│   │   └── view.php                # Supplier profile & purchase order history
│   ├── purchases/
│   │   ├── index.php               # Module 7: Stock purchase history & supplier/status filters
│   │   ├── create.php              # Transactional multi-row PO + automatic stock increment
│   │   └── view.php                # Printable Purchase Order receipt
│   ├── returns/
│   │   ├── index.php               # Module 8: Return & size exchange ledger with condition audit
│   │   └── create.php              # Transactional return/size-exchange + Resalable/Damaged stock logic
│   ├── reports/index.php           # Module 9: Daily/Weekly/Monthly/Custom reports, COGS Profit, CSV
│   └── settings/index.php          # Module 10: Shop details, GST %, invoice prefix, profile & password
├── assets/
│   ├── css/style.css               # Complete VastraFlow SaaS design system & @media print rules
│   ├── js/                         # main.js, dashboard.js, inventory.js, pos.js, purchases.js, returns.js, reports.js
│   └── images/                     # Uploaded garment product images (MIME-validated)
├── database/
│   └── vastraflow_db.sql           # Complete 13-table MySQL schema + Indian apparel demo seed data
└── documentation/
    ├── ER_DIAGRAM.md               # Entity-Relationship diagram & relational cardinality guide
    ├── DFD.md                      # Level 0 & Level 1 Data Flow Diagrams + request/response flows
    ├── TESTING_CHECKLIST.md        # Complete 24-case functional & security testing report
    └── PROJECT_REPORT.md           # Full BCA Academic Project Report
```

---

## 3. Local Installation Guide (XAMPP — Windows / macOS / Linux)

### Step 1: Install & Start XAMPP
1. Download and install **XAMPP** (PHP 8.1+ and MariaDB/MySQL) from [apachefriends.org](https://www.apachefriends.org/).
2. Open the **XAMPP Control Panel** and click **Start** on both **Apache** and **MySQL**.

### Step 2: Copy Project Files
1. Copy the entire `storetrack` project folder into your XAMPP web root:
   - **Windows**: `C:\xampp\htdocs\storetrack`
   - **macOS**: `/Applications/XAMPP/htdocs/storetrack`
   - **Linux**: `/opt/lampp/htdocs/storetrack`

### Step 3: Import the MySQL Database (`vastraflow_db.sql`)
1. Open your browser and go to **`http://localhost/phpmyadmin`**.
2. Click **Import** in the top navigation bar (no need to manually create the database—the SQL file creates `vastraflow_db` automatically).
3. Click **Choose File** and select `storetrack/database/vastraflow_db.sql`.
4. Scroll down and click **Import** (or **Go**).
5. Verify that `vastraflow_db` appears in the left sidebar with **13 InnoDB tables** populated with sample Indian clothing retail data.

### Step 4: Verify Database Credentials
Open `config/database.php` and confirm the XAMPP defaults match your local MySQL server:
```php
'host'     => '127.0.0.1',
'port'     => '3306',
'database' => 'vastraflow_db',
'username' => 'root',
'password' => '',
```
*(Database credentials stay strictly on the PHP server and are never exposed in frontend JavaScript.)*

### Step 5: Launch StoreTrack
1. Open your browser and navigate to **`http://localhost/storetrack/`**.
2. Sign in with the seeded administrator account:
   - **Email**: `admin@storetrack.in`
   - **Password**: `password`
3. After signing in, open **Settings** to customize your shop name, GSTIN, default GST percentage, and change the administrator password.

---

## 4. Key Functional Modules

1. **Admin Authentication**: Bcrypt password hashing (`password_verify`), regenerated PHP sessions, CSRF protection on login/logout, 5-attempt brute-force lockout, and `no-store` cache headers.
2. **Executive Dashboard**: Live SQL aggregations for Today's Revenue, Monthly Revenue, Total Sales, Customers, Products, Inventory Units, Low-Stock Alerts, Best-Selling Products, and Chart.js visualizations.
3. **Inventory & Variant Management**: Full CRUD for garments with unique product codes, purchase/selling margin preview, MIME-verified image uploads, categories, and a size (`S`–`XXL`) & colour stock matrix.
4. **Billing & POS**: Fast garment/variant search, interactive cart, flat ₹ or % discounts, configurable GST, multiple payment modes (`Cash`, `UPI`, `Card`, `Split`), `SELECT ... FOR UPDATE` negative-stock protection, and printable GST Tax Invoices.
5. **Customer Management**: Customer directory with unique mobile checks, lifetime spending rollups, and itemized invoice history.
6. **Supplier Management**: Wholesale vendor directory with GSTIN, contact info, procurement totals, and FK-safe deletion.
7. **Purchase Management**: Multi-row supplier purchase orders inside PDO transactions that automatically increment `product_variants.stock_quantity`, plus printable PO receipts.
8. **Returns & Exchanges**: Condition-aware customer returns (`Resalable` restocks inventory; `Damaged` logs write-off without restocking) and clothing size exchanges that lock and deduct replacement variant stock atomically.
9. **Business Reports**: Daily, Weekly, Monthly, All-Time, and Custom Date reports with historical COGS & Estimated Gross Profit (using `sale_items.cost_price_snapshot`), Product Performance, Low-Stock Reorder Cost estimates, and formula-safe CSV export.
10. **Settings**: Manage shop address, contact info, GSTIN, configurable GST %, invoice prefix, receipt footer, admin profile, and bcrypt password rotation.

---

## 5. Academic Documentation Included

- [Entity-Relationship (ER) Diagram & Schema Guide](documentation/ER_DIAGRAM.md)
- [Level 0 & Level 1 Data Flow Diagrams (DFD)](documentation/DFD.md)
- [Project Testing Checklist & Verification Report](documentation/TESTING_CHECKLIST.md)
- [BCA Project Report Documentation](documentation/PROJECT_REPORT.md)
