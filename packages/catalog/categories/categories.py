"""Catalog: product categories — the configurable hardware-store categories.

Categories are data, not code: this action manages them so the storefront can be
re-organised without a deploy. The standard set (Hand Tools, Power Tools, ...)
is only seed data.

Routes (all under /api/my/catalog/categories):
    GET    ?q=&is_active=&parent_id=&sort_by=&sort_dir=&page=&limit=   list/search
    GET    /<id>            detail (+ product_count)
    POST                   create
    PUT    /<id>            update
    DELETE /<id>            archive (soft delete; blocked while products use it)

Every response uses the {success, data, error} envelope and serialises Decimal /
datetime to JSON-native types (the OpenWhisk runtime uses plain json.dumps).
"""
import json
from datetime import datetime, date
from decimal import Decimal

ACTION = "catalog/categories"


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
    for key in ("id", "category_id"):
        value = data.get(key)
        if value not in (None, ""):
            return str(value)
    raw_path = str(args.get("__ow_path") or args.get("path") or "").strip("/")
    if not raw_path:
        return ""
    parts = [p for p in raw_path.split("/") if p]
    if not parts:
        return ""
    if "categories" in parts:
        i = parts.index("categories")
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
    c.id, c.name, c.description, c.parent_id, c.sort_order, c.is_active,
    c.created_at, c.updated_at
"""
SORTABLE = {
    "sort_order": "c.sort_order",
    "name": "lower(c.name)",
    "created_at": "c.created_at",
    "id": "c.id",
}


def _row(item):
    return {
        "id": item[0], "name": item[1], "description": item[2],
        "parent_id": item[3], "sort_order": item[4], "is_active": item[5],
        "created_at": item[6], "updated_at": item[7],
    }


def list_categories(cur, params):
    where = ["c.deleted_at IS NULL"]
    args = []
    q = text(params.get("q"))
    if q:
        where.append("(c.name ILIKE %s OR c.description ILIKE %s)")
        args += [f"%{q}%", f"%{q}%"]
    if params.get("is_active") not in (None, ""):
        where.append("c.is_active = %s")
        args.append(bool_or(params.get("is_active"), True))
    if params.get("parent_id") not in (None, ""):
        where.append("c.parent_id = %s")
        args.append(int_or(params.get("parent_id")))
    where_sql = (" AND ".join(where)) if where else "TRUE"

    total = cur.execute(
        f"SELECT COUNT(*) FROM product_categories c WHERE {where_sql}", args
    ).fetchone()[0]
    limit = min(max(int_or(params.get("limit"), 50), 1), 200)
    page = max(int_or(params.get("page"), 1), 1)
    offset = (page - 1) * limit
    sort = SORTABLE.get(text(params.get("sort_by")) or "sort_order", "c.sort_order")
    direction = "DESC" if (text(params.get("sort_dir")) or "asc").lower() == "desc" else "ASC"
    rows = cur.execute(
        f"SELECT {COLUMNS} FROM product_categories c WHERE {where_sql} "
        f"ORDER BY {sort} {direction}, c.id ASC LIMIT %s OFFSET %s",
        args + [limit, offset],
    ).fetchall()
    return {
        "total": total, "page": page, "limit": limit,
        "items": [_row(r) for r in rows],
    }


def get_category(cur, category_id):
    row = cur.execute(
        f"SELECT {COLUMNS} FROM product_categories c "
        "WHERE c.id = %s AND c.deleted_at IS NULL",
        (category_id,),
    ).fetchone()
    if not row:
        return None
    item = _row(row)
    item["product_count"] = cur.execute(
        "SELECT COUNT(*) FROM products WHERE category_id = %s AND deleted_at IS NULL",
        (category_id,),
    ).fetchone()[0]
    return item


def _ensure_parent(cur, parent_id, exclude_id=None):
    if parent_id in (None, ""):
        return None
    parent_id = int_or(parent_id)
    if exclude_id is not None and parent_id == exclude_id:
        raise ValidationError("a category cannot be its own parent")
    exists = cur.execute(
        "SELECT id FROM product_categories WHERE id = %s AND deleted_at IS NULL",
        (parent_id,),
    ).fetchone()
    if not exists:
        raise ValidationError("parent category not found")
    return parent_id


def _ensure_name_free(cur, name, exclude_id=None):
    sql = ("SELECT id FROM product_categories "
           "WHERE lower(name) = lower(%s) AND deleted_at IS NULL")
    args = [name]
    if exclude_id is not None:
        sql += " AND id <> %s"
        args.append(exclude_id)
    if cur.execute(sql, args).fetchone():
        raise ValidationError(f"a category named '{name}' already exists")


# --- mutations ------------------------------------------------------------------------

def create_category(cur, data):
    name = text(data.get("name"))
    if not name:
        raise ValidationError("name is required")
    _ensure_name_free(cur, name)
    parent_id = _ensure_parent(cur, data.get("parent_id"))
    row = cur.execute(
        "INSERT INTO product_categories (name, description, parent_id, sort_order, is_active) "
        "VALUES (%s, %s, %s, %s, %s) RETURNING id",
        (name, text(data.get("description")), parent_id,
         int_or(data.get("sort_order"), 0), bool_or(data.get("is_active"), True)),
    ).fetchone()
    return get_category(cur, row[0])


def update_category(cur, category_id, data):
    current = get_category(cur, category_id)
    if not current:
        return None
    fields, args = [], []
    if "name" in data:
        name = text(data.get("name"))
        if not name:
            raise ValidationError("name cannot be empty")
        _ensure_name_free(cur, name, exclude_id=category_id)
        fields.append("name = %s")
        args.append(name)
    if "description" in data:
        fields.append("description = %s")
        args.append(text(data.get("description")))
    if "parent_id" in data:
        parent_id = _ensure_parent(cur, data.get("parent_id"), exclude_id=category_id)
        fields.append("parent_id = %s")
        args.append(parent_id)
    if "sort_order" in data:
        fields.append("sort_order = %s")
        args.append(int_or(data.get("sort_order"), 0))
    if "is_active" in data:
        fields.append("is_active = %s")
        args.append(bool_or(data.get("is_active"), True))
    if not fields:
        return current
    args.append(category_id)
    cur.execute(
        f"UPDATE product_categories SET {', '.join(fields)}, updated_at = now() "
        "WHERE id = %s AND deleted_at IS NULL",
        args,
    )
    return get_category(cur, category_id)


def delete_category(cur, category_id):
    current = get_category(cur, category_id)
    if not current:
        return None
    if current["product_count"] > 0:
        raise ValidationError(
            f"category has {current['product_count']} product(s); reassign them first"
        )
    cur.execute(
        "UPDATE product_categories SET deleted_at = now(), is_active = FALSE, "
        "updated_at = now() WHERE id = %s",
        (category_id,),
    )
    return {"id": category_id, "archived": True}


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
                    detail = get_category(cur, route_id)
                    if detail is None:
                        return fail("Category not found")
                    return ok(detail)
                return ok(list_categories(cur, data))
        if method == "POST":
            with conn.transaction():
                with conn.cursor() as cur:
                    return ok(create_category(cur, data))
        if method in ("PUT", "PATCH"):
            category_id = request_route_id(args, data)
            if not category_id:
                return fail("category id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    updated = update_category(cur, category_id, data)
                    if updated is None:
                        return fail("Category not found")
                    return ok(updated)
        if method == "DELETE":
            category_id = request_route_id(args, data)
            if not category_id:
                return fail("category id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    deleted = delete_category(cur, category_id)
                    if deleted is None:
                        return fail("Category not found")
                    return ok(deleted)
        return fail(f"Method {method} not allowed")
    except ValidationError as e:
        return fail(str(e))