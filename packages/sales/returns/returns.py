"""sales/returns - sales return lifecycle.

Conventions (docs/BACKEND.md):
- standard envelope {"success", "data", "error"}
- boundary validation, parameterized SQL only
- one explicit transaction per write; inventory rows locked FOR UPDATE in
  product_id order (same lock ordering as sales/sales) to avoid deadlocks
- JSON-safe serialization (Decimal/datetime -> JSON-native)

Flow:
- POST records a return request against a completed sale: items reference
  sale_items, quantities are capped at the un-returned remainder, the refund
  total is computed from the actual sold unit prices. Status starts pending.
- PUT action=approve moves pending -> approved and (when restock is on)
  restores stock with 'return' inventory movements.
- PUT action=reject moves pending -> rejected without touching stock.
- PUT action=complete moves approved -> completed (refund paid out).
- GET lists/reads returns with sale, customer and item details.

sales/sales refuses to cancel a sale that has return records, so the two
modules stay consistent.
"""

import json
from datetime import date, datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

ACTION = "sales/returns"
RETURN_STATUSES = {"pending", "approved", "completed", "rejected"}
RETURN_SORTABLE = {"return_date", "occurred_at", "id", "number", "refund_total"}
CENT = Decimal("0.01")


def serialize(value):
    """Recursively convert DB types to JSON-native types."""
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, dict):
        return {k: serialize(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [serialize(v) for v in value]
    return value


def ok(data=None):
    return {"success": True, "data": serialize(data), "error": None}


def fail(message):
    return {"success": False, "data": None, "error": message}


class ValidationError(Exception):
    """Expected, client-fixable problem -> success:false with HTTP 200."""


def request_data(args):
    data = dict(args) if isinstance(args, dict) else {}
    body = data.get("body")
    if isinstance(body, str):
        try:
            body = json.loads(body)
        except Exception:
            body = {}
    merged = dict(body) if isinstance(body, dict) else {}
    ignored = {"body", "POSTGRES_URL", "__ow_method", "__ow_headers", "__ow_path"}
    merged.update({k: v for k, v in data.items() if k not in ignored})
    return merged


def request_method(args):
    return (args.get("__ow_method") or args.get("method") or "GET").upper()


def request_route_id(args, data):
    """Contract route-id helper: numeric return id from path suffix or body."""
    raw_path = str(args.get("__ow_path") or args.get("path") or "").strip("/")
    parts = [p for p in raw_path.split("/") if p]
    parts = [p for p in parts if p not in ("api", "my", "sales", "returns")]
    for p in parts:
        if p.isdigit():
            return p
    for key in ("id", "return_id"):
        value = data.get(key)
        if value not in (None, "") and str(value).isdigit():
            return str(value)
    return ""


def require(data, *fields):
    missing = [f for f in fields if data.get(f) in (None, "")]
    if missing:
        raise ValidationError("missing required field(s): " + ", ".join(missing))


def to_int(value, field):
    try:
        return int(value)
    except (TypeError, ValueError):
        raise ValidationError(f"{field} must be an integer")


def to_qty(value, field):
    try:
        d = Decimal(str(value))
    except InvalidOperation:
        raise ValidationError(f"{field} must be a number")
    if d <= 0:
        raise ValidationError(f"{field} must be > 0")
    if d > Decimal("999999"):
        raise ValidationError(f"{field} must be <= 999999")
    return d


def money_round(d):
    return d.quantize(CENT, rounding=ROUND_HALF_UP)


def log(msg, **fields):
    print(json.dumps({"action": ACTION, "msg": msg, **fields}, default=str))


def db_error_message(e):
    code = getattr(e, "sqlstate", None)
    if code == "23505":
        return "record already exists (unique constraint violation)"
    if code == "23503":
        return "referenced record not found (foreign key violation)"
    if code == "23514":
        return "value violates a check constraint"
    return f"database error: {type(e).__name__}"


def audit(cur, user_id, action, entity_id, details):
    cur.execute(
        "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) "
        "VALUES (%s, %s, 'sale_return', %s, %s)",
        (user_id, action, entity_id, json.dumps(details, default=str)),
    )


# ---------------------------------------------------------------------------
# reads

RETURN_COLUMNS = """
    r.id, r.number, r.occurred_at, r.return_date, r.reason, r.restock,
    r.status, r.refund_total,
    s.id AS sale_id, s.number AS sale_number, s.status AS sale_status,
    c.id AS customer_id, c.name AS customer,
    w.id AS warehouse_id, w.name AS warehouse,
    u.full_name AS user,
    (SELECT count(*) FROM return_items ri WHERE ri.return_id = r.id) AS item_count
"""

RETURN_FROM = """
    FROM sale_returns r
    JOIN sales s ON s.id = r.sale_id
    LEFT JOIN customers c ON c.id = r.customer_id
    JOIN warehouses w ON w.id = r.warehouse_id
    LEFT JOIN users u ON u.id = r.user_id
"""

RETURN_KEYS = [
    "id", "number", "occurred_at", "return_date", "reason", "restock",
    "status", "refund_total", "sale_id", "sale_number", "sale_status",
    "customer_id", "customer", "warehouse_id", "warehouse", "user",
    "item_count",
]


def list_returns(cur, params):
    q = (params.get("q") or "").strip()
    status = (params.get("status") or "").strip().lower()
    sale_id = params.get("sale_id")

    where, values = [], []
    if q:
        where.append(
            "(r.number ILIKE %s OR s.number ILIKE %s OR c.name ILIKE %s)")
        like = f"%{q}%"
        values += [like, like, like]
    if status and status != "all":
        if status not in RETURN_STATUSES:
            raise ValidationError(
                "status must be one of pending, approved, completed, rejected, all")
        where.append("r.status = %s")
        values.append(status)
    if sale_id not in (None, ""):
        where.append("r.sale_id = %s")
        values.append(to_int(sale_id, "sale_id"))

    order_col = params.get("sort_by", "occurred_at")
    if order_col not in RETURN_SORTABLE:
        order_col = "occurred_at"
    direction = "ASC" if params.get("sort_dir") == "asc" else "DESC"

    page = max(1, to_int(params.get("page", 1), "page"))
    page_size = to_int(params.get("page_size", 25), "page_size")
    page_size = min(max(1, page_size), 200)

    where_sql = (" AND ".join(where)) if where else "TRUE"
    cur.execute(f"SELECT count(*) {RETURN_FROM} WHERE {where_sql}", values)
    total = cur.fetchone()[0]

    cur.execute(
        f"SELECT {RETURN_COLUMNS} {RETURN_FROM} WHERE {where_sql} "
        f"ORDER BY {order_col} {direction}, r.id {direction} "
        f"LIMIT %s OFFSET %s",
        values + [page_size, (page - 1) * page_size],
    )
    items = [dict(zip(RETURN_KEYS, row)) for row in cur.fetchall()]
    return {"items": items, "total": total, "page": page, "page_size": page_size}


def get_return_detail(cur, return_id):
    cur.execute(f"SELECT {RETURN_COLUMNS} {RETURN_FROM} WHERE r.id = %s", (return_id,))
    row = cur.fetchone()
    if not row:
        raise ValidationError("return not found")
    sale = dict(zip(RETURN_KEYS, row))

    cur.execute(
        "SELECT ri.id, ri.sale_item_id, ri.product_id, ri.variant_id, "
        "ri.qty, ri.unit_price, ri.line_total, p.name AS product_name, "
        "si.sku, si.product_name AS sold_name, u.code AS unit "
        "FROM return_items ri "
        "JOIN products p ON p.id = ri.product_id "
        "JOIN units_of_measure u ON u.id = p.unit_id "
        "JOIN sale_items si ON si.id = ri.sale_item_id "
        "WHERE ri.return_id = %s ORDER BY ri.id",
        (return_id,),
    )
    sale["items"] = [
        dict(zip(("id", "sale_item_id", "product_id", "variant_id", "qty",
                  "unit_price", "line_total", "product_name", "sku",
                  "sold_name", "unit"), row))
        for row in cur.fetchall()
    ]
    return sale


# ---------------------------------------------------------------------------
# create (record a return against a sale)

def parse_items(cur, sale_id, items_raw):
    """Validate return lines and compute refund totals.

    Quantities are capped at the sold quantity minus what non-rejected
    returns have already claimed for the same sale item.
    """
    if not isinstance(items_raw, list) or not items_raw:
        raise ValidationError("items must be a non-empty list")
    if len(items_raw) > 100:
        raise ValidationError("too many return lines (max 100)")

    cur.execute(
        "SELECT si.id, si.qty FROM sale_items si WHERE si.sale_id = %s",
        (sale_id,),
    )
    sold = {row[0]: Decimal(row[1]) for row in cur.fetchall()}
    if not sold:
        raise ValidationError("sale has no items to return")

    cur.execute(
        "SELECT ri.sale_item_id, SUM(ri.qty) FROM return_items ri "
        "JOIN sale_returns r ON r.id = ri.return_id "
        "WHERE r.sale_id = %s AND r.status <> 'rejected' "
        "GROUP BY ri.sale_item_id",
        (sale_id,),
    )
    already = {row[0]: Decimal(row[1]) for row in cur.fetchall()}

    lines, seen = [], set()
    for i, raw in enumerate(items_raw):
        if not isinstance(raw, dict):
            raise ValidationError(f"items[{i + 1}] must be an object")
        field = f"items[{i + 1}]"
        sale_item_id = to_int(raw.get("sale_item_id"), f"{field}.sale_item_id")
        if sale_item_id not in sold:
            raise ValidationError(f"{field}: sale item does not belong to this sale")
        if sale_item_id in seen:
            raise ValidationError(f"{field}: duplicate sale item line")
        seen.add(sale_item_id)

        qty = to_qty(raw.get("qty", 1), f"{field}.qty")
        remaining = sold[sale_item_id] - already.get(sale_item_id, Decimal("0"))
        if qty > remaining:
            raise ValidationError(
                f"{field}: return qty ({qty}) exceeds the un-returned "
                f"quantity ({remaining})")

        cur.execute(
            "SELECT product_id, variant_id, unit_price FROM sale_items "
            "WHERE id = %s", (sale_item_id,),
        )
        product_id, variant_id, unit_price = cur.fetchone()
        lines.append({
            "sale_item_id": sale_item_id,
            "product_id": product_id,
            "variant_id": variant_id,
            "qty": qty,
            "unit_price": money_round(unit_price),
            "line_total": money_round(qty * unit_price),
        })
    return lines


def create_return(cur, data, user_id):
    require(data, "sale_id", "reason")
    sale_id = to_int(data.get("sale_id"), "sale_id")

    cur.execute(
        "SELECT id, number, status, warehouse_id, customer_id FROM sales "
        "WHERE id = %s", (sale_id,),
    )
    row = cur.fetchone()
    if not row:
        raise ValidationError("sale not found")
    _, sale_number, sale_status, warehouse_id, customer_id = row
    if sale_status == "cancelled":
        raise ValidationError("cannot return items from a cancelled sale")
    if sale_status != "completed":
        raise ValidationError(
            f"only completed sales can be returned (sale is {sale_status})")

    reason = str(data.get("reason", "")).strip()
    if not reason:
        raise ValidationError("reason is required")
    if len(reason) > 500:
        reason = reason[:500]
    restock = data.get("restock")
    restock = True if restock in (None, "") else bool(restock)

    lines = parse_items(cur, sale_id, data.get("items"))
    refund_total = money_round(
        sum((l["line_total"] for l in lines), Decimal("0")))

    cur.execute("SELECT nextval('seq_return')")
    seq = cur.fetchone()[0]
    cur.execute("SELECT to_char(now(), 'YYMMDD')")
    day = cur.fetchone()[0]
    number = f"RET-{day}-{int(seq):05d}"

    cur.execute(
        "INSERT INTO sale_returns (number, sale_id, customer_id, warehouse_id, "
        "reason, restock, status, refund_total, user_id) "
        "VALUES (%s, %s, %s, %s, %s, %s, 'pending', %s, %s) RETURNING id",
        (number, sale_id, customer_id, warehouse_id, reason, restock,
         refund_total, user_id),
    )
    return_id = cur.fetchone()[0]

    for line in lines:
        cur.execute(
            "INSERT INTO return_items (return_id, sale_item_id, product_id, "
            "variant_id, qty, unit_price, line_total) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s)",
            (return_id, line["sale_item_id"], line["product_id"],
             line["variant_id"], line["qty"], line["unit_price"],
             line["line_total"]),
        )

    audit(cur, user_id, "return.create", return_id, {
        "number": number, "sale": sale_number, "lines": len(lines),
        "refund_total": str(refund_total), "restock": restock,
    })
    log("return created", id=return_id, number=number, sale=sale_number,
        refund=str(refund_total))
    return return_id


# ---------------------------------------------------------------------------
# transitions

def load_return_for_transition(cur, return_id):
    cur.execute(
        "SELECT id, number, status, sale_id, warehouse_id, restock "
        "FROM sale_returns WHERE id = %s",
        (return_id,),
    )
    row = cur.fetchone()
    if not row:
        raise ValidationError("return not found")
    return {"id": row[0], "number": row[1], "status": row[2],
            "sale_id": row[3], "warehouse_id": row[4], "restock": row[5]}


def restock_inventory(cur, ret, user_id):
    """Restore returned stock, mirroring sales/sales lock ordering."""
    cur.execute(
        "SELECT product_id, variant_id, qty FROM return_items "
        "WHERE return_id = %s ORDER BY product_id",
        (ret["id"],),
    )
    items = cur.fetchall()
    for (product_id, variant_id, qty) in items:
        if variant_id is None:
            cur.execute(
                "SELECT id, qty_on_hand FROM inventory "
                "WHERE warehouse_id = %s AND product_id = %s "
                "AND variant_id IS NULL FOR UPDATE",
                (ret["warehouse_id"], product_id),
            )
        else:
            cur.execute(
                "SELECT id, qty_on_hand FROM inventory "
                "WHERE warehouse_id = %s AND product_id = %s "
                "AND variant_id = %s FOR UPDATE",
                (ret["warehouse_id"], product_id, variant_id),
            )
        irow = cur.fetchone()
        if irow:
            new_qty = irow[1] + qty
            cur.execute(
                "UPDATE inventory SET qty_on_hand = %s, updated_at = now() "
                "WHERE id = %s",
                (new_qty, irow[0]),
            )
            qty_after = new_qty
        else:
            cur.execute(
                "INSERT INTO inventory (warehouse_id, product_id, variant_id, "
                "qty_on_hand) VALUES (%s, %s, %s, %s) "
                "RETURNING id, qty_on_hand",
                (ret["warehouse_id"], product_id, variant_id, qty),
            )
            irow2 = cur.fetchone()
            qty_after = irow2[1]
        cur.execute(
            "INSERT INTO inventory_movements (warehouse_id, product_id, "
            "variant_id, movement_type, qty_change, qty_after, reference_type, "
            "reference_id, reference_note, user_id) "
            "VALUES (%s, %s, %s, 'return', %s, %s, 'sale_return', %s, %s, %s)",
            (ret["warehouse_id"], product_id, variant_id, qty, qty_after,
             ret["id"], f"return {ret['number']}", user_id),
        )


def transition_return(cur, return_id, data, user_id):
    action = str(data.get("action") or "").strip().lower()
    ret = load_return_for_transition(cur, return_id)

    if action == "approve":
        if ret["status"] != "pending":
            raise ValidationError(
                f"return is {ret['status']}; only pending returns can be approved")
        if ret["restock"]:
            restock_inventory(cur, ret, user_id)
        cur.execute(
            "UPDATE sale_returns SET status = 'approved', updated_at = now() "
            "WHERE id = %s",
            (return_id,),
        )
        audit(cur, user_id, "return.approve", return_id,
              {"number": ret["number"], "restocked": ret["restock"]})
        log("return approved", id=return_id, number=ret["number"],
            restocked=ret["restock"])
    elif action == "reject":
        if ret["status"] != "pending":
            raise ValidationError(
                f"return is {ret['status']}; only pending returns can be rejected")
        reason = data.get("reason")
        reason = str(reason)[:500].strip() if reason not in (None, "") else None
        cur.execute(
            "UPDATE sale_returns SET status = 'rejected', updated_at = now() "
            "WHERE id = %s",
            (return_id,),
        )
        audit(cur, user_id, "return.reject", return_id,
              {"number": ret["number"], "reason": reason})
        log("return rejected", id=return_id, number=ret["number"], reason=reason)
    elif action == "complete":
        if ret["status"] != "approved":
            raise ValidationError(
                f"return is {ret['status']}; only approved returns can be completed")
        cur.execute(
            "UPDATE sale_returns SET status = 'completed', updated_at = now() "
            "WHERE id = %s",
            (return_id,),
        )
        audit(cur, user_id, "return.complete", return_id,
              {"number": ret["number"]})
        log("return completed", id=return_id, number=ret["number"])
    else:
        raise ValidationError(
            "action must be one of approve, reject, complete")


# ---------------------------------------------------------------------------
# entry point

def main(args, ctx=None):
    if not ctx or not hasattr(ctx, "POSTGRESQL"):
        return fail("Database not configured")

    conn = ctx.POSTGRESQL
    data = request_data(args)
    method = request_method(args)
    user_id = data.get("user_id")
    try:
        if user_id not in (None, ""):
            user_id = to_int(user_id, "user_id")

        if method == "GET":
            with conn.cursor() as cur:
                route_id = request_route_id(args, data)
                if route_id:
                    return ok(get_return_detail(cur, to_int(route_id, "id")))
                return ok(list_returns(cur, data))

        if method == "POST":
            with conn.transaction():
                with conn.cursor() as cur:
                    return_id = create_return(cur, data, user_id)
                    return ok(get_return_detail(cur, return_id))

        if method in ("PUT", "PATCH"):
            route_id = request_route_id(args, data)
            if not route_id.isdigit():
                raise ValidationError("return id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    transition_return(cur, to_int(route_id, "id"), data, user_id)
                    return ok(get_return_detail(cur, to_int(route_id, "id")))

        return fail(f"method not allowed: {method}")
    except ValidationError as e:
        log("validation rejected", error=str(e))
        return fail(str(e))
    except Exception as e:
        message = db_error_message(e)
        if message.startswith("database error"):
            raise
        log("request failed", error=message)
        return fail(message)
