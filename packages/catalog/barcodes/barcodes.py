"""Catalog: barcodes (EAN13 / CODE128 / QR / other) attached to products or
variants.

Besides CRUD, this action exposes a scan lookup used by the point-of-sale:
`GET /api/my/catalog/barcodes?code=<code>` resolves an active barcode to its
product (and variant, if any).

Routes (all under /api/my/catalog/barcodes):
    GET    ?q=&product_id=&variant_id=&is_active=&page=&limit=   list/search
    GET    ?code=<code>            scan lookup -> product + variant
    GET    /<id>                   detail
    POST                          create
    PUT    /<id>                   update
    DELETE /<id>                   remove

Responses use the {success, data, error} envelope; Decimal/datetime are
serialised to JSON-native types for the OpenWhisk runtime.
"""
import json
from datetime import datetime, date
from decimal import Decimal

ACTION = "catalog/barcodes"
SYMBOLIES = ("EAN13", "CODE128", "QR", "OTHER")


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
    for key in ("id", "barcode_id"):
        value = data.get(key)
        if value not in (None, ""):
            return str(value)
    raw_path = str(args.get("__ow_path") or args.get("path") or "").strip("/")
    if not raw_path:
        return ""
    parts = [p for p in raw_path.split("/") if p]
    if not parts:
        return ""
    if "barcodes" in parts:
        i = parts.index("barcodes")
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
    b.id, b.product_id, b.variant_id, b.code, b.symbology, b.is_primary,
    b.is_active, b.created_at, p.sku, p.name
"""
SORTABLE = {
    "code": "b.code",
    "created_at": "b.created_at",
    "id": "b.id",
}


def _row(item):
    return {
        "id": item[0], "product_id": item[1], "variant_id": item[2],
        "code": item[3], "symbology": item[4], "is_primary": item[5],
        "is_active": item[6], "created_at": item[7],
        "product_sku": item[8], "product_name": item[9],
    }


def list_barcodes(cur, params):
    where = ["p.deleted_at IS NULL"]
    args = []
    q = text(params.get("q"))
    if q:
        where.append("b.code ILIKE %s")
        args.append(f"%{q}%")
    if params.get("product_id") not in (None, ""):
        where.append("b.product_id = %s")
        args.append(int_or(params.get("product_id")))
    if params.get("variant_id") not in (None, ""):
        where.append("b.variant_id = %s")
        args.append(int_or(params.get("variant_id")))
    if params.get("is_active") not in (None, ""):
        where.append("b.is_active = %s")
        args.append(bool_or(params.get("is_active"), True))
    where_sql = (" AND ".join(where)) if where else "TRUE"

    total = cur.execute(
        f"SELECT COUNT(*) FROM barcodes b JOIN products p ON p.id = b.product_id "
        f"WHERE {where_sql}",
        args,
    ).fetchone()[0]
    limit = min(max(int_or(params.get("limit"), 50), 1), 200)
    page = max(int_or(params.get("page"), 1), 1)
    offset = (page - 1) * limit
    sort = SORTABLE.get(text(params.get("sort_by")) or "code", "b.code")
    direction = "DESC" if (text(params.get("sort_dir")) or "asc").lower() == "desc" else "ASC"
    rows = cur.execute(
        f"SELECT {COLUMNS} FROM barcodes b JOIN products p ON p.id = b.product_id "
        f"WHERE {where_sql} ORDER BY {sort} {direction}, b.id ASC "
        f"LIMIT %s OFFSET %s",
        args + [limit, offset],
    ).fetchall()
    return {
        "total": total, "page": page, "limit": limit,
        "items": [_row(r) for r in rows],
    }


def get_barcode(cur, barcode_id):
    row = cur.execute(
        f"SELECT {COLUMNS} FROM barcodes b JOIN products p ON p.id = b.product_id "
        "WHERE b.id = %s",
        (barcode_id,),
    ).fetchone()
    if not row:
        return None
    return _row(row)


def lookup_by_code(cur, code):
    """Resolve an active barcode (or, as a fallback, an alternative product
    code) to its product (and variant). Used by the POS and by barcode
    scanners that behave like keyboard input devices."""
    row = cur.execute(
        f"SELECT {COLUMNS} FROM barcodes b JOIN products p ON p.id = b.product_id "
        "WHERE b.code = %s AND b.is_active = TRUE AND p.deleted_at IS NULL",
        (code,),
    ).fetchone()
    if not row:
        # Fallback: alternative product codes (manufacturer refs, aliases).
        alt = cur.execute(
            "SELECT pc.id, pc.product_id, p.sku, p.name FROM product_codes pc "
            "JOIN products p ON p.id = pc.product_id "
            "WHERE pc.code = %s AND pc.is_active = TRUE AND p.deleted_at IS NULL",
            (code,),
        ).fetchone()
        if alt:
            price = cur.execute(
                "SELECT sale_price, min_sale_price, is_active FROM products "
                "WHERE id = %s",
                (alt[1],),
            ).fetchone()
            return {
                "barcode": None,
                "matched": "product_code",
                "product_code": {"id": alt[0], "code": code},
                "product": {
                    "id": alt[1], "sku": alt[2], "name": alt[3],
                    "sale_price": price[0] if price else None,
                    "min_sale_price": price[1] if price else None,
                    "is_active": price[2] if price else None,
                },
                "variant": None,
            }
        return None
    result = {
        "barcode": _row(row),
        "matched": "barcode",
        "product": {
            "id": row[1], "sku": row[8], "name": row[9],
            "sale_price": None, "min_sale_price": None, "is_active": None,
        },
        "variant": None,
    }
    price = cur.execute(
        "SELECT sale_price, min_sale_price, is_active FROM products WHERE id = %s",
        (row[1],),
    ).fetchone()
    if price:
        result["product"]["sale_price"] = price[0]
        result["product"]["min_sale_price"] = price[1]
        result["product"]["is_active"] = price[2]
    if row[2]:
        variant = cur.execute(
            "SELECT id, sku, attributes, sale_price, is_active "
            "FROM product_variants WHERE id = %s AND deleted_at IS NULL",
            (row[2],),
        ).fetchone()
        if variant:
            result["variant"] = {
                "id": variant[0], "sku": variant[1], "attributes": variant[2],
                "sale_price": variant[3], "is_active": variant[4],
            }
    return result


# --- helpers --------------------------------------------------------------------------

def _product_exists(cur, product_id):
    row = cur.execute(
        "SELECT id FROM products WHERE id = %s AND deleted_at IS NULL",
        (product_id,),
    ).fetchone()
    return bool(row)


def _variant_belongs(cur, variant_id, product_id):
    row = cur.execute(
        "SELECT id FROM product_variants WHERE id = %s AND product_id = %s "
        "AND deleted_at IS NULL",
        (variant_id, product_id),
    ).fetchone()
    return bool(row)


def _ensure_code_free(cur, code, exclude_id=None):
    sql = "SELECT id FROM barcodes WHERE code = %s AND is_active = TRUE"
    args = [code]
    if exclude_id is not None:
        sql += " AND id <> %s"
        args.append(exclude_id)
    if cur.execute(sql, args).fetchone():
        raise ValidationError(f"barcode '{code}' is already in use")


def _clear_primary(cur, product_id, keep_id=None):
    sql = "UPDATE barcodes SET is_primary = FALSE WHERE product_id = %s AND is_primary = TRUE"
    args = [product_id]
    if keep_id is not None:
        sql += " AND id <> %s"
        args.append(keep_id)
    cur.execute(sql, args)


# --- mutations ------------------------------------------------------------------------

def create_barcode(cur, data):
    code = text(data.get("code"))
    if not code:
        raise ValidationError("code is required")
    product_id = data.get("product_id")
    if product_id in (None, ""):
        raise ValidationError("product_id is required")
    product_id = int_or(product_id)
    if not _product_exists(cur, product_id):
        raise ValidationError("product not found")
    variant_id = data.get("variant_id")
    if variant_id not in (None, ""):
        variant_id = int_or(variant_id)
        if not _variant_belongs(cur, variant_id, product_id):
            raise ValidationError("variant does not belong to this product")
    else:
        variant_id = None
    symbology = text(data.get("symbology")) or "EAN13"
    if symbology not in SYMBOLIES:
        raise ValidationError(f"symbology must be one of {', '.join(SYMBOLIES)}")
    _ensure_code_free(cur, code)
    is_primary = bool_or(data.get("is_primary"), False)
    row = cur.execute(
        "INSERT INTO barcodes (product_id, variant_id, code, symbology, is_primary, is_active) "
        "VALUES (%s, %s, %s, %s, %s, %s) RETURNING id",
        (product_id, variant_id, code, symbology, is_primary,
         bool_or(data.get("is_active"), True)),
    ).fetchone()
    if is_primary:
        _clear_primary(cur, product_id, keep_id=row[0])
    return get_barcode(cur, row[0])


def update_barcode(cur, barcode_id, data):
    current = get_barcode(cur, barcode_id)
    if not current:
        return None
    product_id = current["product_id"]
    variant_id = current["variant_id"]
    code = current["code"]
    symbology = current["symbology"]
    is_primary = current["is_primary"]

    if "product_id" in data and data.get("product_id") not in (None, ""):
        new_product = int_or(data.get("product_id"))
        if not _product_exists(cur, new_product):
            raise ValidationError("product not found")
        product_id = new_product
        variant_id = None
    if "variant_id" in data:
        if data.get("variant_id") in (None, ""):
            variant_id = None
        else:
            variant_id = int_or(data.get("variant_id"))
            if not _variant_belongs(cur, variant_id, product_id):
                raise ValidationError("variant does not belong to this product")
    if "code" in data:
        new_code = text(data.get("code"))
        if not new_code:
            raise ValidationError("code cannot be empty")
        _ensure_code_free(cur, new_code, exclude_id=barcode_id)
        code = new_code
    if "symbology" in data:
        new_symbology = text(data.get("symbology"))
        if new_symbology not in SYMBOLIES:
            raise ValidationError(f"symbology must be one of {', '.join(SYMBOLIES)}")
        symbology = new_symbology
    if "is_primary" in data:
        is_primary = bool_or(data.get("is_primary"), False)
    is_active = bool_or(data.get("is_active"), current["is_active"]) if "is_active" in data else current["is_active"]

    cur.execute(
        "UPDATE barcodes SET product_id = %s, variant_id = %s, code = %s, "
        "symbology = %s, is_primary = %s, is_active = %s WHERE id = %s",
        (product_id, variant_id, code, symbology, is_primary, is_active, barcode_id),
    )
    if is_primary:
        _clear_primary(cur, product_id, keep_id=barcode_id)
    return get_barcode(cur, barcode_id)


def delete_barcode(cur, barcode_id):
    current = get_barcode(cur, barcode_id)
    if not current:
        return None
    cur.execute("DELETE FROM barcodes WHERE id = %s", (barcode_id,))
    return {"id": barcode_id, "deleted": True}


# --- router ---------------------------------------------------------------------------

def main(args, ctx=None):
    if not ctx or not hasattr(ctx, "POSTGRESQL"):
        return fail("Database not configured")
    conn = ctx.POSTGRESQL
    method = request_method(args)
    data = request_data(args)
    try:
        if method == "GET":
            scan_code = text(data.get("code"))
            route_id = request_route_id(args, data)
            with conn.cursor() as cur:
                if scan_code and not route_id:
                    found = lookup_by_code(cur, scan_code)
                    if found is None:
                        return fail("No active barcode matches that code")
                    return ok(found)
                if route_id:
                    detail = get_barcode(cur, route_id)
                    if detail is None:
                        return fail("Barcode not found")
                    return ok(detail)
                return ok(list_barcodes(cur, data))
        if method == "POST":
            with conn.transaction():
                with conn.cursor() as cur:
                    return ok(create_barcode(cur, data))
        if method in ("PUT", "PATCH"):
            barcode_id = request_route_id(args, data)
            if not barcode_id:
                return fail("barcode id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    updated = update_barcode(cur, barcode_id, data)
                    if updated is None:
                        return fail("Barcode not found")
                    return ok(updated)
        if method == "DELETE":
            barcode_id = request_route_id(args, data)
            if not barcode_id:
                return fail("barcode id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    deleted = delete_barcode(cur, barcode_id)
                    if deleted is None:
                        return fail("Barcode not found")
                    return ok(deleted)
        return fail(f"Method {method} not allowed")
    except ValidationError as e:
        return fail(str(e))