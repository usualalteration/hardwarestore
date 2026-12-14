# HardwareStore ERP — Backend Architecture

Stage 3 design document. No backend code is deployed by this document; it
defines what the next implementation stage builds.

## 1. Stack (exclusive)

| Layer | Technology | Notes |
|---|---|---|
| Frontend | React 18 + TypeScript + Vite | Already built (18 sections, mock data). |
| Backend runtime | Nuvolaris OpenServerless | Python 3.12 web actions, no servers. |
| Business logic | Python Actions | Editable modules under `packages/<package>/<action>/<module>.py`. |
| Primary database | PostgreSQL | Single database, schema provided by `ctx.POSTGRESQL`. All relational data lives here. |
| Cache / sessions | Redis — **optional** | Only when authentication or hot caching is actually added. Keys always built from `ctx.REDIS_PREFIX`. |
| Vector search | Milvus — **not used** | No semantic-search requirement exists in this ERP. Kept optional by policy only. |

Design bias: **small retail store**. One shop, a few cashiers, one warehouse
area. No multi-tenant, no sharding, no event bus, no CQRS. PostgreSQL alone
covers every entity; documents are rows, not JSON blobs (except two small
JSONB columns noted below).

## 2. Action layout

Browser-facing APIs live in package `v1`, one flat hyphenated action per
resource. Each action branches on `__ow_method` for CRUD. Setup lives in the
private `setup` package.

```
packages/
├── setup/                      # private initialization
│   └── database/               # idempotent DDL + seed (schema source of truth)
├── catalog/                    # product domain
│   ├── products                # GET list/detail, POST, PUT, DELETE (soft)
│   ├── categories              # product categories CRUD
│   ├── brands                  # brands CRUD
│   └── barcodes                # barcode registry + label metadata
├── parties/                    # customer & supplier domain
│   ├── customers               # customers (+ addresses/contacts) CRUD
│   └── suppliers               # suppliers CRUD
├── sales/                      # selling domain
│   ├── sales                   # list/detail + POST checkout (transactional)
│   ├── returns                 # sale returns workflow
│   └── quotes                  # quote CRUD + status transitions
├── purchasing/                 # buying domain
│   ├── purchase-orders         # PO CRUD + status transitions
│   └── goods-receiving         # GRN intake against POs (transactional)
├── stock/                      # inventory domain
│   ├── inventory               # stock levels, low-stock list, adjustments
│   └── movements               # stock movement ledger (read; writes via ops)
└── admin/                      # operations domain
    ├── users                   # user/role administration
    ├── expenses                # expense CRUD
    ├── reports                 # aggregated read-only queries
    └── settings                # store profile, POS defaults (JSONB key-value)
```

Rules followed (per `.openserverless-contract.md` and `docs/BACKEND.md`):

- Flat names only (`purchasing/purchase-orders`, never
  `purchasing/purchase_orders` or `purchasing/orders/create`).
- `conn = ctx.POSTGRESQL`; no reconnects, no hardcoded credentials.
- Frontend calls relative `/api/my/<package>/<action>` URLs; actions never
  call siblings through any API host.
- Every write commits; every mutating action is idempotent where retries are
  possible (document creation uses sequences — see §5).
- Item routes accept id from `__ow_path` suffix **and** body fallback.

## 3. Request/response conventions

- Every module returns the standard envelope
  `{"success": true, "data": {...}, "error": null}` or
  `{"success": false, "data": null, "error": "..."}` (see
  `docs/BACKEND.md` §4). The generated wrapper nests it under `body`; the
  frontend normalizes both shapes.
- List endpoints accept `q`, `page`, `page_size`, and resource-specific
  filters; they return `data: {items, total, page, page_size}`.
- Expected errors are application-level (`success: false`, HTTP 200);
  unexpected errors propagate so the wrapper reports HTTP 500.

## 4. Transactional operations

Every state-changing flow runs in **one PostgreSQL transaction** on
`ctx.POSTGRESQL` (psycopg connection, `with conn.transaction():`):

1. **POS checkout** (`sales/sales` POST):
   lock inventory rows (`SELECT ... FOR UPDATE`), verify stock, insert
   `sales` + `sale_items` + `sale_payments`, decrement `inventory`, append
   one `inventory_movements` row per line, write `audit_logs`, commit.
   Any failure rolls the whole sale back — no partial invoices.
2. **Goods receiving** (`purchasing/goods-receiving` POST): verify GRN lines against
   the open PO, insert receipt + items, increment inventory, append movements
   (`type='receipt'`), mark PO `received`/`partial`, audit, commit.
3. **Return approval** (`sales/returns`): re-check sale line, insert return +
   items, increment inventory, append movement (`type='return'`), audit.
4. **Stock adjustment** (`stock/inventory`): insert `stock_adjustments` header,
   apply each line to inventory + movement (`type='adjustment'`), audit.
5. **Quote → sale conversion**: copy quote lines into a new draft sale in one
   transaction; quote status flips to `accepted`.

Reads use plain SELECTs (no locks). Sequences are never rolled back — number
gaps are accepted and documented (§5).

## 5. Sequential document numbering

Native PostgreSQL sequences, one per document type:

| Document | Sequence | Format | Example |
|---|---|---|---|
| Invoice | `seq_invoice` | `INV-<year>-<6d>` | INV-2025-000142 |
| Return | `seq_return` | `RET-<year>-<6d>` | RET-2025-000021 |
| Quote | `seq_quote` | `QTE-<year>-<6d>` | QTE-2025-000058 |
| Purchase order | `seq_po` | `PO-<year>-<6d>` | PO-2025-000091 |
| Goods receipt | `seq_grn` | `GRN-<year>-<6d>` | GRN-2025-000044 |
| Stock adjustment | `seq_adj` | `ADJ-<year>-<6d>` | ADJ-2025-000007 |

- Generated server-side: `format('%s-%s-%s', prefix, year, lpad(nextval(...),6,'0'))`.
- `UNIQUE` constraint on every document `number` column as a safety net.
- Gaps on rollback are acceptable for a retail store (no legal continuity
  requirement); this avoids a lock-heavy numbering table.

## 6. Date & time handling

- **Document dates** (`sales.date`, `quotes.date`, …): `DATE` — a business
  day, not an instant.
- **Timestamps** (`created_at`, `updated_at`, `last_login_at`, movement
  times): `TIMESTAMPTZ DEFAULT now()` — stored UTC, rendered in store
  timezone by the frontend.
- **Validity windows** (quote `valid_until`): `DATE`.
- No timezone column per row: single-store business, one store timezone.

## 7. Soft deletion

Master data is soft-deleted via `deleted_at TIMESTAMPTZ NULL`; every list
query filters `deleted_at IS NULL`. Documents (sales, quotes, POs, GRNs,
returns, expenses, movements, audit logs) are **never deleted** — they are
financial/audit records; they can only move through status workflows.

Soft-deleted: `products`, `product_categories`, `brands`, `customers`,
`suppliers`, `warehouses`, `units_of_measure`, `users`.
Hard-deleted (pure join/child rows with no history value): none required.

## 8. Authentication & Redis (optional path)

The current UI has no login. When auth is added (later stage):

- Opaque random session tokens in Redis (`ctx.REDIS_PREFIX` + app suffix),
  bounded TTL, validated on every protected request; identity derived
  server-side from the token record — never a browser-supplied user id.
- `users` table stores identity + `role_id`; Redis stores only the session.
- No JWT, no application signing secret, no `.env` reads.

Until then, actions run without session checks (single trusted counter
terminal); `audit_logs.user_id` is passed as an explicit operator parameter
and becomes session-derived once auth exists.

## 9. Milvus

Not used. Product search is SQL `ILIKE` + barcode exact match, which is
sufficient for a catalog of this size. If semantic search is ever requested,
it can be added later without schema changes (embeddings would live outside
the relational model).

## 10. Mapping to the existing frontend

| Frontend section | Action(s) | Tables |
|---|---|---|
| Dashboard / Reports | `admin/reports` | aggregates over sales, expenses, inventory |
| POS | `catalog/products` (GET), `sales/sales` (POST) | products, inventory, sales, sale_items, sale_payments, movements |
| Products / detail | `catalog/products` | products, product_images, product_variants, barcodes |
| Categories / Brands | `catalog/categories`, `catalog/brands` | product_categories, brands |
| Customers / Suppliers | `parties/customers`, `parties/suppliers` | customers, suppliers, addresses, contacts |
| Sales / Returns | `sales/sales`, `sales/returns` | sales, sale_items, sale_payments, sale_returns, return_items |
| Quotes | `sales/quotes` | quotes, quote_items |
| Purchase Orders / Receiving | `purchasing/purchase-orders`, `purchasing/goods-receiving` | purchase_orders(+items), goods_receipts(+items) |
| Inventory / Movements | `stock/inventory`, `stock/movements` | inventory, inventory_movements, stock_adjustments, warehouses |
| Barcode Management | `catalog/barcodes` | barcodes |
| Expenses | `admin/expenses` | expenses |
| Users & Settings | `admin/users`, `admin/settings` | users, roles, permissions, audit_logs |

## 11. Implementation order (next stage)

1. `setup/database` (already implemented) with idempotent DDL + reference
   seed (units, roles, permissions, warehouses, the 16 catalog tools) using
   a seed marker.
2. Master-data actions (products, categories, brands, customers, suppliers,
   barcodes) — simple CRUD.
3. Transactional core (sales checkout, goods receiving, returns,
   adjustments) with the patterns in §4.
4. Documents (quotes, POs), reports, users/settings.
5. Frontend switches from `src/lib/mockData.ts` to `/api/my/v1/...` calls.