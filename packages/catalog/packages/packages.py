"""Catalog: predefined product packages (task #8).

A package is a sellable bundle of one or more products (or of a single
product in a predefined pack, e.g. "box of 10"). Products remain sellable
individually; packages are an additional, predefined sales option.

Routes (all under /api/my/catalog/packages):
    GET    ?q=&is_active=&page=&limit=   list/search
    GET    /<id>                         detail (contents resolved)
    POST                                   create
    PUT    /<id>                         update
    DELETE /<id>                         archive

`contents` is a JSON array of {product_id, variant_id?, qty} objects.
Quantities and referenced products/variants are validated server-side.

Responses use the {success, data, error} envelope; Decimal/datetime are
serialised to JSON-native types for the OpenWhisk runtime.
"""
import json
from datetime import datetime, date
from decimal import Decimal, InvalidOperation

ACTION = "catalog/packages"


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
    for key in ("id", "package_id"):
        value = data.get(key)
        if value not in (None, ""):
            return str(value)
    raw_path = str(args.get("__ow_path") or args.get("path") or "").strip("/")
    if not raw_path:
        return ""
    parts = [p for p in raw_path.split("/") if p]
    if not parts:
        return ""
    if "packages" in parts:
        i = parts.index("packages")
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


def decimal_or(value, field, minimum=None, maximum=None):
    if value in (None, ""):
        return None
    try:
        d = Decimal(str(value))
    except InvalidOperation:
        raise ValidationError(f"{field} must be a number")
    if minimum is not None and d < minimum:
        raise ValidationError(f"{field} must be >= {minimum}")
    if maximum is not None and d > maximum:
        raise ValidationError(f"{field} must be <= {maximum}")
    return d


# --- contents validation ---------------------------------------------------------------

def validate_contents(cur, contents):
    """Validate and normalise the package contents array.

    Accepts [{product_id, variant_id?, qty}] or a JSON string of the same.
    Returns (normalised_list, total_cost) where total_cost is the sum of the
    referenced products' current cost_price * qty (informational only).
    """
    if isinstance(contents, str):
        try:
            contents = json.loads(contents)
        except Exception:
            raise ValidationError("contents must be a JSON array")
    if not isinstance(contents, list) or not contents:
        raise ValidationError("contents must be a non-empty array of "
                              "{product_id, variant_id?, qty} objects")

    normalised, total_cost = [], Decimal("0")
    for i, entry in enumerate(contents):
        if not isinstance(entry, dict):
            raise ValidationError(f"contents[{i}] must be an object")
        field = f"contents[{i}]"
        product_id = int_or(entry.get("product_id"), None)
        if not product_id:
            raise ValidationError(f"{field}.product_id is required")
        qty = decimal_or(entry.get("qty"), f"{field}.qty",
                         minimum=Decimal("0.001"))
        if qty is None:
            raise ValidationError(f"{field}.qty is required and must be > 0")
        variant_id = entry.get("variant_id")
        if variant_id not in (None, ""):
            variant_id = int_or(variant_id)
            belongs = cur.execute(
                "SELECT id FROM product_variants WHERE id = %s AND product_id = %s "
                "AND deleted_at IS NULL AND is_active = TRUE",
                (variant_id, product_id),
            ).fetchone()
            if not belongs:
                raise ValidationError(
                    f"{field}.variant_id does not belong to product {product_id}")
        else:
            variant_id = None

        product = cur.execute(
            "SELECT id, sku, name, cost_price, sale_price, unit_id, is_active, "
            "deleted_at FROM products WHERE id = %s",
            (product_id,),
        ).fetchone()
        if not product or product[7] is not None:
            raise ValidationError(f"{field}.product_id: product not found")
        if not product[6]:
            raise ValidationError(
                f"product {product_id} ({product[1]}) is not active")

        unit = cur.execute(
            "SELECT code FROM units_of_measure WHERE id = %s", (product[5],)
        ).fetchone()
        total_cost += Decimal(str(product[3])) * qty
        normalised.append({
            "product_id": product_id,
            "variant_id": variant_id,
            "qty": float(qty),
            "sku": product[1],
            "name": product[2],
            "unit": unit[0] if unit else None,
        })
    return normalised, total_cost


# --- queries --------------------------------------------------------------------------

COLUMNS = """
    pk.id, pk.sku, pk.name, pk.description, pk.contents, pk.sale_price,
    pk.tax_rate, pk.is_active, pk.created_at, pk.updated_at
"""
SORTABLE = {
    "name": "lower(pk.name)",
    "sale_price": "pk.sale_price",
    "created_at": "pk.created_at",
    "id": "pk.id",
}


def _row(item):
    return {
        "id": item[0], "sku": item[1], "name": item[2], "description": item[3],
        "contents": item[4], "sale_price": item[5], "tax_rate": item[6],
        "is_active": item[7], "created_at": item[8], "updated_at": item[9],
    }


def list_packages(cur, params):
    where = ["pk.deleted_at IS NULL"]
    args = []
    q = text(params.get("q"))
    if q:
        where.append("(pk.name ILIKE %s OR pk.sku ILIKE %s OR pk.description ILIKE %s)")
        args += [f"%{q}%", f"%{q}%", f"%{q}%"]
    if params.get("is_active") not in (None, ""):
        where.append("pk.is_active = %s")
        args.append(bool_or(params.get("is_active"), True))
    where_sql = (" AND ".join(where)) if where else "TRUE"

    total = cur.execute(
        f"SELECT COUNT(*) FROM product_packages pk WHERE {where_sql}", args
    ).fetchone()[0]
    limit = min(max(int_or(params.get("limit"), 50), 1), 200)
    page = max(int_or(params.get("page"), 1), 1)
    offset = (page - 1) * limit
    sort = SORTABLE.get(text(params.get("sort_by")) or "name", "lower(pk.name)")
    direction = "DESC" if (text(params.get("sort_dir")) or "asc").lower() == "desc" else "ASC"
    rows = cur.execute(
        f"SELECT {COLUMNS} FROM product_packages pk WHERE {where_sql} "
        f"ORDER BY {sort} {direction}, pk.id ASC LIMIT %s OFFSET %s",
        args + [limit, offset],
    ).fetchall()
    items = []
    for r in rows:
        item = _row(r)
        item["contents"] = resolve_contents(cur, item["contents"])
        items.append(item)
    return {
        "total": total, "page": page, "limit": limit,
        "items": items,
    }


def resolve_contents(cur, contents):
    """Enrich stored contents with current product names/prices (read path)."""
    resolved = []
    for entry in contents or []:
        if not isinstance(entry, dict):
            continue
        item = dict(entry)
        product_id = entry.get("product_id")
        if product_id:
            product = cur.execute(
                "SELECT p.sku, p.name, p.cost_price, p.sale_price, u.code "
                "FROM products p JOIN units_of_measure u ON u.id = p.unit_id "
                "WHERE p.id = %s",
                (product_id,),
            ).fetchone()
            if product:
                item["sku"] = product[0]
                item["name"] = product[1]
                item["cost_price"] = product[2]
                item["sale_price"] = product[3]
                item["unit"] = product[4]
        resolved.append(item)
    return resolved


def get_package(cur, package_id):
    row = cur.execute(
        f"SELECT {COLUMNS} FROM product_packages pk "
        "WHERE pk.id = %s AND pk.deleted_at IS NULL",
        (package_id,),
    ).fetchone()
    if not row:
        return None
    item = _row(row)
    item["contents"] = resolve_contents(cur, item["contents"])
    return item


def _ensure_sku_free(cur, sku, exclude_id=None):
    sql = ("SELECT id FROM product_packages "
           "WHERE upper(sku) = upper(%s) AND deleted_at IS NULL")
    args = [sku]
    if exclude_id is not None:
        sql += " AND id <> %s"
        args.append(exclude_id)
    if cur.execute(sql, args).fetchone():
        raise ValidationError(f"package sku '{sku}' already exists")


# --- mutations ------------------------------------------------------------------------

def create_package(cur, data):
    name = text(data.get("name"))
    if not name:
        raise ValidationError("name is required")
    sku = text(data.get("sku"))
    if sku:
        _ensure_sku_free(cur, sku)
    sale_price = decimal_or(data.get("sale_price", 0), "sale_price",
                            minimum=Decimal("0"))
    tax_rate = decimal_or(data.get("tax_rate", 22), "tax_rate",
                          minimum=Decimal("0"), maximum=Decimal("100"))
    contents, total_cost = validate_contents(cur, data.get("contents"))

    row = cur.execute(
        "INSERT INTO product_packages (sku, name, description, contents, "
        "sale_price, tax_rate, is_active) VALUES (%s, %s, %s, %s, %s, %s, %s) "
        "RETURNING id",
        (sku, name, text(data.get("description")),
         json.dumps([{k: v for k, v in c.items()
                      if k in ("product_id", "variant_id", "qty")} for c in contents]),
         sale_price, tax_rate, bool_or(data.get("is_active"), True)),
    ).fetchone()
    result = get_package(cur, row[0])
    result["contents_cost"] = float(total_cost)
    return result


def update_package(cur, package_id, data):
    current = get_package(cur, package_id)
    if not current:
        return None
    fields, args = [], []
    if "name" in data:
        name = text(data.get("name"))
        if not name:
            raise ValidationError("name cannot be empty")
        fields.append("name = %s")
        args.append(name)
    if "sku" in data:
        sku = text(data.get("sku"))
        if sku:
            _ensure_sku_free(cur, sku, exclude_id=package_id)
        fields.append("sku = %s")
        args.append(sku)
    if "description" in data:
        fields.append("description = %s")
        args.append(text(data.get("description")))
    if "sale_price" in data:
        fields.append("sale_price = %s")
        args.append(decimal_or(data.get("sale_price"), "sale_price",
                               minimum=Decimal("0")))
    if "tax_rate" in data:
        fields.append("tax_rate = %s")
        args.append(decimal_or(data.get("tax_rate"), "tax_rate",
                               minimum=Decimal("0"), maximum=Decimal("100")))
    if "is_active" in data:
        fields.append("is_active = %s")
        args.append(bool_or(data.get("is_active"), True))

    total_cost = None
    if "contents" in data:
        contents, total_cost = validate_contents(cur, data.get("contents"))
        fields.append("contents = %s")
        args.append(json.dumps(
            [{k: v for k, v in c.items()
              if k in ("product_id", "variant_id", "qty")} for c in contents]))

    if not fields:
        return current
    args.append(package_id)
    cur.execute(
        f"UPDATE product_packages SET {', '.join(fields)}, updated_at = now() "
        "WHERE id = %s AND deleted_at IS NULL",
        args,
    )
    result = get_package(cur, package_id)
    if total_cost is not None:
        result["contents_cost"] = float(total_cost)
    return result


def delete_package(cur, package_id):
    current = get_package(cur, package_id)
    if not current:
        return None
    cur.execute(
        "UPDATE product_packages SET deleted_at = now(), is_active = FALSE, "
        "updated_at = now() WHERE id = %s",
        (package_id,),
    )
    return {"id": package_id, "archived": True}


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
                    detail = get_package(cur, route_id)
                    if detail is None:
                        return fail("Package not found")
                    return ok(detail)
                return ok(list_packages(cur, data))
        if method == "POST":
            with conn.transaction():
                with conn.cursor() as cur:
                    return ok(create_package(cur, data))
        if method in ("PUT", "PATCH"):
            package_id = request_route_id(args, data)
            if not package_id:
                return fail("package id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    updated = update_package(cur, package_id, data)
                    if updated is None:
                        return fail("Package not found")
                    return ok(updated)
        if method == "DELETE":
            package_id = request_route_id(args, data)
            if not package_id:
                return fail("package id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    deleted = delete_package(cur, package_id)
                    if deleted is None:
                        return fail("Package not found")
                    return ok(deleted)
        return fail(f"Method {method} not allowed")
    except ValidationError as e:
        return fail(str(e))