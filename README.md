# Ferramenta — Hardware Store ERP

A complete point-of-sale and management ERP for a small hardware store, built
as a Trustant app: a React 18 + TypeScript + Vite frontend talking to Python
OpenServerless actions backed by PostgreSQL. No traditional backend server —
every browser-facing API is a serverless web action.

## Design language — "workshop ledger"

The UI is styled as industrial signage for a Milanese ironmonger:

- **Warm ivory paper + deep ink**, with a **safety-orange** primary.
- **Barlow Condensed** for signage headings and stat numerals,
  **IBM Plex Mono** for spec-plate micro-labels and tabular data,
  **Inter** for body copy.
- Signature details: hazard-stripe accents on the active sidebar state, an
  always-dark ink sidebar, faint blueprint grid on the canvas, hard
  "stamped metal" shadows on buttons and cards, spec-plate status chips.
- Light and dark workshop modes (toggle in the header), `prefers-reduced-motion`
  respected.

## Live modules (backed by OpenServerless actions + PostgreSQL)

| Screen | Action | Notes |
|---|---|---|
| Point of Sale | `sales/sales` | Transactional checkout: server-authoritative pricing, pro-rata VAT on discounts, stock decrement, idempotency keys, cash change calculation, receipt modal |
| Sales | `sales/sales` | List / detail / cancel with stock restore, server-side filters and pagination |
| Sales Returns | `sales/returns` | Full lifecycle: record a return against a completed sale, approve (restocks automatically), reject, mark refund paid; quantities capped at the un-returned remainder |
| Products | `catalog/products` | Full CRUD, variants, barcodes, alternative codes, images, min sale price; archive plus permanent delete (blocked while sales history exists) |
| Categories | `catalog/categories` | Full CRUD with product-count guard on archive |
| Brands | `catalog/brands` | Full CRUD |
| Barcode Management | `catalog/barcodes` | Registry CRUD + scan-to-open lookup (keyboard-wedge friendly) |
| Customers / Suppliers | `parties/customers`, `parties/suppliers` | Full CRUD, addresses/contacts, purchase history, supplier POs |
| Inventory | `catalog/products` | Live stock levels, reorder levels, stock value at cost |
| Dashboard | actions above | Live KPIs, 7-day revenue, catalog mix, low-stock alerts |
| Reports | `sales/sales`, `catalog/products` | Live revenue/VAT/stock metrics + real CSV export |
| Settings · Users | `admin/users` | Staff account CRUD: create, edit name/username/email/role, enable/disable, archive; last-active-admin guard, audit logging |

Initialization (schema + seed) lives in the private `setup/database` action and
is idempotent.

## Demo modules (sample data, clearly labeled in the UI)

Quotes, purchase orders, goods receiving, stock movements, expenses
and the store-profile / POS-settings forms run on a clearly-labeled sample
dataset until their backend modules ship. Screens built on it carry a dashed
**DEMO DATA** badge and never fake success: actions that require a backend
show an honest notice instead.

## Structure

```
src/
├── components/       # shared kit (erp.tsx), POS selectors, charts, ui primitives
├── pages/            # one file per screen
├── hooks/            # React Query hooks over the action APIs
└── lib/              # typed API clients (catalogApi, partiesApi, salesApi, usersApi)
packages/
├── setup/database/   # idempotent DDL + seed (schema source of truth)
├── catalog/…         # products, categories, brands, barcodes, units, …
├── parties/…         # customers, suppliers
├── admin/users       # staff accounts (Settings · Users tab)
└── sales/sales       # POS checkout, sale history, detail, cancel
```

All data access goes through relative `/api/my/<package>/<action>` URLs.
Document-style data is stored in PostgreSQL (JSONB where needed); Redis,
Milvus, S3 and MongoDB are not used by this app.
