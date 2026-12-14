# HardwareStore ERP — Database Design

Companion to `docs/ARCHITECTURE.md`. The **executable source of truth** for
the schema is the idempotent DDL in `packages/setup/database/database.py`
(private action `setup/database`, PostgreSQL wiring via `ctx.POSTGRESQL`).
This document explains the model; the action creates it.

Database: single PostgreSQL database, schema `hardwarestore_schema`
(provided by the platform; never hardcoded in source).

## ER diagram

```mermaid
erDiagram
    units_of_measure ||--o{ products : "measured in"
    brands ||--o{ products : "supplies"
    product_categories ||--o{ products : "groups"
    product_categories |o--o{ product_categories : "parent"

    products ||--o{ product_images : "has"
    products ||--o{ product_variants : "has"
    products ||--o{ barcodes : "has"
    product_variants ||--o{ barcodes : "variant barcode"

    customers ||--o{ addresses : "billing/shipping"
    suppliers ||--o{ addresses : "shipping"
    customers ||--o{ contacts : "has"
    suppliers ||--o{ contacts : "has"

    warehouses ||--o{ inventory : "stocks"
    products ||--o{ inventory : "stocked as"
    product_variants |o--o{ inventory : "variant stock"

    warehouses ||--o{ inventory_movements : "ledger"
    products ||--o{ inventory_movements : "ledger"
    users |o--o{ inventory_movements : "operator"

    warehouses ||--o{ stock_adjustments : "adjusts"
    users |o--o{ stock_adjustments : "operator"

    customers |o--o{ sales : "buys"
    warehouses ||--o{ sales : "sells from"
    users |o--o{ sales : "cashier"
    sales ||--o{ sale_items : "lines"
    products ||--o{ sale_items : "sold"
    sales ||--o{ sale_payments : "paid by"

    sales ||--o{ sale_returns : "returned via"
    sale_returns ||--o{ return_items : "lines"
    sale_items ||--o{ return_items : "references"

    customers |o--o{ quotes : "requested by"
    users |o--o{ quotes : "author"
    quotes ||--o{ quote_items : "lines"
    products ||--o{ quote_items : "quoted"

    suppliers ||--o{ purchase_orders : "fulfills"
    warehouses ||--o{ purchase_orders : "delivers to"
    purchase_orders ||--o{ purchase_order_items : "lines"
    products ||--o{ purchase_order_items : "ordered"

    purchase_orders |o--o{ goods_receipts : "received against"
    suppliers ||--o{ goods_receipts : "delivers"
    goods_receipts ||--o{ goods_receipt_items : "lines"
    products ||--o{ goods_receipt_items : "received"

    suppliers |o--o{ expenses : "paid to"
    users |o--o{ expenses : "recorded by"

    roles ||--o{ users : "assigns"
    roles ||--o{ role_permissions : "grants"
    permissions ||--o{ role_permissions : "granted via"
    users |o--o{ audit_logs : "acted"
```

## Relationship notes

### Catalog domain
- `products` is the hub: FK to `product_categories`, `brands`,
  `units_of_measure` (all nullable brand / optional parent category).
- **Variants**: `product_variants` carries `attributes` JSONB
  (size/color/pack) plus optional price overrides. Simple products have no
  variant rows; stock and barcodes then attach to the product itself with
  `variant_id IS NULL`. Unique per `(product_id, attributes)`.
- **Images**: `product_images` with at most one `is_primary` per product
  (partial unique index). The 16 catalog tools map 1:1 to
  `public/products/tool-NN.png` (Step 2 extraction).
- **Barcodes**: unique active `code` (EAN-13/Code-128/QR), attachable to a
  product or a specific variant.

### Parties
- `customers` (retail/trade) and `suppliers` share the address/contact
  pattern: `addresses` and `contacts` use nullable FKs with
  `CHECK (num_nonnulls(customer_id, supplier_id) = 1)` — exactly one owner.
- Trade customers carry `payment_terms_days` and `price_list`.

### Stock domain
- `inventory` is the **snapshot**: unique slot per
  `(warehouse_id, product_id, COALESCE(variant_id, 0))`, with
  `qty_on_hand >= 0`, `qty_reserved >= 0`, `qty_reserved <= qty_on_hand`.
- `inventory_movements` is the **append-only ledger** (signed `qty_change`,
  `qty_after` snapshot, polymorphic `reference_type/reference_id` back to
  the triggering document). Snapshot and ledger rows are written in the same
  transaction; the ledger is never updated or deleted.
- `stock_adjustments` stores physical-count corrections; its JSONB lines
  each produce an `adjustment` movement.

### Sales domain
- `sales` header (status workflow draft/held/completed/refunded/cancelled)
  with `sale_items` **snapshotting** product name, SKU, unit price and tax
  rate — later catalog edits never rewrite history. `sale_payments` allows
  split payments (cash/card/transfer/other).
- `sale_returns` references the original sale; `return_items` reference the
  original `sale_items` rows. Approval with `restock = true` posts positive
  `return` movements in the same transaction.

### Purchasing domain
- `purchase_orders` (draft → ordered → partial → received → cancelled) with
  cost snapshots on items; `goods_receipts` post against a PO, increment
  inventory, append `receipt` movements, and advance the PO status — all in
  one transaction.

### Access & audit
- `roles` / `permissions` / `role_permissions` (m:n) / `users`. Seeded with
  admin, manager, cashier, warehouse and 9 permissions. `password_hash` is
  nullable until the Redis-session auth stage.
- `audit_logs` is append-only: user, action, entity type/id, JSONB details.

## Constraint & type summary

| Concern | Decision |
|---|---|
| Primary keys | `BIGSERIAL id` everywhere; `role_permissions` composite PK |
| Foreign keys | Explicit FKs; `ON DELETE CASCADE` only for pure child rows (items, images, variants, barcodes, addresses, contacts) |
| Unique SKU | Partial unique index on `upper(products.sku)` where not deleted |
| Unique barcode | Partial unique index on `barcodes.code` where active |
| Money | `NUMERIC(12,2)` with `>= 0` checks |
| Quantities | `NUMERIC(12,3)` (supports kg/m/L with decimals; pieces use 0 decimals via unit metadata) |
| VAT | `tax_rate NUMERIC(5,2)` 0–100, default 22; snapshotted on every document line |
| Timestamps | `TIMESTAMPTZ DEFAULT now()` (UTC); document business dates are `DATE` |
| Soft deletion | `deleted_at` on master data only; documents are immutable records |
| Document numbers | Native sequences (`seq_invoice`, `seq_return`, `seq_quote`, `seq_po`, `seq_grn`, `seq_adj`) + `UNIQUE` number columns; gaps on rollback accepted |
| Frequent-search indexes | product name/SKU, barcode code, document numbers, sale/quote/PO dates, movement product+time, audit entity+time |

## Initial sample data (seeded by `setup/database`, marker-guarded)

- 10 units of measure, 8 categories, 6 brands, 2 warehouses, 4 roles,
  9 permissions + role mapping, 2 sample users (no password hash yet).
- **The 16 identified tools** (SKU `IMG-001`…`IMG-016`) with their extracted
  image URLs, example prices from the supplied metadata, clearly-marked
  sample costs/stock, opening inventory in warehouse `MAIN`, and unknown
  brand left `NULL` (not invented).
- 3 sample customers (2 retail, 1 trade) and 2 sample suppliers.

Re-running `setup/database` is a no-op for seeding (durable marker
`v1-catalog`) and reports current row counts.