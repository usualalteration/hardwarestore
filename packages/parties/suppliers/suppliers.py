"""parties/suppliers - supplier management CRUD, search, filter, pagination.

Conventions (docs/BACKEND.md):
- standard envelope {"success", "data", "error"}
- boundary validation, parameterized SQL only
- one explicit transaction per write, soft delete for archive
- JSON-safe serialization for the OpenWhisk runtime

Routes (all under /api/my/parties/suppliers):
    GET    ?q=&status=&sort_by=&sort_dir=&page=&page_size=
           list/search with pagination; each row carries order_count and
           total_purchased aggregates.
    GET    /<id>
           detail: contact information, addresses, contacts, product
           associations (products ordered from this supplier), purchase
           history (purchase orders + goods receipts) and supplier notes.
    POST   create (nested "addresses" / "contacts" arrays supported)
    PUT    /<id>  update (nested arrays replace the stored set)
    DELETE /<id>  archive (blocked while non-cancelled purchase orders exist)
"""

import json
import re
from datetime import date, datetime
from decimal import Decimal

ACTION = "parties/suppliers"

SORTABLE = {
    "name": "lower(s.name)",
    "created_at": "s.created_at",
    "id": "s.id",
}

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE_RE = re.compile(r"^[0-9+()\-./\s]{3,32}$")


# --- envelope / serialisation ---------------------------------------------------------

def serialize(value):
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


# --- request parsing ------------------------------------------------------------------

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
    for key in ("id", "supplier_id"):
        value = data.get(key)
        if value not in (None, ""):
            return str(value)
    raw_path = str(args.get("__ow_path") or args.get("path") or "").strip("/")
    if not raw_path:
        return ""
    parts = [p for p in raw_path.split("/") if p]
    if not parts:
        return ""
    if "suppliers" in parts:
        i = parts.index("suppliers")
        if i + 1 < len(parts):
            return parts[i + 1]
    return parts[-1]


def require(data, *fields):
    missing = [f for f in fields if data.get(f) in (None, "")]
    if missing:
        raise ValidationError("missing required field(s): " + ", ".join(missing))


def to_int(value, field):
    try:
        return int(value)
    except (TypeError, ValueError):
        raise ValidationError(f"{field} must be an integer")


def bool_or(value, default):
    if value is None:
        return default
    if isinstance(value, bool):
        return value
    return str(value).strip().lower() in ("1", "true", "yes", "on")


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


# --- field validation -----------------------------------------------------------------

def text_field(value, field, max_len=200):
    if value is None:
        return None
    value = str(value).strip()
    if not value:
        return None
    if len(value) > max_len:
        raise ValidationError(f"{field} must be at most {max_len} characters")
    return value


def email_field(value, field="email"):
    value = text_field(value, field, max_len=200)
    if value and not EMAIL_RE.match(value):
        raise ValidationError(f"{field} is not a valid email address")
    return value


def phone_field(value, field="phone"):
    value = text_field(value, field, max_len=32)
    if value and not PHONE_RE.match(value):
        raise ValidationError(f"{field} is not a valid phone number")
    return value


def int_field(value, field, minimum, maximum, default=None):
    if value in (None, ""):
        return default
    number = to_int(value, field)
    if number < minimum or number > maximum:
        raise ValidationError(f"{field} must be between {minimum} and {maximum}")
    return number


def validate_supplier_fields(data):
    """Validate and normalise the writable supplier fields. Returns a dict."""
    out = {}
    if "name" in data:
        name = text_field(data.get("name"), "name", max_len=200)
        if not name:
            raise ValidationError("name is required")
        out["name"] = name
    if "vat_number" in data:
        out["vat_number"] = text_field(data.get("vat_number"), "vat_number", max_len=32)
    if "email" in data:
        out["email"] = email_field(data.get("email"))
    if "phone" in data:
        out["phone"] = phone_field(data.get("phone"))
    if "lead_time_days" in data:
        out["lead_time_days"] = int_field(
            data.get("lead_time_days"), "lead_time_days", 0, 365, default=0)
    if "payment_terms_days" in data:
        out["payment_terms_days"] = int_field(
            data.get("payment_terms_days"), "payment_terms_days", 0, 365, default=30)
    if "notes" in data:
        out["notes"] = text_field(data.get("notes"), "notes", max_len=4000)
    if "is_active" in data:
        out["is_active"] = bool_or(data.get("is_active"), True)
    return out


# --- addresses / contacts ---------------------------------------------------------------

def validate_address(entry):
    if not isinstance(entry, dict):
        raise ValidationError("each address must be an object")
    line1 = text_field(entry.get("line1"), "address line1", max_len=200)
    if not line1:
        raise ValidationError("address line1 is required")
    return {
        "label": text_field(entry.get("label"), "address label", max_len=64) or "main",
        "line1": line1,
        "line2": text_field(entry.get("line2"), "address line2", max_len=200),
        "city": text_field(entry.get("city"), "address city", max_len=100),
        "region": text_field(entry.get("region"), "address region", max_len=100),
        "postal_code": text_field(entry.get("postal_code"), "address postal_code", max_len=16),
        "country": text_field(entry.get("country"), "address country", max_len=64) or "IT",
        "is_default": bool_or(entry.get("is_default"), False),
    }


def validate_contact(entry):
    if not isinstance(entry, dict):
        raise ValidationError("each contact must be an object")
    name = text_field(entry.get("name"), "contact name", max_len=200)
    if not name:
        raise ValidationError("contact name is required")
    return {
        "name": name,
        "role": text_field(entry.get("role"), "contact role", max_len=100),
        "email": email_field(entry.get("email"), "contact email"),
        "phone": phone_field(entry.get("phone"), "contact phone"),
        "is_primary": bool_or(entry.get("is_primary"), False),
    }


def replace_addresses(cur, supplier_id, entries):
    cur.execute("DELETE FROM addresses WHERE supplier_id = %s", (supplier_id,))
    default_seen = False
    for entry in entries or []:
        addr = validate_address(entry)
        is_default = addr["is_default"] and not default_seen
        default_seen = default_seen or is_default
        cur.execute(
            "INSERT INTO addresses (supplier_id, label, line1, line2, city, "
            "region, postal_code, country, is_default) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)",
            (supplier_id, addr["label"], addr["line1"], addr["line2"],
             addr["city"], addr["region"], addr["postal_code"],
             addr["country"], is_default),
        )


def replace_contacts(cur, supplier_id, entries):
    cur.execute("DELETE FROM contacts WHERE supplier_id = %s", (supplier_id,))
    primary_seen = False
    for entry in entries or []:
        contact = validate_contact(entry)
        is_primary = contact["is_primary"] and not primary_seen
        primary_seen = primary_seen or is_primary
        cur.execute(
            "INSERT INTO contacts (supplier_id, name, role, email, phone, is_primary) "
            "VALUES (%s, %s, %s, %s, %s, %s)",
            (supplier_id, contact["name"], contact["role"],
             contact["email"], contact["phone"], is_primary),
        )


ADDRESS_KEYS = ("id", "label", "line1", "line2", "city", "region",
                "postal_code", "country", "is_default")
CONTACT_KEYS = ("id", "name", "role", "email", "phone", "is_primary")


def list_addresses(cur, supplier_id):
    cur.execute(
        "SELECT id, label, line1, line2, city, region, postal_code, country, "
        "is_default FROM addresses WHERE supplier_id = %s "
        "ORDER BY is_default DESC, id",
        (supplier_id,),
    )
    return [dict(zip(ADDRESS_KEYS, r)) for r in cur.fetchall()]


def list_contacts(cur, supplier_id):
    cur.execute(
        "SELECT id, name, role, email, phone, is_primary FROM contacts "
        "WHERE supplier_id = %s ORDER BY is_primary DESC, id",
        (supplier_id,),
    )
    return [dict(zip(CONTACT_KEYS, r)) for r in cur.fetchall()]


# --- queries --------------------------------------------------------------------------

SUPPLIER_COLUMNS = """
    s.id, s.name, s.vat_number, s.email, s.phone, s.lead_time_days,
    s.payment_terms_days, s.notes, s.is_active, s.created_at, s.updated_at,
    (SELECT COUNT(*) FROM purchase_orders po
      WHERE po.supplier_id = s.id AND po.status <> 'cancelled') AS order_count,
    (SELECT COALESCE(SUM(po.total), 0) FROM purchase_orders po
      WHERE po.supplier_id = s.id AND po.status <> 'cancelled') AS total_purchased
"""

SUPPLIER_KEYS = [
    "id", "name", "vat_number", "email", "phone", "lead_time_days",
    "payment_terms_days", "notes", "is_active", "created_at", "updated_at",
    "order_count", "total_purchased",
]


def list_suppliers(cur, params):
    where = []
    values = []

    status = (params.get("status") or "active").strip().lower()
    if status == "archived":
        where.append("s.deleted_at IS NOT NULL")
    elif status == "all":
        pass
    else:
        where.append("s.deleted_at IS NULL")

    q = (params.get("q") or "").strip()
    if q:
        where.append(
            "(s.name ILIKE %s OR s.email ILIKE %s OR s.phone ILIKE %s "
            "OR s.vat_number ILIKE %s)")
        like = f"%{q}%"
        values += [like, like, like, like]

    if params.get("is_active") not in (None, ""):
        where.append("s.is_active = %s")
        values.append(bool_or(params.get("is_active"), True))

    where_sql = (" AND ".join(where)) if where else "TRUE"
    total = cur.execute(
        f"SELECT COUNT(*) FROM suppliers s WHERE {where_sql}", values
    ).fetchone()[0]

    page = max(1, to_int(params.get("page", 1), "page"))
    page_size = min(max(1, to_int(params.get("page_size", 25), "page_size")), 200)

    sort_key = params.get("sort_by") or "name"
    order_expr = SORTABLE.get(str(sort_key), SORTABLE["name"])
    direction = "DESC" if str(params.get("sort_dir") or "asc").lower() == "desc" else "ASC"

    rows = cur.execute(
        f"SELECT {SUPPLIER_COLUMNS} FROM suppliers s WHERE {where_sql} "
        f"ORDER BY {order_expr} {direction}, s.id ASC LIMIT %s OFFSET %s",
        values + [page_size, (page - 1) * page_size],
    ).fetchall()
    return {
        "items": [dict(zip(SUPPLIER_KEYS, r)) for r in rows],
        "total": total, "page": page, "page_size": page_size,
    }


def supplier_products(cur, supplier_id):
    """Product associations: products ordered from this supplier, derived
    from purchase order lines (the products table has no direct supplier
    column)."""
    cur.execute(
        "SELECT p.id, p.sku, p.name, p.sale_price, "
        "COUNT(DISTINCT po.id) AS order_count, SUM(poi.qty) AS total_qty "
        "FROM purchase_order_items poi "
        "JOIN purchase_orders po ON po.id = poi.purchase_order_id "
        "JOIN products p ON p.id = poi.product_id "
        "WHERE po.supplier_id = %s AND po.status <> 'cancelled' "
        "AND p.deleted_at IS NULL "
        "GROUP BY p.id, p.sku, p.name, p.sale_price "
        "ORDER BY order_count DESC, SUM(poi.qty) DESC, p.name ASC LIMIT 100",
        (supplier_id,),
    )
    keys = ("id", "sku", "name", "sale_price", "order_count", "total_qty")
    return [dict(zip(keys, r)) for r in cur.fetchall()]


def get_supplier_detail(cur, supplier_id):
    row = cur.execute(
        f"SELECT {SUPPLIER_COLUMNS} FROM suppliers s "
        "WHERE s.id = %s AND s.deleted_at IS NULL",
        (supplier_id,),
    ).fetchone()
    if not row:
        raise ValidationError("supplier not found")
    supplier = dict(zip(SUPPLIER_KEYS, row))

    supplier["addresses"] = list_addresses(cur, supplier_id)
    supplier["contacts"] = list_contacts(cur, supplier_id)
    supplier["products"] = supplier_products(cur, supplier_id)

    # Purchase history: recent purchase orders + goods receipts.
    cur.execute(
        "SELECT po.id, po.number, po.order_date, po.expected_date, po.status, "
        "po.subtotal, po.tax_total, po.total FROM purchase_orders po "
        "WHERE po.supplier_id = %s ORDER BY po.order_date DESC, po.id DESC "
        "LIMIT 20",
        (supplier_id,),
    )
    po_keys = ("id", "number", "order_date", "expected_date", "status",
               "subtotal", "tax_total", "total")
    supplier["purchase_orders"] = [dict(zip(po_keys, r)) for r in cur.fetchall()]

    cur.execute(
        "SELECT gr.id, gr.number, gr.received_at, gr.status, "
        "COALESCE(SUM(gri.line_total), 0) AS total "
        "FROM goods_receipts gr "
        "LEFT JOIN goods_receipt_items gri ON gri.goods_receipt_id = gr.id "
        "WHERE gr.supplier_id = %s "
        "GROUP BY gr.id, gr.number, gr.received_at, gr.status "
        "ORDER BY gr.received_at DESC, gr.id DESC LIMIT 20",
        (supplier_id,),
    )
    gr_keys = ("id", "number", "received_at", "status", "total")
    supplier["goods_receipts"] = [dict(zip(gr_keys, r)) for r in cur.fetchall()]

    cur.execute(
        "SELECT COUNT(*), COALESCE(MAX(order_date), NULL) FROM purchase_orders "
        "WHERE supplier_id = %s AND status <> 'cancelled'",
        (supplier_id,),
    )
    order_count, last_order = cur.fetchone()
    supplier["stats"] = {
        "orders": order_count,
        "total_purchased": supplier["total_purchased"],
        "last_order_date": last_order,
        "product_count": len(supplier["products"]),
    }
    return supplier


# --- mutations ------------------------------------------------------------------------

def create_supplier(cur, data, user_id):
    require(data, "name")
    fields = validate_supplier_fields(data)
    if "name" not in fields:
        raise ValidationError("name is required")
    fields.setdefault("lead_time_days", 0)
    fields.setdefault("payment_terms_days", 30)
    fields.setdefault("is_active", True)

    cur.execute(
        "INSERT INTO suppliers (name, vat_number, email, phone, lead_time_days, "
        "payment_terms_days, notes, is_active) "
        "VALUES (%(name)s, %(vat_number)s, %(email)s, %(phone)s, "
        "%(lead_time_days)s, %(payment_terms_days)s, %(notes)s, %(is_active)s) "
        "RETURNING id",
        {
            "name": fields["name"],
            "vat_number": fields.get("vat_number"),
            "email": fields.get("email"),
            "phone": fields.get("phone"),
            "lead_time_days": fields["lead_time_days"],
            "payment_terms_days": fields["payment_terms_days"],
            "notes": fields.get("notes"),
            "is_active": fields["is_active"],
        },
    )
    supplier_id = cur.fetchone()[0]
    if "addresses" in data:
        replace_addresses(cur, supplier_id, data.get("addresses"))
    if "contacts" in data:
        replace_contacts(cur, supplier_id, data.get("contacts"))

    cur.execute(
        "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) "
        "VALUES (%s, 'supplier.create', 'supplier', %s, %s)",
        (user_id, supplier_id,
         json.dumps({"name": fields["name"]}, default=str)),
    )
    log("supplier created", id=supplier_id)
    return supplier_id


def update_supplier(cur, supplier_id, data, user_id):
    fields = validate_supplier_fields(data)
    if not fields and "addresses" not in data and "contacts" not in data:
        raise ValidationError("no updatable fields provided")

    if fields:
        assignments = ", ".join(f"{k} = %({k})s" for k in fields)
        params = dict(fields)
        params["id"] = supplier_id
        cur.execute(
            f"UPDATE suppliers SET {assignments}, updated_at = now() "
            "WHERE id = %(id)s AND deleted_at IS NULL",
            params,
        )
        if cur.rowcount == 0:
            raise ValidationError("supplier not found")

    if "addresses" in data or "contacts" in data:
        cur.execute("SELECT 1 FROM suppliers WHERE id = %s AND deleted_at IS NULL",
                    (supplier_id,))
        if not cur.fetchone():
            raise ValidationError("supplier not found")
        if "addresses" in data:
            replace_addresses(cur, supplier_id, data.get("addresses"))
        if "contacts" in data:
            replace_contacts(cur, supplier_id, data.get("contacts"))

    cur.execute(
        "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) "
        "VALUES (%s, 'supplier.update', 'supplier', %s, %s)",
        (user_id, supplier_id,
         json.dumps({"fields": sorted(fields)}, default=str)),
    )
    log("supplier updated", id=supplier_id)


def delete_supplier(cur, supplier_id, user_id):
    cur.execute(
        "SELECT COUNT(*) FROM purchase_orders "
        "WHERE supplier_id = %s AND status <> 'cancelled'",
        (supplier_id,),
    )
    active_orders = cur.fetchone()[0]
    if active_orders:
        raise ValidationError(
            f"supplier has {active_orders} non-cancelled purchase order(s); "
            "cancel them before archiving"
        )
    cur.execute(
        "UPDATE suppliers SET deleted_at = now(), is_active = FALSE, "
        "updated_at = now() WHERE id = %s AND deleted_at IS NULL",
        (supplier_id,),
    )
    if cur.rowcount == 0:
        raise ValidationError("supplier not found")
    cur.execute(
        "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) "
        "VALUES (%s, 'supplier.delete', 'supplier', %s, '{}'::jsonb)",
        (user_id, supplier_id),
    )
    log("supplier archived", id=supplier_id)


# --- router ---------------------------------------------------------------------------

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
                if route_id and route_id.isdigit():
                    return ok(get_supplier_detail(cur, to_int(route_id, "id")))
                return ok(list_suppliers(cur, data))

        if method == "POST":
            with conn.transaction():
                with conn.cursor() as cur:
                    supplier_id = create_supplier(cur, data, user_id)
                    return ok(get_supplier_detail(cur, supplier_id))

        if method in ("PUT", "PATCH"):
            route_id = request_route_id(args, data)
            if not route_id or not route_id.isdigit():
                raise ValidationError("supplier id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    supplier_id = to_int(route_id, "id")
                    update_supplier(cur, supplier_id, data, user_id)
                    return ok(get_supplier_detail(cur, supplier_id))

        if method == "DELETE":
            route_id = request_route_id(args, data)
            if not route_id or not route_id.isdigit():
                raise ValidationError("supplier id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    supplier_id = to_int(route_id, "id")
                    delete_supplier(cur, supplier_id, user_id)
                    return ok({"id": supplier_id, "archived": True})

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