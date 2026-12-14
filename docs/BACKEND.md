# HardwareStore ERP — Backend Conventions (Nuvolaris OpenServerless)

This document is the binding convention set for every Python action in this
app. It complements `docs/ARCHITECTURE.md` (domain design) and
`docs/DATABASE.md` (schema). No traditional backend (Node/Express, FastAPI,
Flask, …) exists or may be added: the only server runtime is Nuvolaris
OpenServerless web actions.

## 1. Entry-point convention

The platform generates `packages/<package>/<action>/__main__.py` (never
edited). Its HTTP entry point is exactly:

```python
def main(args):
    ...
    return { "body": <module>.main(args, ctx=ctx) }
```

Every editable module implements the matching entry point:

```python
def main(args, ctx=None):
    ...
```

`args` carries the merged request (query params, JSON body fields, and
reserved `__ow_method` / `__ow_headers` / `__ow_path` metadata). `ctx`
carries the generated service bindings (`ctx.POSTGRESQL`, future
`ctx.REDIS` / `ctx.S3_CLIENT`).

## 2. Project directory structure (actions by functional domain)

```
packages/
├── setup/                      # private initialization (never browser-facing)
│   └── database/               # idempotent DDL + seed (schema source of truth)
├── catalog/                    # product domain
│   ├── products/
│   ├── categories/
│   ├── brands/
│   └── barcodes/
├── parties/                    # customer & supplier domain
│   ├── customers/
│   └── suppliers/
├── sales/                      # selling domain
│   ├── sales/                  # list/detail + transactional checkout
│   ├── returns/
│   └── quotes/
├── purchasing/                 # buying domain
│   ├── purchase-orders/
│   └── goods-receiving/
├── stock/                      # inventory domain
│   ├── inventory/
│   └── movements/
└── admin/                      # operations domain
    ├── users/
    ├── expenses/
    ├── reports/
    └── settings/
```

## 3. Action naming conventions

- Endpoint grammar: `package/action`; each segment starts with a letter and
  contains only letters, numbers, hyphens. Flat names only —
  `purchasing/purchase-orders`, never `purchasing/purchase_orders` or
  `purchasing/orders/create`.
- One action per resource; CRUD branches inside the module on `__ow_method`
  (GET/POST/PUT/DELETE). Separate actions only when the operation is a
  distinct workflow (e.g. `sales/sales` checkout vs `sales/returns`).
- Private setup actions live in package `setup` with `public: false`.
- Browser URLs are relative: `/api/my/<package>/<action>` (e.g.
  `/api/my/catalog/products`). Actions never call siblings through any API
  host; a multi-service operation lives in one action with its own bindings.

## 4. Standard response structure

Every module returns exactly this JSON envelope:

```json
{ "success": true,  "data": { ... }, "error": null }
{ "success": false, "data": null,    "error": "human-readable message" }
```

Standard helpers (defined inline in each module — actions cannot import
siblings):

```python
def ok(data=None):
    return {"success": True, "data": data, "error": None}

def fail(message):
    return {"success": False, "data": None, "error": message}
```

List endpoints return `data: {"items": [...], "total": n, "page": p,
"page_size": s}`. The frontend normalizes wrapped payloads
(`raw.body ?? raw`) before reading fields.

## 5. HTTP status codes

The generated wrapper controls status, not the module:

| Situation | Status | Body |
|---|---|---|
| Normal return (success or application error) | 200 | the `success/data/error` envelope |
| Uncaught exception | 500 | `{"body": {"error": "..."}, "statusCode": 500}` |

Therefore: **expected** failures (validation, not-found, conflict,
insufficient stock) are caught and returned as `success: false` with HTTP
200. **Unexpected** errors are allowed to propagate so the wrapper reports
500 and the traceback lands in the action logs. Never fake HTTP statuses
inside the module body.

## 6. Parameter validation

Validate at the module boundary, before any SQL:

```python
def request_data(args):
    """Merge query params, JSON body (dict or string), top-level wins."""
    data = dict(args) if isinstance(args, dict) else {}
    body = data.get("body")
    if isinstance(body, str):
        try: body = json.loads(body)
        except Exception: body = {}
    merged = dict(body) if isinstance(body, dict) else {}
    ignored = {"body", "POSTGRES_URL", "__ow_method", "__ow_headers", "__ow_path"}
    merged.update({k: v for k, v in data.items() if k not in ignored})
    return merged

def require(data, *fields):
    missing = [f for f in fields if data.get(f) in (None, "")]
    if missing:
        raise ValidationError("missing required field(s): " + ", ".join(missing))

def to_money(value, field):   # NUMERIC(12,2), >= 0
def to_qty(value, field):     # NUMERIC(12,3), > 0
def to_int(value, field):     # ids, page numbers
```

Rules: never trust client types; coerce explicitly; reject unknown enum
values (status, payment method, movement type) against the DB CHECK lists;
cap `page_size` (default 25, max 200). Item-route ids come from the
`__ow_path` suffix **and** body fallback (`id`, `<resource>_id`).

## 7. PostgreSQL connection management (serverless-compatible)

- The generated wrapper opens `ctx.POSTGRESQL` (psycopg 3) per invocation
  from the platform-provided `POSTGRES_URL`. Treat it as **request-scoped**:
  never store it in a module global, never open a second connection, never
  reconnect from `POSTGRES_URL` inside module code.
- No pooling, no persistent state, no background threads — each invocation
  is independent and short-lived.
- Connection strings, hosts, users and schemas are never hardcoded or
  returned by any action.

## 8. Transaction handling

Every write path uses one explicit transaction:

```python
try:
    with conn.transaction():          # psycopg3 atomic block
        with conn.cursor() as cur:
            ...                       # parameterized statements only
            # row locks for stock: SELECT ... FOR UPDATE
except ValidationError as e:
    return fail(str(e))               # rollback happens automatically
```

- Multi-table flows (checkout, goods receiving, return approval,
  adjustments) complete fully or not at all.
- Lock ordering for stock operations: lock inventory rows ordered by
  `product_id` to avoid deadlocks.
- Sequences (`nextval`) are intentionally outside rollback concerns —
  document-number gaps are accepted by design.
- Every write commits before returning; no deferred commits.

## 9. Error handling

Three layers:

1. `ValidationError` (module-local exception) → `fail(message)`, HTTP 200.
2. Known DB conditions → mapped to messages: unique violation
   (`23505`) → "already exists" (SKU/barcode conflicts), foreign-key
   violation (`23503`) → "referenced record not found", `NoDataFound` →
   "not found".
3. Anything else propagates → wrapper returns 500 and logs the traceback.
   Inspect with `ops logs --last` before changing strategy.

Never swallow exceptions silently; never return stack traces to the client.

## 10. Logging

Actions log to stdout (captured by OpenWhisk, readable via
`ops logs --last`). One structured line per significant event:

```python
def log(action, msg, **fields):
    print(json.dumps({"action": action, "msg": msg, **fields}, default=str))
```

Log: document creation (number + id), stock movements (product, qty,
reference), auth-relevant events, and validation rejections. Do not log
request bodies containing personal data beyond what support needs, and never
log credentials or connection strings.

## 11. Environment variables

- `POSTGRES_URL` — injected by the generated wrapper only; read by the
  wrapper, never by module code.
- Application `.env` / `.env.production` are immutable agent boundaries:
  never read, create or edit them. If a value is missing, report the name
  and stop that path.
- `OPS_USER`, `OPS_PASSWORD`, `OPS_APIHOST`, `OPS_REPO`, `OPS_SKILLS` are
  Trustant orchestration variables — never bound into actions, never passed
  to secret tools, never read by module code.

## 12. Secret management

- Secrets (if ever needed) are added exclusively with the
  `action_add_secret` MCP tool, which binds them into the generated wrapper;
  module code reads them only through the generated `ctx`/parameter
  mechanism, never from `.env` or `~/.ops/config.json`.
- The current schema needs no application secrets: the database is the only
  service, wired by `action_add_postgresql`.
- Redis (optional, auth stage) will be wired with `auth_setup` /
  `action_add_redis`; session keys always built from `ctx.REDIS_PREFIX`.

## 13. Parameterized SQL (mandatory)

- Every value goes through `%s` placeholders:
  `cur.execute("SELECT ... WHERE sku = %s", (sku,))`.
- Never interpolate request values into SQL strings.
- The only allowed dynamic SQL fragments are **whitelisted identifiers**
  (sort column/direction), validated against a fixed set:

```python
SORTABLE = {"name", "sku", "sale_price", "created_at"}
order_col = params.get("sort_by", "name")
if order_col not in SORTABLE:
    order_col = "name"
direction = "DESC" if params.get("order_dir") == "desc" else "ASC"
cur.execute(f"... ORDER BY {order_col} {direction} ...")  # whitelisted only
```

- Table names in internal loops (e.g. count summaries) must be literal
  constants defined in code, never request input.

## 14. Reference implementation

`packages/catalog/products/products.py` is the canonical example of every
convention above (CRUD, validation, transactions, soft delete, audit log,
logging, envelope responses). New actions copy its structure.