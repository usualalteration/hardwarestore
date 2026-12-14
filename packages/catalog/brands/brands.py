"""Catalog: brands / manufacturers.

Brands are reference data used by products (and drive the brand filter). This
action manages them.

Routes (all under /api/my/catalog/brands):
    GET    ?q=&is_active=&sort_by=&sort_dir=&page=&limit=   list/search
    GET    /<id>            detail (+ product_count)
    POST                   create
    PUT    /<id>            update
    DELETE /<id>            archive (blocked while products use the brand)

Responses use the {success, data, error} envelope; Decimal/datetime are
serialised to JSON-native types for the OpenWhisk runtime.
"""
import json
from datetime import datetime, date
from decimal import Decimal

ACTION = "catalog/brands"


# --- envelope / serialisation ---------------------------------------------------------

def serialize(value):
    if isinstance(value, dict):
        return {k: serialize(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [serialize(v) for v in value]
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return value


def ok(data=None):
    return {"success": True, "data": serialize(data), "error": None}


def fail(message):
    return {"success": False, "data": None, "error": message}


class ValidationError(Exception):
    pass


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
    for key in ("id", "brand_id"):
        value = data.get(key)
        if value not in (None, ""):
            return str(value)
    raw_path = str(args.get("__ow_path") or args.get("path") or "").strip("/")
    if not raw_path:
        return ""
    parts = [p for p in raw_path.split("/") if p]
    if not parts:
        return ""
    if "brands" in parts:
        i = parts.index("brands")
        if i + 1 < len(parts):
            return parts[i + 1]
    return parts[-1]


def text(value):
    if value is None:
        return None
    value = str(value).strip()
    return value or None


def int_or(value, default=None):
    if value in (None, ""):
        return default
    try:
        return int(value)
    except (TypeError, ValueError):
        raise ValidationError("must be a whole number")


def bool_or(value, default):
    if value is None:
        return default
    if isinstance(value, bool):
        return value
    return str(value).strip().lower() in ("1", "true", "yes", "on")


# --- queries --------------------------------------------------------------------------

COLUMNS = """
    b.id, b.name, b.country, b.contact_email, b.contact_phone, b.notes,
    b.is_active, b.created_at, b.updated_at
"""
SORTABLE = {
    "name": "lower(b.name)",
    "created_at": "b.created_at",
    "id": "b.id",
}


def _row(item):
    return {
        "id": item[0], "name": item[1], "country": item[2],
        "contact_email": item[3], "contact_phone": item[4], "notes": item[5],
        "is_active": item[6], "created_at": item[7], "updated_at": item[8],
    }


def list_brands(cur, params):
    where = ["b.deleted_at IS NULL"]
    args = []
    q = text(params.get("q"))
    if q:
        where.append("(b.name ILIKE %s OR b.country ILIKE %s OR b.notes ILIKE %s)")
        args += [f"%{q}%", f"%{q}%", f"%{q}%"]
    if params.get("is_active") not in (None, ""):
        where.append("b.is_active = %s")
        args.append(bool_or(params.get("is_active"), True))
    where_sql = (" AND ".join(where)) if where else "TRUE"

    total = cur.execute(
        f"SELECT COUNT(*) FROM brands b WHERE {where_sql}", args
    ).fetchone()[0]
    limit = min(max(int_or(params.get("limit"), 50), 1), 200)
    page = max(int_or(params.get("page"), 1), 1)
    offset = (page - 1) * limit
    sort = SORTABLE.get(text(params.get("sort_by")) or "name", "lower(b.name)")
    direction = "DESC" if (text(params.get("sort_dir")) or "asc").lower() == "desc" else "ASC"
    rows = cur.execute(
        f"SELECT {COLUMNS} FROM brands b WHERE {where_sql} "
        f"ORDER BY {sort} {direction}, b.id ASC LIMIT %s OFFSET %s",
        args + [limit, offset],
    ).fetchall()
    return {
        "total": total, "page": page, "limit": limit,
        "items": [_row(r) for r in rows],
    }


def get_brand(cur, brand_id):
    row = cur.execute(
        f"SELECT {COLUMNS} FROM brands b "
        "WHERE b.id = %s AND b.deleted_at IS NULL",
        (brand_id,),
    ).fetchone()
    if not row:
        return None
    item = _row(row)
    item["product_count"] = cur.execute(
        "SELECT COUNT(*) FROM products WHERE brand_id = %s AND deleted_at IS NULL",
        (brand_id,),
    ).fetchone()[0]
    return item


def _ensure_name_free(cur, name, exclude_id=None):
    sql = ("SELECT id FROM brands "
           "WHERE lower(name) = lower(%s) AND deleted_at IS NULL")
    args = [name]
    if exclude_id is not None:
        sql += " AND id <> %s"
        args.append(exclude_id)
    if cur.execute(sql, args).fetchone():
        raise ValidationError(f"a brand named '{name}' already exists")


# --- mutations ------------------------------------------------------------------------

def create_brand(cur, data):
    name = text(data.get("name"))
    if not name:
        raise ValidationError("name is required")
    _ensure_name_free(cur, name)
    row = cur.execute(
        "INSERT INTO brands (name, country, contact_email, contact_phone, notes, is_active) "
        "VALUES (%s, %s, %s, %s, %s, %s) RETURNING id",
        (name, text(data.get("country")), text(data.get("contact_email")),
         text(data.get("contact_phone")), text(data.get("notes")),
         bool_or(data.get("is_active"), True)),
    ).fetchone()
    return get_brand(cur, row[0])


def update_brand(cur, brand_id, data):
    current = get_brand(cur, brand_id)
    if not current:
        return None
    fields, args = [], []
    if "name" in data:
        name = text(data.get("name"))
        if not name:
            raise ValidationError("name cannot be empty")
        _ensure_name_free(cur, name, exclude_id=brand_id)
        fields.append("name = %s")
        args.append(name)
    for key, column in (
        ("country", "country"),
        ("contact_email", "contact_email"),
        ("contact_phone", "contact_phone"),
        ("notes", "notes"),
    ):
        if key in data:
            fields.append(f"{column} = %s")
            args.append(text(data.get(key)))
    if "is_active" in data:
        fields.append("is_active = %s")
        args.append(bool_or(data.get("is_active"), True))
    if not fields:
        return current
    args.append(brand_id)
    cur.execute(
        f"UPDATE brands SET {', '.join(fields)}, updated_at = now() "
        "WHERE id = %s AND deleted_at IS NULL",
        args,
    )
    return get_brand(cur, brand_id)


def delete_brand(cur, brand_id):
    current = get_brand(cur, brand_id)
    if not current:
        return None
    if current["product_count"] > 0:
        raise ValidationError(
            f"brand is used by {current['product_count']} product(s); reassign them first"
        )
    cur.execute(
        "UPDATE brands SET deleted_at = now(), is_active = FALSE, updated_at = now() "
        "WHERE id = %s",
        (brand_id,),
    )
    return {"id": brand_id, "archived": True}


# --- router ---------------------------------------------------------------------------

def main(args, ctx=None):
    if not ctx or not hasattr(ctx, "POSTGRESQL"):
        return fail("Database not configured")
    conn = ctx.POSTGRESQL
    method = request_method(args)
    data = request_data(args)
    try:
        if method == "GET":
            route_id = request_route_id(args, data)
            with conn.cursor() as cur:
                if route_id:
                    detail = get_brand(cur, route_id)
                    if detail is None:
                        return fail("Brand not found")
                    return ok(detail)
                return ok(list_brands(cur, data))
        if method == "POST":
            with conn.transaction():
                with conn.cursor() as cur:
                    return ok(create_brand(cur, data))
        if method in ("PUT", "PATCH"):
            brand_id = request_route_id(args, data)
            if not brand_id:
                return fail("brand id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    updated = update_brand(cur, brand_id, data)
                    if updated is None:
                        return fail("Brand not found")
                    return ok(updated)
        if method == "DELETE":
            brand_id = request_route_id(args, data)
            if not brand_id:
                return fail("brand id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    deleted = delete_brand(cur, brand_id)
                    if deleted is None:
                        return fail("Brand not found")
                    return ok(deleted)
        return fail(f"Method {method} not allowed")
    except ValidationError as e:
        return fail(str(e))