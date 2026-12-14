"""Catalog: units of measure (pc, kg, m, roll, ...).

Units are reference data used by products. This action manages them.

Routes (all under /api/my/catalog/units):
    GET    ?q=&kind=&is_active=&sort_by=&sort_dir=&page=&limit=   list/search
    GET    /<id>            detail (+ product_count)
    POST                   create
    PUT    /<id>            update
    DELETE /<id>            archive (blocked while products use the unit)

Responses use the {success, data, error} envelope; Decimal/datetime are
serialised to JSON-native types for the OpenWhisk runtime.
"""
import json
from datetime import datetime, date
from decimal import Decimal

ACTION = "catalog/units"
UNIT_KINDS = ("count", "weight", "volume", "length")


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
    for key in ("id", "unit_id"):
        value = data.get(key)
        if value not in (None, ""):
            return str(value)
    raw_path = str(args.get("__ow_path") or args.get("path") or "").strip("/")
    if not raw_path:
        return ""
    parts = [p for p in raw_path.split("/") if p]
    if not parts:
        return ""
    if "units" in parts:
        i = parts.index("units")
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

COLUMNS = "u.id, u.code, u.name, u.kind, u.decimals, u.is_active, u.created_at"
SORTABLE = {
    "code": "lower(u.code)",
    "name": "lower(u.name)",
    "created_at": "u.created_at",
    "id": "u.id",
}


def _row(item):
    return {
        "id": item[0], "code": item[1], "name": item[2], "kind": item[3],
        "decimals": item[4], "is_active": item[5], "created_at": item[6],
    }


def list_units(cur, params):
    where = ["u.deleted_at IS NULL"]
    args = []
    q = text(params.get("q"))
    if q:
        where.append("(u.code ILIKE %s OR u.name ILIKE %s)")
        args += [f"%{q}%", f"%{q}%"]
    kind = text(params.get("kind"))
    if kind:
        where.append("u.kind = %s")
        args.append(kind)
    if params.get("is_active") not in (None, ""):
        where.append("u.is_active = %s")
        args.append(bool_or(params.get("is_active"), True))
    where_sql = (" AND ".join(where)) if where else "TRUE"

    total = cur.execute(
        f"SELECT COUNT(*) FROM units_of_measure u WHERE {where_sql}", args
    ).fetchone()[0]
    limit = min(max(int_or(params.get("limit"), 50), 1), 200)
    page = max(int_or(params.get("page"), 1), 1)
    offset = (page - 1) * limit
    sort = SORTABLE.get(text(params.get("sort_by")) or "code", "lower(u.code)")
    direction = "DESC" if (text(params.get("sort_dir")) or "asc").lower() == "desc" else "ASC"
    rows = cur.execute(
        f"SELECT {COLUMNS} FROM units_of_measure u WHERE {where_sql} "
        f"ORDER BY {sort} {direction}, u.id ASC LIMIT %s OFFSET %s",
        args + [limit, offset],
    ).fetchall()
    return {
        "total": total, "page": page, "limit": limit,
        "items": [_row(r) for r in rows],
    }


def get_unit(cur, unit_id):
    row = cur.execute(
        f"SELECT {COLUMNS} FROM units_of_measure u "
        "WHERE u.id = %s AND u.deleted_at IS NULL",
        (unit_id,),
    ).fetchone()
    if not row:
        return None
    item = _row(row)
    item["product_count"] = cur.execute(
        "SELECT COUNT(*) FROM products WHERE unit_id = %s AND deleted_at IS NULL",
        (unit_id,),
    ).fetchone()[0]
    return item


def _ensure_code_free(cur, code, exclude_id=None):
    sql = ("SELECT id FROM units_of_measure "
           "WHERE lower(code) = lower(%s) AND deleted_at IS NULL")
    args = [code]
    if exclude_id is not None:
        sql += " AND id <> %s"
        args.append(exclude_id)
    if cur.execute(sql, args).fetchone():
        raise ValidationError(f"unit code '{code}' already exists")


# --- mutations ------------------------------------------------------------------------

def create_unit(cur, data):
    code = text(data.get("code"))
    name = text(data.get("name"))
    if not code:
        raise ValidationError("code is required")
    if not name:
        raise ValidationError("name is required")
    kind = text(data.get("kind")) or "count"
    if kind not in UNIT_KINDS:
        raise ValidationError(f"kind must be one of {', '.join(UNIT_KINDS)}")
    decimals = int_or(data.get("decimals"), 0)
    if decimals < 0 or decimals > 6:
        raise ValidationError("decimals must be between 0 and 6")
    _ensure_code_free(cur, code)
    row = cur.execute(
        "INSERT INTO units_of_measure (code, name, kind, decimals, is_active) "
        "VALUES (%s, %s, %s, %s, %s) RETURNING id",
        (code, name, kind, decimals, bool_or(data.get("is_active"), True)),
    ).fetchone()
    return get_unit(cur, row[0])


def update_unit(cur, unit_id, data):
    current = get_unit(cur, unit_id)
    if not current:
        return None
    fields, args = [], []
    if "code" in data:
        code = text(data.get("code"))
        if not code:
            raise ValidationError("code cannot be empty")
        _ensure_code_free(cur, code, exclude_id=unit_id)
        fields.append("code = %s")
        args.append(code)
    if "name" in data:
        name = text(data.get("name"))
        if not name:
            raise ValidationError("name cannot be empty")
        fields.append("name = %s")
        args.append(name)
    if "kind" in data:
        kind = text(data.get("kind"))
        if kind not in UNIT_KINDS:
            raise ValidationError(f"kind must be one of {', '.join(UNIT_KINDS)}")
        fields.append("kind = %s")
        args.append(kind)
    if "decimals" in data:
        decimals = int_or(data.get("decimals"), 0)
        if decimals < 0 or decimals > 6:
            raise ValidationError("decimals must be between 0 and 6")
        fields.append("decimals = %s")
        args.append(decimals)
    if "is_active" in data:
        fields.append("is_active = %s")
        args.append(bool_or(data.get("is_active"), True))
    if not fields:
        return current
    args.append(unit_id)
    cur.execute(
        f"UPDATE units_of_measure SET {', '.join(fields)} WHERE id = %s "
        "AND deleted_at IS NULL",
        args,
    )
    return get_unit(cur, unit_id)


def delete_unit(cur, unit_id):
    current = get_unit(cur, unit_id)
    if not current:
        return None
    if current["product_count"] > 0:
        raise ValidationError(
            f"unit is used by {current['product_count']} product(s); reassign them first"
        )
    cur.execute(
        "UPDATE units_of_measure SET deleted_at = now(), is_active = FALSE "
        "WHERE id = %s",
        (unit_id,),
    )
    return {"id": unit_id, "archived": True}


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
                    detail = get_unit(cur, route_id)
                    if detail is None:
                        return fail("Unit not found")
                    return ok(detail)
                return ok(list_units(cur, data))
        if method == "POST":
            with conn.transaction():
                with conn.cursor() as cur:
                    return ok(create_unit(cur, data))
        if method in ("PUT", "PATCH"):
            unit_id = request_route_id(args, data)
            if not unit_id:
                return fail("unit id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    updated = update_unit(cur, unit_id, data)
                    if updated is None:
                        return fail("Unit not found")
                    return ok(updated)
        if method == "DELETE":
            unit_id = request_route_id(args, data)
            if not unit_id:
                return fail("unit id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    deleted = delete_unit(cur, unit_id)
                    if deleted is None:
                        return fail("Unit not found")
                    return ok(deleted)
        return fail(f"Method {method} not allowed")
    except ValidationError as e:
        return fail(str(e))