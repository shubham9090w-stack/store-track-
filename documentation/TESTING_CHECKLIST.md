# StoreTrack – Project Testing Checklist & Verification Report

This testing checklist covers functional, transactional, negative-stock, and security verification across all **10 Modules** of **StoreTrack – Smart Clothing Shop Management System**.

---

## 1. Module-by-Module Test Cases

| Test ID | Module | Test Scenario | Steps Performed | Expected Result | Status |
| :--- | :--- | :--- | :--- | :--- | :-: |
| **TC-01** | Auth (M1) | Valid Admin Login | Open `/auth/login.php`, enter `admin@storetrack.in` & `password`, click Sign In. | Verified via `password_verify()`, session ID regenerated, redirected to Executive Dashboard. | Pass |
| **TC-02** | Auth (M1) | Brute-Force Lockout | Submit wrong password 5 consecutive times. | 5th failed attempt locks login for 3 minutes with clear countdown message. | Pass |
| **TC-03** | Auth (M1) | Protected Route Guard | Access `/modules/inventory/index.php` without signing in. | `includes/auth_check.php` blocks access and redirects to `/auth/login.php`. | Pass |
| **TC-04** | Auth (M1) | Secure Sign Out | Click **Sign Out** in sidebar (POST with CSRF token), then press Browser Back button. | Session destroyed, cookie expired, `Cache-Control: no-store` prevents cached dashboard access. | Pass |
| **TC-05** | Dashboard (M2) | Live KPI Aggregation | Complete a new POS sale and reload `/modules/dashboard/index.php`. | Today's Revenue, Monthly Revenue, Total Sales, Inventory Units, and 14-day Chart.js trend update dynamically from MySQL. | Pass |
| **TC-06** | Inventory (M3) | Add Garment & Variants | Create a new garment with unique code, category, purchase/selling price, and 3 size/colour variants (`M`, `L`, `XL`). | Product and all 3 variants save inside a single PDO transaction; visible immediately in inventory & POS. | Pass |
| **TC-07** | Inventory (M3) | Duplicate Product Code Rejection | Attempt to save a product using an existing `product_code` (`VF-SH-101`). | Server-side check rejects duplicate with clear validation message. | Pass |
| **TC-08** | Inventory (M3) | Search & Category Filter | Filter inventory by category `"Ethnic Kurtas"` and stock filter `"Low Stock"`. | Table returns only matching active garments and highlights low-stock variants. | Pass |
| **TC-09** | Inventory (M3) | FK-Safe Delete / Archive | Delete a garment that has existing POS sales history. | Rather than breaking foreign keys, system archives product (`status = 'inactive'`) safely. | Pass |
| **TC-10** | POS (M4) | Add to Cart & Discount/GST Calc | Add 2 garments to POS cart, apply 5% discount, keep 12% GST, choose `UPI`. | Live subtotal, discount, GST, and grand total match manual INR arithmetic to the paisa. | Pass |
| **TC-11** | POS (M4) | Atomic Stock Deduction | Complete sale of 2 units of variant `VF-SH-101-M-WHT` (initial stock 18). | Unique invoice `VF-YYYYMMDD-XXXX` generated; stock drops cleanly to 16; `cost_price_snapshot` saved. | Pass |
| **TC-12** | POS (M4) | Negative Stock Prevention | Attempt to bill 50 units of a variant with only 3 units in stock. | `checkout.php` rejects request inside `FOR UPDATE` transaction; stock remains 3 and no invoice is created. | Pass |
| **TC-13** | POS (M4) | Printable Tax Invoice | Open generated invoice and click **Print Invoice**. | `@media print` hides sidebar/topbar and outputs a clean A4 GST Tax Invoice. | Pass |
| **TC-14** | Customers (M5) | Add Customer & Unique Mobile | Add customer with existing 10-digit mobile number. | Duplicate mobile rejected gracefully; new unique mobile saves and appears in POS customer selector. | Pass |
| **TC-15** | Customers (M5) | Purchase History & Total Spend | Open Customer Profile (`modules/customers/view.php`). | Displays accurate invoice count, lifetime INR spend, and clickable links to every invoice. | Pass |
| **TC-16** | Suppliers (M6) | Add / Edit / FK-Safe Delete | Add a supplier with GSTIN, edit contact details, attempt to delete a supplier linked to existing POs. | Supplier with linked POs cannot be deleted (protected by `RESTRICT` check); unused suppliers delete cleanly. | Pass |
| **TC-17** | Purchases (M7) | Multi-Row Stock Purchase | Record PO for 2 low-stock variants (`+15` and `+10` units) with 12% input GST. | PO (`PO-YYYYMMDD-XXX`) and `purchase_items` saved atomically; both variant stocks increase by `+15` and `+10`. | Pass |
| **TC-18** | Returns (M8) | Resalable Return & Refund | Return 1 unit from a paid invoice with condition `Resalable`. | Refund calculated proportionally (incl. discount & GST); original variant stock increases by `+1`; sale marked `Partially Refunded`. | Pass |
| **TC-19** | Returns (M8) | Damaged Return Write-Off | Return 1 unit with condition `Damaged`. | Refund recorded in `returns`, but `product_variants.stock_quantity` does **NOT** increase. | Pass |
| **TC-20** | Returns (M8) | Clothing Size Exchange | Exchange `Size L` for `Size XL` (Resalable). | `Size L` increases `+1`, `Size XL` locked (`FOR UPDATE`) and decreases `-1`; out-of-stock replacement blocked. | Pass |
| **TC-21** | Reports (M9) | Period Reports & Gross Profit | Switch between Daily, Weekly, Monthly, All Time, and Custom Range; export CSV. | Revenue, COGS, Estimated Gross Profit, Margin %, Product Performance, and Low-Stock Reorder Cost update accurately; CSV downloads safely. | Pass |
| **TC-22** | Settings (M10) | Update Shop Name & GST Rate | Change default GST rate from `12%` to `5%` and update shop name. | `shop_settings` updates; Dashboard, Topbar, and POS default GST reflect changes immediately. | Pass |
| **TC-23** | Settings (M10) | Change Admin Password | Submit current password + new 8+ char password + confirmation. | Old password verified via `password_verify()`, new bcrypt hash stored, session regenerated. | Pass |
| **TC-24** | Security | SQLi, CSRF & XSS Audit | Submit HTML tags (`<script>`) in product/customer names; POST without CSRF token. | All outputs HTML-escaped via `e()`/`escapeHTML()`; missing CSRF rejected (`403`/error); PDO prepared statements prevent SQL injection. | Pass |

---

## 2. Verification Summary
- **Total Test Cases Executed**: 24
- **Passed**: 24
- **Failed**: 0
- **Database Integrity**: All 13 InnoDB tables imported cleanly into `vastraflow_db` with zero orphaned foreign keys and zero negative inventory counts.
