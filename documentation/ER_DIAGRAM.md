# StoreTrack – Entity-Relationship (ER) Diagram & Database Architecture

**Database Name:** `vastraflow_db`  
**Storage Engine:** InnoDB (ACID-compliant, row-level locking, foreign key enforcement)  
**Character Set:** `utf8mb4` (`utf8mb4_unicode_ci`)

---

## 1. Visual ER Diagram (Mermaid)

```mermaid
erDiagram
    ADMINS ||--o{ SALES : "bills (admin_id)"
    ADMINS ||--o{ PURCHASES : "records (admin_id)"
    ADMINS ||--o{ RETURNS : "processes (admin_id)"

    CATEGORIES ||--o{ PRODUCTS : "classifies (category_id)"
    PRODUCTS ||--|{ PRODUCT_VARIANTS : "has sizes & colours (product_id)"

    CUSTOMERS ||--o{ SALES : "places (customer_id)"
    SALES ||--|{ SALE_ITEMS : "contains (sale_id)"
    PRODUCT_VARIANTS ||--o{ SALE_ITEMS : "sold as (variant_id)"

    SUPPLIERS ||--o{ PURCHASES : "supplies (supplier_id)"
    PURCHASES ||--|{ PURCHASE_ITEMS : "contains (purchase_id)"
    PRODUCT_VARIANTS ||--o{ PURCHASE_ITEMS : "restocks (variant_id)"

    SALES ||--o{ RETURNS : "referenced by (sale_id)"
    RETURNS ||--|{ RETURN_ITEMS : "contains (return_id)"
    SALE_ITEMS ||--o{ RETURN_ITEMS : "originates from (sale_item_id)"
    PRODUCT_VARIANTS ||--o{ RETURN_ITEMS : "returned variant (original_variant_id)"
    PRODUCT_VARIANTS ||--o{ RETURN_ITEMS : "replacement variant (exchange_variant_id)"

    SHOP_SETTINGS {
        tinyint id PK
        varchar shop_name
        varchar gstin
        decimal default_gst_rate
        varchar invoice_prefix
    }

    ADMINS {
        int id PK
        varchar full_name
        varchar email UK
        varchar password_hash
        enum role
        tinyint is_active
    }

    CATEGORIES {
        int id PK
        varchar name UK
        varchar slug UK
    }

    PRODUCTS {
        int id PK
        int category_id FK
        varchar product_code UK
        varchar name
        decimal purchase_price
        decimal selling_price
        enum status
    }

    PRODUCT_VARIANTS {
        int id PK
        int product_id FK
        enum size
        varchar colour
        varchar sku_variant UK
        int stock_quantity
        int low_stock_threshold
    }

    CUSTOMERS {
        int id PK
        varchar full_name
        varchar mobile UK
        varchar email
        varchar city
    }

    SUPPLIERS {
        int id PK
        varchar company_name
        varchar contact_person
        varchar phone
        varchar gstin
    }

    PURCHASES {
        int id PK
        varchar purchase_no UK
        int supplier_id FK
        int admin_id FK
        date purchase_date
        decimal total_amount
        enum payment_status
    }

    PURCHASE_ITEMS {
        int id PK
        int purchase_id FK
        int variant_id FK
        int quantity
        decimal unit_cost
        decimal line_total
    }

    SALES {
        int id PK
        varchar invoice_no UK
        int customer_id FK
        int admin_id FK
        decimal subtotal
        decimal discount_amount
        decimal gst_rate
        decimal gst_amount
        decimal grand_total
        enum payment_method
        enum payment_status
    }

    SALE_ITEMS {
        int id PK
        int sale_id FK
        int variant_id FK
        int quantity
        decimal unit_price
        decimal cost_price_snapshot
        decimal line_total
    }

    RETURNS {
        int id PK
        varchar return_no UK
        int sale_id FK
        int admin_id FK
        enum return_type
        decimal refund_amount
        decimal exchange_difference
    }

    RETURN_ITEMS {
        int id PK
        int return_id FK
        int sale_item_id FK
        int original_variant_id FK
        int exchange_variant_id FK
        int quantity
        enum item_condition
        decimal refund_line_amount
    }
```

---

## 2. ASCII ER Overview (Printable for BCA Project Report)

```text
+---------------+          +--------------+          +-------------------+
|  categories   | 1      N |   products   | 1      N | product_variants  |
|---------------|--------->|--------------|--------->|-------------------|
| PK id         |          | PK id        |          | PK id             |
| UK name       |          | FK category  |          | FK product_id     |
| UK slug       |          | UK code      |          | UK(prod,size,col) |
+---------------+          | purchase_prc |          | stock_quantity>=0 |
                           | selling_prc  |          +---------+---------+
                           +--------------+                    |
                                                               |
         +-----------------------------------------------------+---------------------+
         | (1:N)                                               | (1:N)               | (1:N)
         v                                                     v                     v
+------------------+     +--------------+             +------------------+   +------------------+
|  purchase_items  | N 1 |  purchases   | N         1 |    sale_items    |   |   return_items   |
|------------------|---->|--------------|      +----->|------------------|   |------------------|
| PK id            |     | PK id        |      |      | PK id            |   | PK id            |
| FK purchase_id   |     | UK purch_no  |      |      | FK sale_id       |   | FK return_id     |
| FK variant_id    |     | FK supplier  |      |      | FK variant_id    |   | FK sale_item_id  |
| quantity > 0     |     | FK admin_id  |      |      | cost_snapshot    |   | FK orig_variant  |
+------------------+     +------+-------+      |      +--------+---------+   | FK exch_variant  |
                                | N            |               | N           | item_condition   |
                                v 1            |               v 1           +--------+---------+
                         +--------------+      |      +------------------+            | N
                         |  suppliers   |      |      |      sales       |<-----------+ 1
                         +--------------+      |      |------------------|     +------+---------+
                                               |      | PK id            |     |    returns     |
+------------------+                           |      | UK invoice_no    |     |----------------|
|  shop_settings   | (Singleton row id=1)      |      | FK customer_id   |     | PK id          |
+------------------+                           |      | FK admin_id      |     | UK return_no   |
                                               |      +--------+---------+     | FK sale_id     |
+------------------+                           |               | N             | FK admin_id    |
|     admins       | 1 ----------------------->+               v 1             +----------------+
+------------------+                                  +------------------+
                                                      |    customers     |
                                                      +------------------+
```

---

## 3. Relational Tables & Foreign Key Cardinality

| # | Table Name | Primary Key | Foreign Keys & Referential Actions | Key Business Constraints |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `admins` | `id` | None (root auth entity) | `UNIQUE(email)`, bcrypt `password_hash` |
| 2 | `shop_settings` | `id` (`1`) | None (singleton store config) | `CHECK (default_gst_rate BETWEEN 0 AND 28)` |
| 3 | `categories` | `id` | None | `UNIQUE(name)`, `UNIQUE(slug)` |
| 4 | `products` | `id` | `category_id → categories(id)` (`ON DELETE RESTRICT`) | `UNIQUE(product_code)`, `DECIMAL(10,2)` prices |
| 5 | `product_variants` | `id` | `product_id → products(id)` (`ON DELETE CASCADE`) | `UNIQUE(product_id, size, colour)`, `INT UNSIGNED`, `CHECK (stock_quantity >= 0)` |
| 6 | `customers` | `id` | None | `UNIQUE(mobile)` |
| 7 | `suppliers` | `id` | None | Indexed `company_name` |
| 8 | `purchases` | `id` | `supplier_id → suppliers(id)` (`RESTRICT`), `admin_id → admins(id)` (`RESTRICT`) | `UNIQUE(purchase_no)` |
| 9 | `purchase_items` | `id` | `purchase_id → purchases(id)` (`CASCADE`), `variant_id → product_variants(id)` (`RESTRICT`) | `CHECK (quantity > 0)` |
| 10 | `sales` | `id` | `customer_id → customers(id)` (`SET NULL`), `admin_id → admins(id)` (`RESTRICT`) | `UNIQUE(invoice_no)`, `ENUM` payment method & status |
| 11 | `sale_items` | `id` | `sale_id → sales(id)` (`CASCADE`), `variant_id → product_variants(id)` (`RESTRICT`) | `cost_price_snapshot` for historical profit, `CHECK (quantity > 0)` |
| 12 | `returns` | `id` | `sale_id → sales(id)` (`RESTRICT`), `admin_id → admins(id)` (`RESTRICT`) | `UNIQUE(return_no)`, `ENUM('Return', 'Exchange')` |
| 13 | `return_items` | `id` | `return_id → returns(id)` (`CASCADE`), `sale_item_id → sale_items(id)` (`RESTRICT`), `original_variant_id → product_variants(id)` (`RESTRICT`), `exchange_variant_id → product_variants(id)` (`RESTRICT`) | `ENUM('Resalable', 'Damaged')`, `CHECK (quantity > 0)` |

---

## 4. Key Database Design Decisions (For BCA Viva Defense)

1. **Why separate `products` and `product_variants` (3NF Normalization)?**  
   In clothing retail, a single garment (e.g., *Oxford Button-Down Shirt*) has shared attributes (name, brand, fabric, purchase price, selling price) but distinct stock quantities per **Size (`S`–`XXL`)** and **Colour**. Separating variants prevents duplicating product metadata and enables accurate size-level low-stock alerts and size exchanges.
2. **Why store `cost_price_snapshot` inside `sale_items`?**  
   Supplier wholesale prices fluctuate across seasons. Saving `products.purchase_price` into `sale_items.cost_price_snapshot` at the exact moment of checkout guarantees that historical **Gross Profit** reports remain 100% accurate even months later.
3. **How is negative inventory prevented at BOTH application and database layers?**  
   - **Database Layer**: `stock_quantity` is defined as `INT UNSIGNED` with `CHECK (stock_quantity >= 0)`.
   - **Application Layer**: POS Checkout (`modules/pos/checkout.php`) and Size Exchanges (`modules/returns/create.php`) wrap updates in `PDO::beginTransaction()` and execute `SELECT ... FOR UPDATE` row locks before deducting stock.
