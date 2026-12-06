# StoreTrack – Data Flow Diagrams (DFD) & Architecture Communication

---

## 1. Level 0 DFD (Context Diagram)

The Context Diagram shows **StoreTrack** as a single unified system interacting with its three external entities: **Shop Administrator**, **Customer**, and **Wholesale Supplier**.

```mermaid
flowchart LR
    Admin[Shop Administrator]
    Customer[Retail Customer]
    Supplier[Wholesale Supplier]
    System((0.0\nStoreTrack\nClothing Shop\nManagement System))

    Admin -- "Login Credentials, Product/Variant Data,\nStock Purchases, GST Config, Report Filters" --> System
    System -- "Dashboard KPIs, Low-Stock Alerts,\nFinancial Reports, Printable POs" --> Admin

    Customer -- "Garment Selection, Payment,\nReturn / Size Exchange Request" --> System
    System -- "Printed GST Tax Invoice,\nRefund Receipt / Exchanged Garment" --> Customer

    Supplier -- "Wholesale Shipment & Supplier Bill Ref" --> System
    System -- "Purchase Order Details & Payment Status" --> Supplier
```

---

## 2. Level 1 DFD (Core Retail Processes & MySQL Data Stores)

```mermaid
flowchart TB
    Admin[Shop Administrator]

    P1((1.0\nAdmin Auth &\nSession Guard))
    P2((2.0\nInventory &\nVariant Mgmt))
    P3((3.0\nBilling, POS &\nTax Invoice))
    P4((4.0\nCustomer &\nSupplier Ledger))
    P5((5.0\nPurchase Stock\nReplenishment))
    P6((6.0\nReturns &\nSize Exchanges))
    P7((7.0\nAnalytics, Reports\n& Settings))

    D1[(D1: admins)]
    D2[(D2: categories /\nproducts / variants)]
    D3[(D3: sales /\nsale_items)]
    D4[(D4: customers /\nsuppliers)]
    D5[(D5: purchases /\npurchase_items)]
    D6[(D6: returns /\nreturn_items)]
    D7[(D7: shop_settings)]

    Admin --> P1
    P1 <--> D1

    Admin --> P2
    P2 <--> D2

    Admin --> P3
    D2 -- "Live Stock & Price" --> P3
    D7 -- "Default GST % & Prefix" --> P3
    D4 -- "Customer Profile" --> P3
    P3 -- "Insert Invoice & Items" --> D3
    P3 -- "Deduct Stock (-qty)" --> D2

    Admin --> P4
    P4 <--> D4
    D3 -- "Purchase History" --> P4
    D5 -- "Order History" --> P4

    Admin --> P5
    D4 -- "Supplier Info" --> P5
    P5 -- "Insert PO & Items" --> D5
    P5 -- "Increment Stock (+qty)" --> D2

    Admin --> P6
    D3 -- "Original Invoice Items" --> P6
    P6 -- "Insert Return/Exchange" --> D6
    P6 -- "+Resalable / -Replacement" --> D2
    P6 -- "Update Payment Status" --> D3

    Admin --> P7
    D2 & D3 & D4 & D5 & D6 & D7 --> P7
    P7 <--> D7
```

---

## 3. How Frontend and Backend Communicate in StoreTrack

StoreTrack uses two clean, industry-standard communication patterns between the browser (HTML5/CSS3/Vanilla JS) and the server (Core PHP + MySQL PDO):

### Pattern A: Traditional Server-Rendered Form POST (PRG — Post/Redirect/Get)
Used by **Login**, **Inventory Form**, **Customers**, **Suppliers**, **Purchases**, **Returns**, and **Settings**:
1. Browser submits an HTML `<form method="POST">` carrying a hidden `csrf_token`.
2. PHP verifies the session (`includes/auth_check.php`) and checks `verify_csrf()`.
3. PHP validates inputs, opens a PDO prepared statement (or transaction for multi-table writes), updates MySQL, stores a one-time flash message in `$_SESSION['flash']`, and returns an HTTP `302 Redirect`.
4. Browser performs a clean `GET` request—preventing accidental duplicate submissions when refreshing the page.

### Pattern B: Asynchronous JSON Fetch API (POS Counter Checkout)
Used by **Module 4: Billing & POS** (`assets/js/pos.js` → `modules/pos/checkout.php`):
1. Cashier builds the garment cart in Vanilla JS (`pos.js`), seeing live subtotal, discount, GST, and grand total.
2. On clicking **Complete Sale & Generate Invoice**, `pos.js` sends a `fetch('/modules/pos/checkout.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token }, body: JSON.stringify(payload) })`.
3. `checkout.php` ignores client-supplied prices, reads authoritative selling prices & purchase costs from MySQL inside `beginTransaction()`, locks each variant with `SELECT ... FOR UPDATE`, deducts stock atomically, inserts `sales` & `sale_items`, and responds with `{ "success": true, "invoice_url": "/modules/pos/invoice.php?id=..." }`.
4. `pos.js` redirects smoothly to the printable GST Tax Invoice.
