"""sales/sales - point-of-sale checkout, sale history, detail, receipt, cancel.

Conventions (docs/BACKEND.md):
- standard envelope {"success", "data", "error"}
- boundary validation, parameterized SQL only
- one explicit transaction per write; stock rows locked FOR UPDATE ordered by
  product_id to avoid deadlocks
- JSON-safe serialization (Decimal/datetime -> JSON-native)

POS rules (task #12):
- server-authoritative pricing: unit prices default to the catalog/variant
  price; overrides are validated against min_sale_price
- quantities validated (> 0, precision within the sales unit decimals)
- unit selection validated against the product's sales unit (no conversion
  factors exist in the schema, so a mismatched unit is rejected)
- line and sale-level discounts are absolute amounts; sale discount is
  allocated across lines pro-rata for tax computation
- VAT computed per line from the product/override tax_rate (0..100)
- payments: cash / card / transfer / other (configurable via `reference`);
  split payments supported; the sum must match the sale total exactly
- anonymous (walk-in) sales allowed: customer_id is optional
- duplicate submissions prevented with an optional client-generated
  `idempotency_key` (unique partial index added by setup/database)
- inventory: stock is checked and decremented atomically with the sale;
  cancelling a completed sale restores stock via compensating movements
"""

import json
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

ACTION = "sales/sales"
PAYMENT_METHODS = {"cash", "card", "transfer", "other"}
SALE_SORTABLE = {"sale_date", "occurred_at", "total", "id", "number"}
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


def parse_route(args, data):
    """Return (sale_id, sub) where sub is None or 'receipt'.

    Accepts path suffixes such as '5', '5/receipt', 'sales/sales/5/receipt'
    plus body fallbacks (id / sale_id, action='receipt').
    """
    raw_path = str(args.get("__ow_path") or args.get("path") or "").strip("/")
    parts = [p for p in raw_path.split("/") if p]
    parts = [p for p in parts if p not in ("api", "my", "sales")]
    sub = None
    if parts and parts[-1] == "receipt":
        sub = "receipt"
        parts = parts[:-1]
    sale_id = None
    for p in parts:
        if p.isdigit():
            sale_id = int(p)
            break
    if sale_id is None:
        for key in ("id", "sale_id"):
            value = data.get(key)
            if value not in (None, "") and str(value).isdigit():
                sale_id = int(value)
                break
    if sub is None and sale_id is not None and data.get("action") == "receipt":
        sub = "receipt"
    return sale_id, sub


def request_route_id(args, data):
    """Contract route-id helper: numeric sale id from the path suffix or body."""
    sale_id, _ = parse_route(args, data)
    return str(sale_id) if sale_id is not None else ""


def require(data, *fields):
    missing = [f for f in fields if data.get(f) in (None, "")]
    if missing:
        raise ValidationError("missing required field(s): " + ", ".join(missing))


def to_int(value, field):
    try:
        return int(value)
    except (TypeError, ValueError):
        raise ValidationError(f"{field} must be an integer")


def to_money(value, field, minimum=Decimal("0")):
    try:
        d = Decimal(str(value))
    except InvalidOperation:
        raise ValidationError(f"{field} must be a number")
    if d < minimum:
        raise ValidationError(f"{field} must be >= {minimum}")
    return d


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


def parse_sale_time(data):
    """Optional recording time for a sale (back-office backdating).

    Accepts an ISO datetime (`occurred_at`) or an ISO date (`sale_date`, the
    current time-of-day is then used). Defaults to now. Future timestamps are
    rejected so the register cannot sell into the future.
    """
    now = datetime.now(timezone.utc)
    raw = data.get("occurred_at") or data.get("sale_date")
    if raw in (None, ""):
        return now
    value = str(raw).strip()
    parsed = None
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        try:
            parsed = datetime.fromisoformat(
                f"{value}T{now.strftime('%H:%M:%S')}")
        except ValueError:
            pass
    if parsed is None:
        raise ValidationError(
            "occurred_at / sale_date must be an ISO date or datetime")
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    if parsed > now + timedelta(minutes=5):
        raise ValidationError("occurred_at cannot be in the future")
    return parsed


def qty_decimals_ok(qty, decimals):
    """True when qty fits the unit's decimal precision (10.0 is valid for
    0-decimal units; 1.2345 is not valid for 3-decimal units)."""
    try:
        return qty == qty.quantize(Decimal(1).scaleb(-decimals))
    except InvalidOperation:
        return False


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
        "VALUES (%s, %s, 'sale', %s, %s)",
        (user_id, action, entity_id, json.dumps(details, default=str)),
    )


# ---------------------------------------------------------------------------
# resolution helpers

def resolve_warehouse(cur, value):
    if value in (None, ""):
        cur.execute(
            "SELECT id FROM warehouses WHERE is_default = TRUE AND is_active "
            "AND deleted_at IS NULL ORDER BY id LIMIT 1"
        )
        row = cur.fetchone()
        if not row:
            raise ValidationError("no default warehouse configured")
        return row[0]
    if str(value).isdigit():
        cur.execute(
            "SELECT id FROM warehouses WHERE id = %s AND is_active "
            "AND deleted_at IS NULL",
            (int(value),),
        )
    else:
        cur.execute(
            "SELECT id FROM warehouses WHERE code = %s AND is_active "
            "AND deleted_at IS NULL",
            (str(value),),
        )
    row = cur.fetchone()
    if not row:
        raise ValidationError(f"warehouse not found: {value}")
    return row[0]


def resolve_customer(cur, value):
    """Optional customer association; empty means an anonymous walk-in sale."""
    if value in (None, "", 0, "0"):
        return None
    cid = to_int(value, "customer_id")
    cur.execute(
        "SELECT id FROM customers WHERE id = %s AND is_active = TRUE "
        "AND deleted_at IS NULL",
        (cid,),
    )
    if not cur.fetchone():
        raise ValidationError(f"customer not found or inactive: {value}")
    return cid


# ---------------------------------------------------------------------------
# checkout

def parse_lines(cur, items_raw):
    """Validate every line and compute server-authoritative amounts."""
    lines = []
    for i, raw in enumerate(items_raw):
        if not isinstance(raw, dict):
            raise ValidationError(f"items[{i + 1}] must be an object")
        field = f"items[{i + 1}]"
        if raw.get("product_id") in (None, ""):
            raise ValidationError(f"{field}: product_id is required")
        product_id = to_int(raw["product_id"], f"{field}.product_id")

        cur.execute(
            "SELECT p.id, p.sku, p.name, p.sale_price, p.min_sale_price, "
            "p.tax_rate, u.code, u.decimals "
            "FROM products p JOIN units_of_measure u ON u.id = p.unit_id "
            "WHERE p.id = %s AND p.deleted_at IS NULL AND p.is_active",
            (product_id,),
        )
        prow = cur.fetchone()
        if not prow:
            raise ValidationError(f"{field}: product not found or inactive")
        sku, name = prow[1], prow[2]
        unit_price = prow[3]
        min_sale_price = prow[4]
        tax_rate = prow[5]
        unit_code, unit_decimals = prow[6], prow[7]

        variant_id = None
        if raw.get("variant_id") not in (None, ""):
            variant_id = to_int(raw["variant_id"], f"{field}.variant_id")
            cur.execute(
                "SELECT sale_price FROM product_variants WHERE id = %s "
                "AND product_id = %s AND is_active = TRUE AND deleted_at IS NULL",
                (variant_id, product_id),
            )
            vrow = cur.fetchone()
            if not vrow:
                raise ValidationError(
                    f"{field}: variant not found for this product")
            if vrow[0] is not None:
                unit_price = vrow[0]

        # Unit selection: only the product's own sales unit is sellable,
        # because the schema defines no unit conversion factors.
        if raw.get("unit") not in (None, ""):
            requested = str(raw["unit"]).strip()
            cur.execute(
                "SELECT code FROM units_of_measure WHERE code = %s "
                "AND is_active = TRUE AND deleted_at IS NULL",
                (requested,),
            )
            if not cur.fetchone():
                raise ValidationError(f"{field}: unknown unit '{requested}'")
            if requested != unit_code:
                raise ValidationError(
                    f"{field}: unit '{requested}' is not the sales unit of "
                    f"'{name}' ('{unit_code}'); no conversion is defined")

        qty = to_qty(raw.get("qty", 1), f"{field}.qty")
        if not qty_decimals_ok(qty, unit_decimals):
            raise ValidationError(
                f"{field}: qty may have at most {unit_decimals} decimal place(s) "
                f"for unit '{unit_code}'")

        if raw.get("unit_price") not in (None, ""):
            unit_price = to_money(raw["unit_price"], f"{field}.unit_price")
        if min_sale_price > 0 and unit_price < min_sale_price:
            raise ValidationError(
                f"{field}: unit_price ({unit_price}) is below the minimum sale "
                f"price of '{name}' ({min_sale_price})")

        if raw.get("tax_rate") not in (None, ""):
            tax_rate = to_money(raw["tax_rate"], f"{field}.tax_rate")
            if tax_rate > 100:
                raise ValidationError(f"{field}: tax_rate must be <= 100")

        discount = to_money(raw.get("discount", 0), f"{field}.discount")
        gross = money_round(qty * unit_price)
        if discount > gross:
            raise ValidationError(
                f"{field}: discount ({discount}) exceeds the line gross ({gross})")

        lines.append({
            "product_id": product_id,
            "variant_id": variant_id,
            "product_name": name,
            "sku": sku,
            "qty": qty,
            "unit_price": money_round(unit_price),
            "discount": discount,
            "tax_rate": tax_rate,
            "gross": gross,
            "line_net": gross - discount,
        })
    return lines


def parse_payments(cur, data, total):
    payments_raw = data.get("payments")
    if payments_raw in (None, ""):
        single = data.get("payment")
        payments_raw = [single] if isinstance(single, dict) else None
    if not isinstance(payments_raw, list) or not payments_raw:
        raise ValidationError(
            "payments must be a non-empty list (or a single `payment` object)")
    if len(payments_raw) > 20:
        raise ValidationError("too many payments (max 20)")

    payments = []
    pay_sum = Decimal("0")
    for i, praw in enumerate(payments_raw):
        if not isinstance(praw, dict):
            raise ValidationError(f"payments[{i + 1}] must be an object")
        method = str(praw.get("method", "")).strip().lower()
        if method not in PAYMENT_METHODS:
            raise ValidationError(
                "payments[{0}]: method must be one of {1}".format(
                    i + 1, ", ".join(sorted(PAYMENT_METHODS))))
        reference = praw.get("reference") or praw.get("label")
        if method == "other" and not (reference and str(reference).strip()):
            raise ValidationError(
                f"payments[{i + 1}]: method 'other' requires a reference/label "
                "naming the payment method")
        amount = money_round(to_money(
            praw.get("amount"), f"payments[{i + 1}].amount",
            minimum=Decimal("0.01")))
        payments.append({
            "method": method,
            "amount": amount,
            "reference": str(reference)[:120].strip() if reference else None,
        })
        pay_sum += amount
    if pay_sum != total:
        raise ValidationError(
            f"payments total ({pay_sum}) does not match the sale total ({total})")
    return payments


def check_stock(cur, warehouse_id, lines):
    """Lock and validate inventory rows (ordered by product_id).

    Returns a list of (inventory_id, product_id, variant_id, qty, qty_after).
    """
    needs = {}
    for line in lines:
        key = (line["product_id"], line["variant_id"])
        needs[key] = needs.get(key, Decimal("0")) + line["qty"]

    movements = []
    for (product_id, variant_id), qty in sorted(
            needs.items(), key=lambda kv: (kv[0][0], kv[0][1] or 0)):
        if variant_id is None:
            cur.execute(
                "SELECT id, qty_on_hand, qty_reserved FROM inventory "
                "WHERE warehouse_id = %s AND product_id = %s "
                "AND variant_id IS NULL FOR UPDATE",
                (warehouse_id, product_id),
            )
        else:
            cur.execute(
                "SELECT id, qty_on_hand, qty_reserved FROM inventory "
                "WHERE warehouse_id = %s AND product_id = %s AND variant_id = %s "
                "FOR UPDATE",
                (warehouse_id, product_id, variant_id),
            )
        irow = cur.fetchone()
        available = (irow[1] - irow[2]) if irow else Decimal("0")
        if available < qty:
            raise ValidationError(
                f"insufficient stock for product {product_id}: "
                f"available {available}, requested {qty}")
        movements.append((irow[0] if irow else None, product_id, variant_id,
                          qty, (irow[1] - qty) if irow else None))
    return movements


def create_sale(cur, data, user_id):
    items_raw = data.get("items")
    if not isinstance(items_raw, list) or not items_raw:
        raise ValidationError("items must be a non-empty list")
    if len(items_raw) > 100:
        raise ValidationError("too many sale lines (max 100)")

    warehouse_id = resolve_warehouse(
        cur, data.get("warehouse_id") or data.get("warehouse"))
    customer_id = resolve_customer(cur, data.get("customer_id"))

    idem = data.get("idempotency_key")
    if idem not in (None, ""):
        idem = str(idem)[:128]
        cur.execute("SELECT id FROM sales WHERE idempotency_key = %s", (idem,))
        row = cur.fetchone()
        if row:
            log("duplicate submission ignored", sale_id=row[0])
            return row[0], True

    lines = parse_lines(cur, items_raw)

    sale_discount = to_money(
        data.get("sale_discount", data.get("discount", 0)), "sale_discount")
    subtotal = money_round(sum((l["gross"] for l in lines), Decimal("0")))
    if sale_discount > subtotal:
        raise ValidationError(
            f"sale_discount ({sale_discount}) exceeds the subtotal ({subtotal})")

    # VAT: allocate the sale-level discount pro-rata across lines, then tax
    # each line at its own rate.
    sum_line_net = sum((l["line_net"] for l in lines), Decimal("0"))
    tax_total = Decimal("0")
    for line in lines:
        share = (sale_discount * line["line_net"] / sum_line_net
                 if sum_line_net > 0 else Decimal("0"))
        taxable = line["line_net"] - share
        tax_total += money_round(taxable * line["tax_rate"] / 100)
    tax_total = money_round(tax_total)
    total = money_round(subtotal - sale_discount + tax_total)

    payments = parse_payments(cur, data, total)
    movements = check_stock(cur, warehouse_id, lines)

    notes = data.get("notes")
    notes = str(notes)[:2000] if notes not in (None, "") else None

    occurred_at = parse_sale_time(data)

    cur.execute("SELECT nextval('seq_sale')")
    seq = cur.fetchone()[0]
    cur.execute("SELECT to_char(now(), 'YYMMDD')")
    day = cur.fetchone()[0]
    number = f"SAL-{day}-{int(seq):05d}"

    cur.execute(
        "INSERT INTO sales (number, customer_id, warehouse_id, user_id, status, "
        "occurred_at, sale_date, subtotal, discount, tax_total, total, notes, "
        "idempotency_key) "
        "VALUES (%s, %s, %s, %s, 'completed', %s, %s, %s, %s, %s, %s, %s, %s) "
        "RETURNING id",
        (number, customer_id, warehouse_id, user_id, occurred_at,
         occurred_at.date(), subtotal, sale_discount, tax_total, total, notes,
         idem),
    )
    sale_id = cur.fetchone()[0]

    for line in lines:
        cur.execute(
            "INSERT INTO sale_items (sale_id, product_id, variant_id, "
            "product_name, sku, qty, unit_price, discount, tax_rate, line_total) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            (sale_id, line["product_id"], line["variant_id"],
             line["product_name"], line["sku"], line["qty"], line["unit_price"],
             line["discount"], line["tax_rate"], line["line_net"]),
        )

    for p in payments:
        cur.execute(
            "INSERT INTO sale_payments (sale_id, method, amount, paid_at, reference) "
            "VALUES (%s, %s, %s, %s, %s)",
            (sale_id, p["method"], p["amount"], occurred_at, p["reference"]),
        )

    for (inv_id, product_id, variant_id, qty, qty_after) in movements:
        # check_stock() guarantees the inventory row exists and has enough
        # available quantity, so inv_id is always set here.
        cur.execute(
            "UPDATE inventory SET qty_on_hand = qty_on_hand - %s, "
            "updated_at = now() WHERE id = %s",
            (qty, inv_id),
        )
        cur.execute(
            "INSERT INTO inventory_movements (warehouse_id, product_id, "
            "variant_id, movement_type, qty_change, qty_after, reference_type, "
            "reference_id, reference_note, user_id, occurred_at) "
            "VALUES (%s, %s, %s, 'sale', %s, %s, 'sale', %s, %s, %s, %s)",
            (warehouse_id, product_id, variant_id, -qty, qty_after,
             sale_id, f"sale {number}", user_id, occurred_at),
        )

    audit(cur, user_id, "sale.create", sale_id, {
        "number": number, "lines": len(lines), "total": str(total),
        "customer_id": customer_id, "payments": len(payments),
    })
    log("sale created", id=sale_id, number=number, total=str(total))
    return sale_id, False


# ---------------------------------------------------------------------------
# cancellation

def cancel_sale(cur, sale_id, data, user_id):
    cur.execute(
        "SELECT id, number, status, warehouse_id FROM sales WHERE id = %s",
        (sale_id,),
    )
    row = cur.fetchone()
    if not row:
        raise ValidationError("sale not found")
    if row[2] in ("cancelled", "refunded"):
        raise ValidationError(f"sale is already {row[2]}")

    cur.execute("SELECT count(*) FROM sale_returns WHERE sale_id = %s", (sale_id,))
    if cur.fetchone()[0] > 0:
        raise ValidationError(
            "sale has return records; process the return instead of cancelling")

    reason = data.get("reason")
    reason = str(reason)[:500].strip() if reason not in (None, "") else None

    # Restore stock in product_id order (same lock ordering as checkout).
    cur.execute(
        "SELECT product_id, variant_id, qty FROM sale_items "
        "WHERE sale_id = %s ORDER BY product_id",
        (sale_id,),
    )
    for (product_id, variant_id, qty) in cur.fetchall():
        if variant_id is None:
            cur.execute(
                "SELECT id, qty_on_hand FROM inventory WHERE warehouse_id = %s "
                "AND product_id = %s AND variant_id IS NULL FOR UPDATE",
                (row[3], product_id),
            )
        else:
            cur.execute(
                "SELECT id, qty_on_hand FROM inventory WHERE warehouse_id = %s "
                "AND product_id = %s AND variant_id = %s FOR UPDATE",
                (row[3], product_id, variant_id),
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
                "qty_on_hand) VALUES (%s, %s, %s, %s) RETURNING id, qty_on_hand",
                (row[3], product_id, variant_id, qty),
            )
            qty_after = cur.fetchone()[1]
        cur.execute(
            "INSERT INTO inventory_movements (warehouse_id, product_id, "
            "variant_id, movement_type, qty_change, qty_after, reference_type, "
            "reference_id, reference_note, user_id) "
            "VALUES (%s, %s, %s, 'adjustment', %s, %s, 'sale_cancel', %s, %s, %s)",
            (row[3], product_id, variant_id, qty, qty_after, sale_id,
             f"sale {row[1]} cancelled", user_id),
        )

    cur.execute(
        "UPDATE sales SET status = 'cancelled', updated_at = now() WHERE id = %s",
        (sale_id,),
    )
    audit(cur, user_id, "sale.cancel", sale_id, {"reason": reason})
    log("sale cancelled", id=sale_id, number=row[1], reason=reason)


# ---------------------------------------------------------------------------
# reads

SALE_COLUMNS = """
    s.id, s.number, s.occurred_at, s.sale_date, s.status,
    c.id AS customer_id, c.name AS customer,
    w.id AS warehouse_id, w.name AS warehouse,
    u.full_name AS user,
    s.subtotal, s.discount, s.tax_total, s.total,
    (SELECT count(*) FROM sale_items si WHERE si.sale_id = s.id) AS item_count,
    (SELECT count(*) FROM sale_payments sp WHERE sp.sale_id = s.id) AS payment_count,
    (SELECT COALESCE(SUM(sp.amount), 0) FROM sale_payments sp
      WHERE sp.sale_id = s.id) AS paid
"""

SALE_FROM = """
    FROM sales s
    LEFT JOIN customers c ON c.id = s.customer_id
    JOIN warehouses w ON w.id = s.warehouse_id
    LEFT JOIN users u ON u.id = s.user_id
"""

SALE_KEYS = [
    "id", "number", "occurred_at", "sale_date", "status", "customer_id",
    "customer", "warehouse_id", "warehouse", "user", "subtotal", "discount",
    "tax_total", "total", "item_count", "payment_count", "paid",
]


def list_sales(cur, params):
    q = (params.get("q") or "").strip()
    status = (params.get("status") or "").strip().lower()
    customer_id = params.get("customer_id")
    date_from = (params.get("date_from") or "").strip()
    date_to = (params.get("date_to") or "").strip()
    payment_method = (params.get("payment_method") or "").strip().lower()

    where, values = [], []
    if q:
        where.append("(s.number ILIKE %s OR c.name ILIKE %s)")
        like = f"%{q}%"
        values += [like, like]
    if status and status != "all":
        if status not in {"draft", "held", "completed", "refunded", "cancelled"}:
            raise ValidationError("status must be one of draft, held, completed, refunded, cancelled, all")
        where.append("s.status = %s")
        values.append(status)
    if customer_id not in (None, ""):
        where.append("s.customer_id = %s")
        values.append(to_int(customer_id, "customer_id"))
    if date_from:
        where.append("s.sale_date >= %s")
        values.append(date_from)
    if date_to:
        where.append("s.sale_date <= %s")
        values.append(date_to)
    if payment_method:
        if payment_method not in PAYMENT_METHODS:
            raise ValidationError(
                "payment_method must be one of cash, card, transfer, other")
        where.append(
            "EXISTS (SELECT 1 FROM sale_payments sp WHERE sp.sale_id = s.id "
            "AND sp.method = %s)")
        values.append(payment_method)

    order_col = params.get("sort_by", "occurred_at")
    if order_col not in SALE_SORTABLE:
        order_col = "occurred_at"
    direction = "ASC" if params.get("sort_dir") == "asc" else "DESC"

    page = max(1, to_int(params.get("page", 1), "page"))
    page_size = to_int(params.get("page_size", 25), "page_size")
    page_size = min(max(1, page_size), 200)

    where_sql = (" AND ".join(where)) if where else "TRUE"
    cur.execute(f"SELECT count(*) {SALE_FROM} WHERE {where_sql}", values)
    total = cur.fetchone()[0]

    cur.execute(
        f"SELECT {SALE_COLUMNS} {SALE_FROM} WHERE {where_sql} "
        f"ORDER BY {order_col} {direction}, s.id {direction} "
        f"LIMIT %s OFFSET %s",
        values + [page_size, (page - 1) * page_size],
    )
    items = [dict(zip(SALE_KEYS, r)) for r in cur.fetchall()]
    return {"items": items, "total": total, "page": page, "page_size": page_size}


def get_sale_detail(cur, sale_id):
    cur.execute(
        f"SELECT {SALE_COLUMNS} {SALE_FROM} WHERE s.id = %s", (sale_id,))
    row = cur.fetchone()
    if not row:
        raise ValidationError("sale not found")
    sale = dict(zip(SALE_KEYS, row))

    cur.execute(
        "SELECT si.id, si.product_id, si.variant_id, si.product_name, si.sku, "
        "si.qty, si.unit_price, si.discount, si.tax_rate, si.line_total, "
        "u.code AS unit "
        "FROM sale_items si JOIN products p ON p.id = si.product_id "
        "JOIN units_of_measure u ON u.id = p.unit_id "
        "WHERE si.sale_id = %s ORDER BY si.id",
        (sale_id,),
    )
    sale["items"] = [
        dict(zip(("id", "product_id", "variant_id", "product_name", "sku",
                  "qty", "unit_price", "discount", "tax_rate", "line_total",
                  "unit"), r))
        for r in cur.fetchall()
    ]

    cur.execute(
        "SELECT id, method, amount, paid_at, reference FROM sale_payments "
        "WHERE sale_id = %s ORDER BY id",
        (sale_id,),
    )
    sale["payments"] = [
        dict(zip(("id", "method", "amount", "paid_at", "reference"), r))
        for r in cur.fetchall()
    ]

    cur.execute(
        "SELECT id, number, status, return_date, refund_total "
        "FROM sale_returns WHERE sale_id = %s ORDER BY id",
        (sale_id,),
    )
    sale["returns"] = [
        dict(zip(("id", "number", "status", "return_date", "refund_total"), r))
        for r in cur.fetchall()
    ]
    return sale


def get_receipt(cur, sale_id):
    """Structured receipt payload for printing (JSON envelope convention)."""
    sale = get_sale_detail(cur, sale_id)
    return {
        "title": "Sales receipt",
        "number": sale["number"],
        "occurred_at": sale["occurred_at"],
        "sale_date": sale["sale_date"],
        "status": sale["status"],
        "customer": sale["customer"] or "Walk-in customer",
        "customer_id": sale["customer_id"],
        "warehouse": sale["warehouse"],
        "user": sale["user"],
        "items": [
            {
                "name": it["product_name"],
                "sku": it["sku"],
                "qty": it["qty"],
                "unit": it["unit"],
                "unit_price": it["unit_price"],
                "discount": it["discount"],
                "tax_rate": it["tax_rate"],
                "line_total": it["line_total"],
            }
            for it in sale["items"]
        ],
        "subtotal": sale["subtotal"],
        "discount": sale["discount"],
        "tax_total": sale["tax_total"],
        "total": sale["total"],
        "payments": [
            {"method": p["method"], "amount": p["amount"],
             "reference": p["reference"]}
            for p in sale["payments"]
        ],
        "returns": sale["returns"],
    }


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
                sale_id, sub = parse_route(args, data)
                if sale_id and sub == "receipt":
                    return ok(get_receipt(cur, sale_id))
                if sale_id:
                    return ok(get_sale_detail(cur, sale_id))
                return ok(list_sales(cur, data))

        if method == "POST":
            with conn.transaction():
                with conn.cursor() as cur:
                    sale_id, duplicate = create_sale(cur, data, user_id)
                    result = get_sale_detail(cur, sale_id)
                    result["duplicate"] = duplicate
                    return ok(result)

        if method in ("PUT", "PATCH"):
            route_id = request_route_id(args, data)
            if not route_id.isdigit():
                raise ValidationError("sale id is required")
            sale_id = int(route_id)
            action = str(data.get("action") or "cancel").strip().lower()
            if action != "cancel":
                raise ValidationError(
                    f"unsupported action: {action} (only 'cancel' is supported)")
            with conn.transaction():
                with conn.cursor() as cur:
                    cancel_sale(cur, sale_id, data, user_id)
                    return ok(get_sale_detail(cur, sale_id))

        return fail(f"method not allowed: {method}")
    except ValidationError as e:
        log("validation rejected", error=str(e))
        return fail(str(e))
    except Exception as e:
        # Idempotency race: two concurrent checkouts with the same key.
        # The transaction rolled back; return the winning sale instead.
        if method == "POST" and getattr(e, "sqlstate", None) == "23505":
            idem = data.get("idempotency_key")
            if idem not in (None, ""):
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT id FROM sales WHERE idempotency_key = %s",
                        (str(idem)[:128],),
                    )
                    row = cur.fetchone()
                if row:
                    detail = get_sale_detail(cur, row[0])
                    detail["duplicate"] = True
                    log("duplicate submission resolved via race", sale_id=row[0])
                    return ok(detail)
        message = db_error_message(e)
        if message.startswith("database error"):
            raise
        log("request failed", error=message)
        return fail(message)