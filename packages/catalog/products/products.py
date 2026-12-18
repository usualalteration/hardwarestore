"""catalog/products - product catalog CRUD, search, filter and pagination.

Conventions (docs/BACKEND.md):
- standard envelope {"success", "data", "error"}
- boundary validation, parameterized SQL only
- one explicit transaction per write, soft delete for archive
- JSON-safe serialization: OpenWhisk serializes the return value with plain
  json.dumps, so Decimal (NUMERIC) and datetime/date (TIMESTAMP/DATE) must be
  converted before returning or the action fails to produce a response.

Server-side pricing rules (task #8):
- cost_price / reorder_level >= 0, sale_price >= 0, tax_rate 0..100
- min_sale_price >= 0 and, when set, sale_price must be >= min_sale_price
- variant prices validated the same way
- quantities (package contents, discount thresholds) are validated by the
  catalog/packages and catalog/discounts actions.
"""

import json
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

ACTION = "catalog/products"
SORTABLE = {"name", "sku", "sale_price", "created_at"}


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
    for key in ("id", "product_id"):
        value = data.get(key)
        if value not in (None, ""):
            return str(value)
    raw_path = str(args.get("__ow_path") or args.get("path") or "").strip("/")
    if not raw_path:
        return ""
    parts = [p for p in raw_path.split("/") if p]
    if not parts:
        return ""
    if "products" in parts:
        i = parts.index("products")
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
    return d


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


PRODUCT_COLUMNS = """
    p.id, p.sku, p.name, p.description,
    c.id AS category_id, c.name AS category,
    b.id AS brand_id, b.name AS brand,
    u.id AS unit_id, u.code AS unit,
    p.cost_price, p.sale_price, p.min_sale_price, p.tax_rate, p.reorder_level,
    p.shelf_location, p.has_variants, p.is_active, p.created_at,
    (SELECT pi.url FROM product_images pi
      WHERE pi.product_id = p.id AND pi.is_primary) AS image,
    (SELECT bc.code FROM barcodes bc
      WHERE bc.product_id = p.id AND bc.is_active
      ORDER BY bc.is_primary DESC, bc.id LIMIT 1) AS primary_barcode,
    (SELECT COALESCE(SUM(i.qty_on_hand - i.qty_reserved), 0) FROM inventory i
      WHERE i.product_id = p.id) AS stock
"""

PRODUCT_FROM = """
    FROM products p
    JOIN units_of_measure u ON u.id = p.unit_id
    LEFT JOIN product_categories c ON c.id = p.category_id
    LEFT JOIN brands b ON b.id = p.brand_id
"""

PRODUCT_KEYS = [
    "id", "sku", "name", "description", "category_id", "category",
    "brand_id", "brand", "unit_id", "unit", "cost_price", "sale_price",
    "min_sale_price", "tax_rate", "reorder_level", "shelf_location",
    "has_variants", "is_active", "created_at", "image", "primary_barcode",
    "stock",
]


def row_to_product(row):
    return dict(zip(PRODUCT_KEYS, row))


def list_products(cur, params):
    q = (params.get("q") or "").strip()
    code = (params.get("code") or "").strip()
    category = params.get("category")
    brand = params.get("brand")
    active = params.get("active")
    stock = (params.get("stock") or "").strip().lower()

    status = (params.get("status") or "active").strip().lower()
    if status == "archived":
        where = ["p.deleted_at IS NOT NULL"]
    elif status == "all":
        where = []
    else:
        where = ["p.deleted_at IS NULL"]
    values = []
    if q:
        where.append(
            "(p.name ILIKE %s OR p.sku ILIKE %s OR p.description ILIKE %s "
            "OR EXISTS (SELECT 1 FROM barcodes bcs WHERE bcs.product_id = p.id "
            "AND bcs.is_active AND bcs.code ILIKE %s) "
            "OR EXISTS (SELECT 1 FROM product_codes pcs WHERE pcs.product_id = p.id "
            "AND pcs.is_active AND pcs.code ILIKE %s))"
        )
        like = f"%{q}%"
        values += [like, like, like, like, like]
    if code:
        where.append(
            "(p.sku = %s "
            "OR EXISTS (SELECT 1 FROM barcodes bcs WHERE bcs.product_id = p.id "
            "AND bcs.is_active AND bcs.code = %s) "
            "OR EXISTS (SELECT 1 FROM product_codes pcs WHERE pcs.product_id = p.id "
            "AND pcs.is_active AND pcs.code = %s))"
        )
        values += [code, code, code]
    if category not in (None, ""):
        if str(category).isdigit():
            where.append("c.id = %s")
            values.append(int(category))
        else:
            where.append("lower(c.name) = lower(%s)")
            values.append(category)
    if brand not in (None, ""):
        if str(brand).isdigit():
            where.append("b.id = %s")
            values.append(int(brand))
        else:
            where.append("lower(b.name) = lower(%s)")
            values.append(brand)
    if active not in (None, ""):
        where.append("p.is_active = %s")
        values.append(str(active).lower() in ("1", "true", "yes"))
    if stock == "in":
        where.append("EXISTS (SELECT 1 FROM inventory i WHERE i.product_id = p.id AND i.qty_on_hand - i.qty_reserved > 0)")
    elif stock == "out":
        where.append("NOT EXISTS (SELECT 1 FROM inventory i WHERE i.product_id = p.id AND i.qty_on_hand - i.qty_reserved > 0)")
    elif stock == "low":
        where.append("EXISTS (SELECT 1 FROM inventory i WHERE i.product_id = p.id AND i.qty_on_hand - i.qty_reserved <= p.reorder_level)")

    order_col = params.get("sort_by", "name")
    if order_col not in SORTABLE:
        order_col = "name"
    direction = "DESC" if params.get("order_dir") == "desc" else "ASC"

    page = max(1, to_int(params.get("page", 1), "page"))
    page_size = to_int(params.get("page_size", 25), "page_size")
    page_size = min(max(1, page_size), 200)

    where_sql = (" AND ".join(where)) if where else "TRUE"
    cur.execute(f"SELECT count(*) {PRODUCT_FROM} WHERE {where_sql}", values)
    total = cur.fetchone()[0]

    cur.execute(
        f"SELECT {PRODUCT_COLUMNS} {PRODUCT_FROM} WHERE {where_sql} "
        f"ORDER BY {order_col} {direction} LIMIT %s OFFSET %s",
        values + [page_size, (page - 1) * page_size],
    )
    items = [row_to_product(r) for r in cur.fetchall()]
    return {"items": items, "total": total, "page": page, "page_size": page_size}


def get_product_detail(cur, product_id):
    cur.execute(
        f"SELECT {PRODUCT_COLUMNS} {PRODUCT_FROM} "
        "WHERE p.id = %s AND p.deleted_at IS NULL",
        (product_id,),
    )
    row = cur.fetchone()
    if not row:
        raise ValidationError("product not found")
    product = row_to_product(row)

    cur.execute(
        "SELECT id, url, alt_text, sort_order, is_primary FROM product_images "
        "WHERE product_id = %s ORDER BY sort_order, id",
        (product_id,),
    )
    product["images"] = [
        dict(zip(("id", "url", "alt_text", "sort_order", "is_primary"), r))
        for r in cur.fetchall()
    ]

    cur.execute(
        "SELECT id, sku, size, color, packaging, attributes, "
        "cost_price, sale_price FROM product_variants "
        "WHERE product_id = %s AND deleted_at IS NULL AND is_active ORDER BY id",
        (product_id,),
    )
    product["variants"] = [
        dict(zip(("id", "sku", "size", "color", "packaging", "attributes",
                  "cost_price", "sale_price"), r))
        for r in cur.fetchall()
    ]

    cur.execute(
        "SELECT id, code, symbology, is_primary FROM barcodes "
        "WHERE product_id = %s AND is_active ORDER BY id",
        (product_id,),
    )
    product["barcodes"] = [
        dict(zip(("id", "code", "symbology", "is_primary"), r))
        for r in cur.fetchall()
    ]

    cur.execute(
        "SELECT id, code, note FROM product_codes "
        "WHERE product_id = %s AND is_active ORDER BY id",
        (product_id,),
    )
    product["codes"] = [
        dict(zip(("id", "code", "note"), r)) for r in cur.fetchall()
    ]
    return product


def resolve_category(cur, value):
    if value in (None, ""):
        return None
    if str(value).isdigit():
        cur.execute("SELECT id FROM product_categories WHERE id = %s", (int(value),))
    else:
        cur.execute("SELECT id FROM product_categories WHERE lower(name) = lower(%s)", (str(value),))
    row = cur.fetchone()
    if not row:
        raise ValidationError(f"category not found: {value}")
    return row[0]


def resolve_brand(cur, value):
    if value in (None, ""):
        return None
    if str(value).isdigit():
        cur.execute("SELECT id FROM brands WHERE id = %s", (int(value),))
    else:
        cur.execute("SELECT id FROM brands WHERE lower(name) = lower(%s)", (str(value),))
    row = cur.fetchone()
    if not row:
        raise ValidationError(f"brand not found: {value}")
    return row[0]


def resolve_unit(cur, value):
    if value in (None, ""):
        raise ValidationError("unit is required (e.g. 'pc', 'box', 'kg')")
    cur.execute(
        "SELECT id FROM units_of_measure WHERE code = %s AND is_active = TRUE "
        "AND deleted_at IS NULL",
        (str(value),),
    )
    row = cur.fetchone()
    if not row:
        raise ValidationError(f"unit not found: {value}")
    return row[0]


def audit(cur, user_id, action, entity_id, details):
    cur.execute(
        "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) "
        "VALUES (%s, %s, 'product', %s, %s)",
        (user_id, action, entity_id, json.dumps(details, default=str)),
    )


def replace_images(cur, product_id, images):
    cur.execute("DELETE FROM product_images WHERE product_id = %s", (product_id,))
    for i, img in enumerate(images or []):
        if isinstance(img, dict) and img.get("url"):
            cur.execute(
                "INSERT INTO product_images (product_id, url, alt_text, sort_order, is_primary) "
                "VALUES (%s, %s, %s, %s, %s)",
                (product_id, str(img["url"]), img.get("alt_text"), i,
                 bool(img.get("is_primary")) or i == 0),
            )


def replace_barcodes(cur, product_id, barcodes):
    cur.execute("DELETE FROM barcodes WHERE product_id = %s", (product_id,))
    for i, bc in enumerate(barcodes or []):
        if isinstance(bc, dict) and bc.get("code"):
            cur.execute(
                "INSERT INTO barcodes (product_id, code, symbology, is_primary) "
                "VALUES (%s, %s, %s, %s)",
                (product_id, str(bc["code"]), bc.get("symbology", "EAN13"),
                 bool(bc.get("is_primary")) or i == 0),
            )
        elif isinstance(bc, str) and bc.strip():
            cur.execute(
                "INSERT INTO barcodes (product_id, code, symbology, is_primary) "
                "VALUES (%s, %s, %s, %s)",
                (product_id, bc.strip(), "EAN13", i == 0),
            )


def replace_codes(cur, product_id, codes):
    """Replace alternative product codes. Accepts a list of strings or of
    {code, note} objects."""
    cur.execute("DELETE FROM product_codes WHERE product_id = %s", (product_id,))
    for entry in codes or []:
        code = note = None
        if isinstance(entry, dict):
            code = entry.get("code")
            note = entry.get("note")
        elif isinstance(entry, str):
            code = entry
        if code and str(code).strip():
            cur.execute(
                "INSERT INTO product_codes (product_id, code, note) "
                "VALUES (%s, %s, %s)",
                (product_id, str(code).strip(), note),
            )


def replace_variants(cur, product_id, variants):
    cur.execute(
        "UPDATE product_variants SET deleted_at = now() WHERE product_id = %s",
        (product_id,),
    )
    for v in variants or []:
        if not isinstance(v, dict):
            continue
        cost = v.get("cost_price")
        sale = v.get("sale_price")
        cost_price = None if cost in (None, "") else to_money(cost, "variant cost_price")
        sale_price = None if sale in (None, "") else to_money(sale, "variant sale_price")
        attributes = v.get("attributes")
        if not isinstance(attributes, dict):
            attributes = {}
        # Keep size/color/packaging also visible inside attributes for older
        # clients that only read the generic map.
        for key in ("size", "color", "packaging"):
            if v.get(key) not in (None, ""):
                attributes.setdefault(key, v[key])
        cur.execute(
            "INSERT INTO product_variants (product_id, sku, size, color, packaging, "
            "attributes, cost_price, sale_price) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s) RETURNING id",
            (product_id, v.get("sku"), v.get("size"), v.get("color"),
             v.get("packaging"), json.dumps(attributes), cost_price, sale_price),
        )


def normalize_barcodes(data):
    """Accept either a `barcodes` array or a singular `barcode` field/string."""
    barcodes = data.get("barcodes")
    if barcodes in (None, ""):
        single = data.get("barcode")
        if single in (None, ""):
            return None
        return [single]
    return barcodes


def normalize_codes(data):
    """Accept `codes` array, singular `code` string, or `alt_codes` array."""
    codes = data.get("codes")
    if codes in (None, ""):
        codes = data.get("alt_codes")
    if codes in (None, ""):
        single = data.get("alt_code")
        if single in (None, ""):
            return None
        return [single]
    return codes


def validate_price_pair(sale_price, min_sale_price):
    if min_sale_price is not None and sale_price is not None \
            and sale_price < min_sale_price:
        raise ValidationError(
            f"sale_price ({sale_price}) must be >= min_sale_price ({min_sale_price})"
        )


def create_product(cur, data, user_id):
    require(data, "sku", "name")
    sku = str(data["sku"]).strip().upper()
    name = str(data["name"]).strip()
    if len(sku) > 64 or len(name) > 200:
        raise ValidationError("sku/name too long")

    category_id = resolve_category(cur, data.get("category_id") or data.get("category"))
    brand_id = resolve_brand(cur, data.get("brand_id") or data.get("brand"))
    unit_id = resolve_unit(cur, data.get("unit") or data.get("unit_code"))
    cost_price = to_money(data.get("cost_price", 0), "cost_price")
    sale_price = to_money(data.get("sale_price", 0), "sale_price")
    min_sale_price = to_money(data.get("min_sale_price", 0), "min_sale_price")
    validate_price_pair(sale_price, min_sale_price)
    tax_rate = to_money(data.get("tax_rate", 22), "tax_rate")
    if tax_rate > 100:
        raise ValidationError("tax_rate must be <= 100")
    reorder_level = to_money(data.get("reorder_level", 0), "reorder_level")

    cur.execute(
        "INSERT INTO products (sku, name, description, category_id, brand_id, "
        "unit_id, cost_price, sale_price, min_sale_price, tax_rate, "
        "reorder_level, shelf_location) "
        "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id",
        (sku, name, data.get("description"), category_id, brand_id, unit_id,
         cost_price, sale_price, min_sale_price, tax_rate, reorder_level,
         data.get("shelf_location") or data.get("location")),
    )
    product_id = cur.fetchone()[0]

    replace_images(cur, product_id, data.get("images"))
    replace_barcodes(cur, product_id, normalize_barcodes(data))
    codes = normalize_codes(data)
    if codes is not None:
        replace_codes(cur, product_id, codes)
    variants = data.get("variants")
    if variants:
        replace_variants(cur, product_id, variants)
        cur.execute("UPDATE products SET has_variants = TRUE WHERE id = %s", (product_id,))

    audit(cur, user_id, "product.create", product_id, {"sku": sku, "name": name})
    log("product created", id=product_id, sku=sku)
    return product_id


def update_product(cur, product_id, data, user_id):
    fields, values = [], []
    if "name" in data:
        fields.append("name = %s")
        values.append(str(data["name"]).strip())
    if "sku" in data:
        fields.append("sku = %s")
        values.append(str(data["sku"]).strip().upper())
    if "description" in data:
        fields.append("description = %s")
        values.append(data["description"])
    if "cost_price" in data:
        fields.append("cost_price = %s")
        values.append(to_money(data["cost_price"], "cost_price"))
    if "sale_price" in data:
        fields.append("sale_price = %s")
        values.append(to_money(data["sale_price"], "sale_price"))
    if "min_sale_price" in data:
        fields.append("min_sale_price = %s")
        values.append(to_money(data["min_sale_price"], "min_sale_price"))
    if "tax_rate" in data:
        tax_rate = to_money(data["tax_rate"], "tax_rate")
        if tax_rate > 100:
            raise ValidationError("tax_rate must be <= 100")
        fields.append("tax_rate = %s")
        values.append(tax_rate)
    if "reorder_level" in data:
        fields.append("reorder_level = %s")
        values.append(to_money(data["reorder_level"], "reorder_level"))
    if "shelf_location" in data or "location" in data:
        fields.append("shelf_location = %s")
        values.append(data.get("shelf_location") or data.get("location"))
    if "is_active" in data:
        fields.append("is_active = %s")
        values.append(bool(data["is_active"]))
    if "category" in data or "category_id" in data:
        fields.append("category_id = %s")
        values.append(resolve_category(cur, data.get("category_id") or data.get("category")))
    if "brand" in data or "brand_id" in data:
        fields.append("brand_id = %s")
        values.append(resolve_brand(cur, data.get("brand_id") or data.get("brand")))
    if "unit" in data or "unit_code" in data:
        fields.append("unit_id = %s")
        values.append(resolve_unit(cur, data.get("unit") or data.get("unit_code")))

    # Cross-field price validation against the stored row.
    if "sale_price" in data or "min_sale_price" in data:
        cur.execute(
            "SELECT sale_price, min_sale_price FROM products "
            "WHERE id = %s AND deleted_at IS NULL",
            (product_id,),
        )
        row = cur.fetchone()
        if not row:
            raise ValidationError("product not found")
        sale_price, min_sale_price = row[0], row[1]
        if "sale_price" in data:
            sale_price = to_money(data["sale_price"], "sale_price")
        if "min_sale_price" in data:
            min_sale_price = to_money(data["min_sale_price"], "min_sale_price")
        validate_price_pair(sale_price, min_sale_price)

    has_sub_resources = any(
        k in data for k in ("images", "barcodes", "barcode", "codes",
                            "alt_codes", "alt_code", "variants")
    )
    if not fields and not has_sub_resources:
        raise ValidationError("no updatable fields provided")

    fields.append("updated_at = now()")
    values.append(product_id)
    cur.execute(
        f"UPDATE products SET {', '.join(fields)} WHERE id = %s AND deleted_at IS NULL",
        values,
    )
    if cur.rowcount == 0:
        raise ValidationError("product not found")

    if "images" in data:
        replace_images(cur, product_id, data["images"])
    if "barcodes" in data or "barcode" in data:
        replace_barcodes(cur, product_id, normalize_barcodes(data))
    codes = normalize_codes(data)
    if codes is not None:
        replace_codes(cur, product_id, codes)
    if "variants" in data:
        replace_variants(cur, product_id, data["variants"])
        cur.execute("UPDATE products SET has_variants = TRUE WHERE id = %s", (product_id,))

    audit(cur, user_id, "product.update", product_id, {"fields": [f.split(" ")[0] for f in fields]})
    log("product updated", id=product_id)


def delete_product(cur, product_id, user_id, purge=False):
    """Soft-archive the product, or permanently delete it when purge=True.

    A purge is only allowed when the product has no transactional history
    (movements, sale/return/quote/PO/GRN lines); otherwise the client is
    told to archive instead. Owned rows (images, variants, barcodes, codes,
    packages, inventory stock) are removed with the product via cascade or
    explicitly.
    """
    if not purge:
        cur.execute(
            "UPDATE products SET deleted_at = now(), is_active = FALSE "
            "WHERE id = %s AND deleted_at IS NULL",
            (product_id,),
        )
        if cur.rowcount == 0:
            raise ValidationError("product not found")
        audit(cur, user_id, "product.delete", product_id, {})
        log("product archived", id=product_id)
        return {"archived": product_id}

    cur.execute(
        "SELECT id FROM products WHERE id = %s AND deleted_at IS NULL",
        (product_id,),
    )
    if not cur.fetchone():
        cur.execute("SELECT id FROM products WHERE id = %s", (product_id,))
        if not cur.fetchone():
            raise ValidationError("product not found")
        raise ValidationError(
            "product is already archived; restore it before deleting")

    history = []
    checks = [
        ("inventory_movements", "stock movements"),
        ("sale_items", "sales"),
        ("return_items", "returns"),
        ("quote_items", "quotes"),
        ("purchase_order_items", "purchase orders"),
        ("goods_receipt_items", "goods receipts"),
    ]
    for table, label in checks:
        cur.execute(f"SELECT 1 FROM {table} WHERE product_id = %s LIMIT 1", (product_id,))
        if cur.fetchone():
            history.append(label)
    if history:
        raise ValidationError(
            "product has history (" + ", ".join(history) + ") "
            "and cannot be deleted; archive it instead to keep the history intact")

    # Owned stock state; safe to drop together with the product.
    cur.execute("DELETE FROM inventory WHERE product_id = %s", (product_id,))
    # Images, variants, barcodes, codes and packages follow via ON DELETE CASCADE.
    cur.execute("DELETE FROM products WHERE id = %s", (product_id,))
    audit(cur, user_id, "product.purge", product_id, {})
    log("product deleted permanently", id=product_id)
    return {"deleted": product_id, "purged": True}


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
                    return ok(get_product_detail(cur, to_int(route_id, "id")))
                return ok(list_products(cur, data))

        if method == "POST":
            with conn.transaction():
                with conn.cursor() as cur:
                    product_id = create_product(cur, data, user_id)
                    return ok(get_product_detail(cur, product_id))

        if method == "PUT":
            route_id = request_route_id(args, data)
            if not route_id or not route_id.isdigit():
                raise ValidationError("product id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    product_id = to_int(route_id, "id")
                    update_product(cur, product_id, data, user_id)
                    return ok(get_product_detail(cur, product_id))

        if method == "DELETE":
            route_id = request_route_id(args, data)
            if not route_id or not route_id.isdigit():
                raise ValidationError("product id is required")
            purge = data.get("purge") in (True, "true", "1", 1)
            with conn.transaction():
                with conn.cursor() as cur:
                    product_id = to_int(route_id, "id")
                    result = delete_product(cur, product_id, user_id, purge=purge)
                    return ok(result)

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