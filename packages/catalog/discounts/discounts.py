"""Catalog: discount rules (task #8).

Discount rules apply percentage or fixed-amount discounts scoped to all
products, a single product, a category, or a brand, optionally gated by
minimum quantity / minimum amount and a validity window.

Routes (all under /api/my/catalog/discounts):
    GET    ?q=&scope=&is_active=&page=&limit=        list/search
    GET    ?evaluate=1&product_id=&qty=&amount=      best applicable discount
    GET    /<id>                                     detail
    POST                                       create
    PUT    /<id>                                     update
    DELETE /<id>                                     archive

Evaluation is server-side: quantities and amounts are validated here, and the
POS/sales layer only consumes the computed result.

Responses use the {success, data, error} envelope; Decimal/datetime are
serialised to JSON-native types for the OpenWhisk runtime.
"""
import json
from datetime import datetime, date
from decimal import Decimal, InvalidOperation

ACTION = "catalog/discounts"
KINDS = ("percent", "fixed")
SCOPES = ("all", "product", "category", "brand")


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
    for key in ("id", "discount_id", "rule_id"):
        value = data.get(key)
        if value not in (None, ""):
            return str(value)
    raw_path = str(args.get("__ow_path") or args.get("path") or "").strip("/")
    if not raw_path:
        return ""
    parts = [p for p in raw_path.split("/") if p]
    if not parts:
        return ""
    if "discounts" in parts:
        i = parts.index("discounts")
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


def date_or(value, field):
    if value in (None, ""):
        return None
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        raise ValidationError(f"{field} must be a date (YYYY-MM-DD)")


# --- queries --------------------------------------------------------------------------

COLUMNS = """
    r.id, r.name, r.kind, r.scope, r.product_id, r.category_id, r.brand_id,
    r.value, r.min_qty, r.min_amount, r.valid_from, r.valid_until,
    r.is_active, r.created_at, r.updated_at,
    p.sku, p.name, c.name, b.name
"""
SORTABLE = {
    "name": "lower(r.name)",
    "value": "r.value",
    "created_at": "r.created_at",
    "id": "r.id",
}


def _row(item):
    return {
        "id": item[0], "name": item[1], "kind": item[2], "scope": item[3],
        "product_id": item[4], "category_id": item[5], "brand_id": item[6],
        "value": item[7], "min_qty": item[8], "min_amount": item[9],
        "valid_from": item[10], "valid_until": item[11],
        "is_active": item[12], "created_at": item[13], "updated_at": item[14],
        "product_sku": item[15], "product_name": item[16],
        "category_name": item[17], "brand_name": item[18],
    }


def list_rules(cur, params):
    where = ["r.deleted_at IS NULL"]
    args = []
    q = text(params.get("q"))
    if q:
        where.append("r.name ILIKE %s")
        args.append(f"%{q}%")
    scope = text(params.get("scope"))
    if scope:
        if scope not in SCOPES:
            raise ValidationError(f"scope must be one of {', '.join(SCOPES)}")
        where.append("r.scope = %s")
        args.append(scope)
    if params.get("is_active") not in (None, ""):
        where.append("r.is_active = %s")
        args.append(bool_or(params.get("is_active"), True))
    where_sql = (" AND ".join(where)) if where else "TRUE"

    from_sql = (
        "FROM discount_rules r "
        "LEFT JOIN products p ON p.id = r.product_id "
        "LEFT JOIN product_categories c ON c.id = r.category_id "
        "LEFT JOIN brands b ON b.id = r.brand_id "
    )
    total = cur.execute(
        f"SELECT COUNT(*) {from_sql}WHERE {where_sql}", args
    ).fetchone()[0]
    limit = min(max(int_or(params.get("limit"), 50), 1), 200)
    page = max(int_or(params.get("page"), 1), 1)
    offset = (page - 1) * limit
    sort = SORTABLE.get(text(params.get("sort_by")) or "name", "lower(r.name)")
    direction = "DESC" if (text(params.get("sort_dir")) or "asc").lower() == "desc" else "ASC"
    rows = cur.execute(
        f"SELECT {COLUMNS} {from_sql}WHERE {where_sql} "
        f"ORDER BY {sort} {direction}, r.id ASC LIMIT %s OFFSET %s",
        args + [limit, offset],
    ).fetchall()
    return {
        "total": total, "page": page, "limit": limit,
        "items": [_row(r) for r in rows],
    }


def get_rule(cur, rule_id):
    row = cur.execute(
        f"SELECT {COLUMNS} FROM discount_rules r "
        "LEFT JOIN products p ON p.id = r.product_id "
        "LEFT JOIN product_categories c ON c.id = r.category_id "
        "LEFT JOIN brands b ON b.id = r.brand_id "
        "WHERE r.id = %s AND r.deleted_at IS NULL",
        (rule_id,),
    ).fetchone()
    if not row:
        return None
    return _row(row)


# --- validation -----------------------------------------------------------------------

def validate_rule_fields(cur, data, current=None):
    """Validate/normalise rule fields; returns a dict of column -> value for
    the fields present in `data` (or `current` when validating a full row)."""
    current = current or {}
    out = {}

    name = text(data.get("name"))
    if name is None:
        name = current.get("name")
    if not name:
        raise ValidationError("name is required")
    out["name"] = name

    kind = text(data.get("kind")) or current.get("kind")
    if not kind:
        raise ValidationError("kind is required (percent or fixed)")
    if kind not in KINDS:
        raise ValidationError(f"kind must be one of {', '.join(KINDS)}")
    out["kind"] = kind

    scope = text(data.get("scope")) or current.get("scope") or "all"
    if scope not in SCOPES:
        raise ValidationError(f"scope must be one of {', '.join(SCOPES)}")
    out["scope"] = scope

    product_id = current.get("product_id")
    category_id = current.get("category_id")
    brand_id = current.get("brand_id")
    if "product_id" in data:
        product_id = int_or(data.get("product_id")) if data.get("product_id") not in (None, "") else None
        if product_id and not cur.execute(
            "SELECT id FROM products WHERE id = %s AND deleted_at IS NULL",
            (product_id,),
        ).fetchone():
            raise ValidationError("product not found")
    if "category_id" in data:
        category_id = int_or(data.get("category_id")) if data.get("category_id") not in (None, "") else None
        if category_id and not cur.execute(
            "SELECT id FROM product_categories WHERE id = %s AND deleted_at IS NULL",
            (category_id,),
        ).fetchone():
            raise ValidationError("category not found")
    if "brand_id" in data:
        brand_id = int_or(data.get("brand_id")) if data.get("brand_id") not in (None, "") else None
        if brand_id and not cur.execute(
            "SELECT id FROM brands WHERE id = %s AND deleted_at IS NULL",
            (brand_id,),
        ).fetchone():
            raise ValidationError("brand not found")

    if scope == "all":
        product_id = category_id = brand_id = None
    elif scope == "product" and not product_id:
        raise ValidationError("scope 'product' requires product_id")
    elif scope == "category" and not category_id:
        raise ValidationError("scope 'category' requires category_id")
    elif scope == "brand" and not brand_id:
        raise ValidationError("scope 'brand' requires brand_id")
    out["product_id"], out["category_id"], out["brand_id"] = product_id, category_id, brand_id

    value = decimal_or(
        data.get("value") if "value" in data else current.get("value"),
        "value", minimum=Decimal("0.01"),
    )
    if value is None:
        raise ValidationError("value is required and must be > 0")
    if kind == "percent" and value > 100:
        raise ValidationError("percent discount value must be <= 100")
    out["value"] = value

    min_qty = decimal_or(
        data.get("min_qty") if "min_qty" in data else current.get("min_qty"),
        "min_qty", minimum=Decimal("0.001"),
    )
    out["min_qty"] = min_qty if min_qty is not None else Decimal("1")

    min_amount = decimal_or(
        data.get("min_amount") if "min_amount" in data else current.get("min_amount"),
        "min_amount", minimum=Decimal("0"),
    )
    out["min_amount"] = min_amount if min_amount is not None else Decimal("0")

    valid_from = date_or(
        data.get("valid_from") if "valid_from" in data else current.get("valid_from"),
        "valid_from",
    )
    valid_until = date_or(
        data.get("valid_until") if "valid_until" in data else current.get("valid_until"),
        "valid_until",
    )
    if valid_from and valid_until and valid_until < valid_from:
        raise ValidationError("valid_until must be >= valid_from")
    out["valid_from"], out["valid_until"] = valid_from, valid_until

    if "is_active" in data:
        out["is_active"] = bool_or(data.get("is_active"), True)
    elif "is_active" not in current:
        out["is_active"] = True

    return out


# --- mutations ------------------------------------------------------------------------

def create_rule(cur, data):
    fields = validate_rule_fields(cur, data)
    row = cur.execute(
        "INSERT INTO discount_rules (name, kind, scope, product_id, category_id, "
        "brand_id, value, min_qty, min_amount, valid_from, valid_until, is_active) "
        "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id",
        (fields["name"], fields["kind"], fields["scope"], fields["product_id"],
         fields["category_id"], fields["brand_id"], fields["value"],
         fields["min_qty"], fields["min_amount"], fields["valid_from"],
         fields["valid_until"], fields.get("is_active", True)),
    ).fetchone()
    return get_rule(cur, row[0])


def update_rule(cur, rule_id, data):
    current = get_rule(cur, rule_id)
    if not current:
        return None
    fields = validate_rule_fields(cur, data, current=current)
    cur.execute(
        "UPDATE discount_rules SET name = %s, kind = %s, scope = %s, "
        "product_id = %s, category_id = %s, brand_id = %s, value = %s, "
        "min_qty = %s, min_amount = %s, valid_from = %s, valid_until = %s, "
        "is_active = %s, updated_at = now() WHERE id = %s AND deleted_at IS NULL",
        (fields["name"], fields["kind"], fields["scope"], fields["product_id"],
         fields["category_id"], fields["brand_id"], fields["value"],
         fields["min_qty"], fields["min_amount"], fields["valid_from"],
         fields["valid_until"], fields.get("is_active", current["is_active"]),
         rule_id),
    )
    return get_rule(cur, rule_id)


def delete_rule(cur, rule_id):
    current = get_rule(cur, rule_id)
    if not current:
        return None
    cur.execute(
        "UPDATE discount_rules SET deleted_at = now(), is_active = FALSE, "
        "updated_at = now() WHERE id = %s",
        (rule_id,),
    )
    return {"id": rule_id, "archived": True}


# --- evaluation -----------------------------------------------------------------------

def evaluate(cur, params):
    """Server-side discount evaluation for one product line.

    Required: product_id. Optional: qty (default 1), amount (gross line
    amount; defaults to qty * current sale price). Returns the best
    (largest) applicable discount plus every rule that matched.
    """
    product_id = int_or(params.get("product_id"))
    if not product_id:
        raise ValidationError("product_id is required for evaluation")
    qty = decimal_or(params.get("qty"), "qty", minimum=Decimal("0.001")) or Decimal("1")
    product = cur.execute(
        "SELECT id, sku, name, sale_price, category_id, brand_id, is_active "
        "FROM products WHERE id = %s AND deleted_at IS NULL",
        (product_id,),
    ).fetchone()
    if not product:
        raise ValidationError("product not found")

    amount = decimal_or(params.get("amount"), "amount", minimum=Decimal("0"))
    if amount is None:
        amount = (Decimal(str(product[3])) * qty).quantize(Decimal("0.01"))

    today = date.today()
    rows = cur.execute(
        f"SELECT {COLUMNS} FROM discount_rules r "
        "LEFT JOIN products p ON p.id = r.product_id "
        "LEFT JOIN product_categories c ON c.id = r.category_id "
        "LEFT JOIN brands b ON b.id = r.brand_id "
        "WHERE r.deleted_at IS NULL AND r.is_active = TRUE "
        "AND (r.valid_from IS NULL OR r.valid_from <= %s) "
        "AND (r.valid_until IS NULL OR r.valid_until >= %s) "
        "AND (r.scope = 'all' "
        "     OR (r.scope = 'product' AND r.product_id = %s) "
        "     OR (r.scope = 'category' AND r.category_id = %s) "
        "     OR (r.scope = 'brand' AND r.brand_id = %s)) "
        "AND r.min_qty <= %s AND r.min_amount <= %s "
        "ORDER BY r.id",
        (today, today, product_id, product[4], product[5], qty, amount),
    ).fetchall()

    applicable = []
    best = None
    for row in rows:
        rule = _row(row)
        value = Decimal(str(rule["value"]))
        if rule["kind"] == "percent":
            discount = (amount * value / Decimal("100")).quantize(Decimal("0.01"))
        else:
            discount = min(value, amount)
        rule["discount"] = float(discount)
        applicable.append(rule)
        if best is None or discount > Decimal(str(best["discount"])):
            best = rule

    return {
        "product_id": product_id,
        "qty": float(qty),
        "amount": float(amount),
        "discount": float(best["discount"]) if best else 0.0,
        "net_amount": float(amount - (Decimal(str(best["discount"])) if best else Decimal("0"))),
        "rule": best,
        "applicable": applicable,
    }


# --- router ---------------------------------------------------------------------------

def main(args, ctx=None):
    if not ctx or not hasattr(ctx, "POSTGRESQL"):
        return fail("Database not configured")
    conn = ctx.POSTGRESQL
    method = request_method(args)
    data = request_data(args)
    try:
        if method == "GET":
            evaluate_flag = bool_or(data.get("evaluate"), False)
            route_id = request_route_id(args, data)
            with conn.cursor() as cur:
                if evaluate_flag or (data.get("product_id") not in (None, "") and not route_id):
                    return ok(evaluate(cur, data))
                if route_id:
                    detail = get_rule(cur, route_id)
                    if detail is None:
                        return fail("Discount rule not found")
                    return ok(detail)
                return ok(list_rules(cur, data))
        if method == "POST":
            with conn.transaction():
                with conn.cursor() as cur:
                    return ok(create_rule(cur, data))
        if method in ("PUT", "PATCH"):
            rule_id = request_route_id(args, data)
            if not rule_id:
                return fail("discount rule id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    updated = update_rule(cur, rule_id, data)
                    if updated is None:
                        return fail("Discount rule not found")
                    return ok(updated)
        if method == "DELETE":
            rule_id = request_route_id(args, data)
            if not rule_id:
                return fail("discount rule id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    deleted = delete_rule(cur, rule_id)
                    if deleted is None:
                        return fail("Discount rule not found")
                    return ok(deleted)
        return fail(f"Method {method} not allowed")
    except ValidationError as e:
        return fail(str(e))