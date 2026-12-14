"""parties/customers - customer management CRUD, search, filter, pagination.

Conventions (docs/BACKEND.md):
- standard envelope {"success", "data", "error"}
- boundary validation, parameterized SQL only
- one explicit transaction per write, soft delete for archive
- JSON-safe serialization for the OpenWhisk runtime

Routes (all under /api/my/parties/customers):
    GET    ?q=&kind=&status=&sort_by=&sort_dir=&page=&page_size=
           list/search with pagination; each row carries order_count and
           total_spent aggregates.
    GET    /<id>
           detail: contact information, billing information (default
           address + payment terms), addresses, contacts, notes, purchase
           history (recent sales) and spending totals.
    POST   create (nested "addresses" / "contacts" arrays supported)
    PUT    /<id>  update (nested arrays replace the stored set)
    DELETE /<id>  archive (blocked while non-cancelled sales exist)
"""

import json
import re
from datetime import date, datetime
from decimal import Decimal

ACTION = "parties/customers"

KINDS = ("retail", "trade")
SORTABLE = {
    "name": "lower(c.name)",
    "created_at": "c.created_at",
    "id": "c.id",
    "total_spent": (
        "(SELECT COALESCE(SUM(s.total), 0) FROM sales s "
        "WHERE s.customer_id = c.id AND s.status = 'completed')"
    ),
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
    for key in ("id", "customer_id"):
        value = data.get(key)
        if value not in (None, ""):
            return str(value)
    raw_path = str(args.get("__ow_path") or args.get("path") or "").strip("/")
    if not raw_path:
        return ""
    parts = [p for p in raw_path.split("/") if p]
    if not parts:
        return ""
    if "customers" in parts:
        i = parts.index("customers")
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


def kind_field(value, default="retail"):
    if value in (None, ""):
        return default
    value = str(value).strip().lower()
    if value not in KINDS:
        raise ValidationError(f"kind must be one of: {', '.join(KINDS)}")
    return value


def validate_customer_fields(data):
    """Validate and normalise the writable customer fields. Returns a dict."""
    out = {}
    if "name" in data:
        name = text_field(data.get("name"), "name", max_len=200)
        if not name:
            raise ValidationError("name is required")
        out["name"] = name
    if "kind" in data:
        out["kind"] = kind_field(data.get("kind"))
    if "vat_number" in data:
        out["vat_number"] = text_field(data.get("vat_number"), "vat_number", max_len=32)
    if "email" in data:
        out["email"] = email_field(data.get("email"))
    if "phone" in data:
        out["phone"] = phone_field(data.get("phone"))
    if "payment_terms_days" in data:
        out["payment_terms_days"] = int_field(
            data.get("payment_terms_days"), "payment_terms_days", 0, 365, default=0)
    if "price_list" in data:
        out["price_list"] = text_field(data.get("price_list"), "price_list", max_len=64)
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


def replace_addresses(cur, customer_id, entries):
    cur.execute("DELETE FROM addresses WHERE customer_id = %s", (customer_id,))
    default_seen = False
    for entry in entries or []:
        addr = validate_address(entry)
        is_default = addr["is_default"] and not default_seen
        default_seen = default_seen or is_default
        cur.execute(
            "INSERT INTO addresses (customer_id, label, line1, line2, city, "
            "region, postal_code, country, is_default) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)",
            (customer_id, addr["label"], addr["line1"], addr["line2"],
             addr["city"], addr["region"], addr["postal_code"],
             addr["country"], is_default),
        )


def replace_contacts(cur, customer_id, entries):
    cur.execute("DELETE FROM contacts WHERE customer_id = %s", (customer_id,))
    primary_seen = False
    for entry in entries or []:
        contact = validate_contact(entry)
        is_primary = contact["is_primary"] and not primary_seen
        primary_seen = primary_seen or is_primary
        cur.execute(
            "INSERT INTO contacts (customer_id, name, role, email, phone, is_primary) "
            "VALUES (%s, %s, %s, %s, %s, %s)",
            (customer_id, contact["name"], contact["role"],
             contact["email"], contact["phone"], is_primary),
        )


ADDRESS_KEYS = ("id", "label", "line1", "line2", "city", "region",
                "postal_code", "country", "is_default")
CONTACT_KEYS = ("id", "name", "role", "email", "phone", "is_primary")


def list_addresses(cur, customer_id):
    cur.execute(
        "SELECT id, label, line1, line2, city, region, postal_code, country, "
        "is_default FROM addresses WHERE customer_id = %s "
        "ORDER BY is_default DESC, id",
        (customer_id,),
    )
    return [dict(zip(ADDRESS_KEYS, r)) for r in cur.fetchall()]


def list_contacts(cur, customer_id):
    cur.execute(
        "SELECT id, name, role, email, phone, is_primary FROM contacts "
        "WHERE customer_id = %s ORDER BY is_primary DESC, id",
        (customer_id,),
    )
    return [dict(zip(CONTACT_KEYS, r)) for r in cur.fetchall()]


# --- queries --------------------------------------------------------------------------

CUSTOMER_COLUMNS = """
    c.id, c.kind, c.name, c.vat_number, c.email, c.phone,
    c.payment_terms_days, c.price_list, c.notes, c.is_active,
    c.created_at, c.updated_at,
    (SELECT COUNT(*) FROM sales s
      WHERE s.customer_id = c.id AND s.status <> 'cancelled') AS order_count,
    (SELECT COALESCE(SUM(s.total), 0) FROM sales s
      WHERE s.customer_id = c.id AND s.status = 'completed') AS total_spent
"""

CUSTOMER_KEYS = [
    "id", "kind", "name", "vat_number", "email", "phone",
    "payment_terms_days", "price_list", "notes", "is_active",
    "created_at", "updated_at", "order_count", "total_spent",
]


def list_customers(cur, params):
    where = []
    values = []

    status = (params.get("status") or "active").strip().lower()
    if status == "archived":
        where.append("c.deleted_at IS NOT NULL")
    elif status == "all":
        pass
    else:
        where.append("c.deleted_at IS NULL")

    q = (params.get("q") or "").strip()
    if q:
        where.append(
            "(c.name ILIKE %s OR c.email ILIKE %s OR c.phone ILIKE %s "
            "OR c.vat_number ILIKE %s)")
        like = f"%{q}%"
        values += [like, like, like, like]

    kind = params.get("kind")
    if kind not in (None, ""):
        kind = str(kind).strip().lower()
        if kind not in KINDS:
            raise ValidationError(f"kind must be one of: {', '.join(KINDS)}")
        where.append("c.kind = %s")
        values.append(kind)

    if params.get("is_active") not in (None, ""):
        where.append("c.is_active = %s")
        values.append(bool_or(params.get("is_active"), True))

    where_sql = (" AND ".join(where)) if where else "TRUE"
    total = cur.execute(
        f"SELECT COUNT(*) FROM customers c WHERE {where_sql}", values
    ).fetchone()[0]

    page = max(1, to_int(params.get("page", 1), "page"))
    page_size = min(max(1, to_int(params.get("page_size", 25), "page_size")), 200)

    sort_key = params.get("sort_by") or "name"
    order_expr = SORTABLE.get(str(sort_key), SORTABLE["name"])
    direction = "DESC" if str(params.get("sort_dir") or "asc").lower() == "desc" else "ASC"

    rows = cur.execute(
        f"SELECT {CUSTOMER_COLUMNS} FROM customers c WHERE {where_sql} "
        f"ORDER BY {order_expr} {direction}, c.id ASC LIMIT %s OFFSET %s",
        values + [page_size, (page - 1) * page_size],
    ).fetchall()
    return {
        "items": [dict(zip(CUSTOMER_KEYS, r)) for r in rows],
        "total": total, "page": page, "page_size": page_size,
    }


def get_customer_detail(cur, customer_id):
    row = cur.execute(
        f"SELECT {CUSTOMER_COLUMNS} FROM customers c "
        "WHERE c.id = %s AND c.deleted_at IS NULL",
        (customer_id,),
    ).fetchone()
    if not row:
        raise ValidationError("customer not found")
    customer = dict(zip(CUSTOMER_KEYS, row))

    customer["addresses"] = list_addresses(cur, customer_id)
    customer["contacts"] = list_contacts(cur, customer_id)
    customer["billing"] = next(
        (a for a in customer["addresses"] if a["is_default"]),
        customer["addresses"][0] if customer["addresses"] else None,
    )

    # Purchase history: recent sales + spending aggregates.
    cur.execute(
        "SELECT s.id, s.number, s.sale_date, s.status, s.subtotal, s.tax_total, "
        "s.discount, s.total FROM sales s "
        "WHERE s.customer_id = %s ORDER BY s.sale_date DESC, s.id DESC LIMIT 20",
        (customer_id,),
    )
    history_keys = ("id", "number", "sale_date", "status", "subtotal",
                    "tax_total", "discount", "total")
    customer["purchase_history"] = [dict(zip(history_keys, r)) for r in cur.fetchall()]

    cur.execute(
        "SELECT COUNT(*), COALESCE(MAX(sale_date), NULL) FROM sales "
        "WHERE customer_id = %s AND status = 'completed'",
        (customer_id,),
    )
    completed_count, last_purchase = cur.fetchone()
    cur.execute(
        "SELECT COUNT(*) FROM sale_returns sr "
        "JOIN sales s ON s.id = sr.sale_id WHERE s.customer_id = %s",
        (customer_id,),
    )
    return_count = cur.fetchone()[0]
    customer["stats"] = {
        "completed_orders": completed_count,
        "total_spent": customer["total_spent"],
        "last_purchase_date": last_purchase,
        "return_count": return_count,
    }
    return customer


# --- mutations ------------------------------------------------------------------------

def create_customer(cur, data, user_id):
    require(data, "name")
    fields = validate_customer_fields(data)
    if "name" not in fields:
        raise ValidationError("name is required")
    fields.setdefault("kind", "retail")
    fields.setdefault("payment_terms_days", 0)
    fields.setdefault("is_active", True)

    cur.execute(
        "INSERT INTO customers (kind, name, vat_number, email, phone, "
        "payment_terms_days, price_list, notes, is_active) "
        "VALUES (%(kind)s, %(name)s, %(vat_number)s, %(email)s, %(phone)s, "
        "%(payment_terms_days)s, %(price_list)s, %(notes)s, %(is_active)s) "
        "RETURNING id",
        {
            "kind": fields["kind"],
            "name": fields["name"],
            "vat_number": fields.get("vat_number"),
            "email": fields.get("email"),
            "phone": fields.get("phone"),
            "payment_terms_days": fields["payment_terms_days"],
            "price_list": fields.get("price_list"),
            "notes": fields.get("notes"),
            "is_active": fields["is_active"],
        },
    )
    customer_id = cur.fetchone()[0]
    if "addresses" in data:
        replace_addresses(cur, customer_id, data.get("addresses"))
    if "contacts" in data:
        replace_contacts(cur, customer_id, data.get("contacts"))

    cur.execute(
        "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) "
        "VALUES (%s, 'customer.create', 'customer', %s, %s)",
        (user_id, customer_id,
         json.dumps({"name": fields["name"], "kind": fields["kind"]}, default=str)),
    )
    log("customer created", id=customer_id)
    return customer_id


def update_customer(cur, customer_id, data, user_id):
    fields = validate_customer_fields(data)
    if not fields and "addresses" not in data and "contacts" not in data:
        raise ValidationError("no updatable fields provided")

    if fields:
        assignments = ", ".join(f"{k} = %({k})s" for k in fields)
        params = dict(fields)
        params["id"] = customer_id
        cur.execute(
            f"UPDATE customers SET {assignments}, updated_at = now() "
            "WHERE id = %(id)s AND deleted_at IS NULL",
            params,
        )
        if cur.rowcount == 0:
            raise ValidationError("customer not found")

    if "addresses" in data:
        # Fail early (and clearly) if the customer does not exist.
        cur.execute("SELECT 1 FROM customers WHERE id = %s AND deleted_at IS NULL",
                    (customer_id,))
        if not cur.fetchone():
            raise ValidationError("customer not found")
        replace_addresses(cur, customer_id, data.get("addresses"))
    if "contacts" in data:
        cur.execute("SELECT 1 FROM customers WHERE id = %s AND deleted_at IS NULL",
                    (customer_id,))
        if not cur.fetchone():
            raise ValidationError("customer not found")
        replace_contacts(cur, customer_id, data.get("contacts"))

    cur.execute(
        "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) "
        "VALUES (%s, 'customer.update', 'customer', %s, %s)",
        (user_id, customer_id,
         json.dumps({"fields": sorted(fields)}, default=str)),
    )
    log("customer updated", id=customer_id)


def delete_customer(cur, customer_id, user_id):
    cur.execute(
        "SELECT COUNT(*) FROM sales "
        "WHERE customer_id = %s AND status NOT IN ('cancelled')",
        (customer_id,),
    )
    active_sales = cur.fetchone()[0]
    if active_sales:
        raise ValidationError(
            f"customer has {active_sales} non-cancelled sale(s); "
            "cancel or complete them before archiving"
        )
    cur.execute(
        "UPDATE customers SET deleted_at = now(), is_active = FALSE, "
        "updated_at = now() WHERE id = %s AND deleted_at IS NULL",
        (customer_id,),
    )
    if cur.rowcount == 0:
        raise ValidationError("customer not found")
    cur.execute(
        "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) "
        "VALUES (%s, 'customer.delete', 'customer', %s, '{}'::jsonb)",
        (user_id, customer_id),
    )
    log("customer archived", id=customer_id)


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
                    return ok(get_customer_detail(cur, to_int(route_id, "id")))
                return ok(list_customers(cur, data))

        if method == "POST":
            with conn.transaction():
                with conn.cursor() as cur:
                    customer_id = create_customer(cur, data, user_id)
                    return ok(get_customer_detail(cur, customer_id))

        if method in ("PUT", "PATCH"):
            route_id = request_route_id(args, data)
            if not route_id or not route_id.isdigit():
                raise ValidationError("customer id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    customer_id = to_int(route_id, "id")
                    update_customer(cur, customer_id, data, user_id)
                    return ok(get_customer_detail(cur, customer_id))

        if method == "DELETE":
            route_id = request_route_id(args, data)
            if not route_id or not route_id.isdigit():
                raise ValidationError("customer id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    customer_id = to_int(route_id, "id")
                    delete_customer(cur, customer_id, user_id)
                    return ok({"id": customer_id, "archived": True})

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