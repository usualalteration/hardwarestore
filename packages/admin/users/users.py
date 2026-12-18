"""admin/users - staff account management CRUD, search, enable/disable.

Conventions (docs/BACKEND.md):
- standard envelope {"success", "data", "error"}
- boundary validation, parameterized SQL only
- one explicit transaction per write, soft delete for archive
- audit log entries for every staff mutation
- the last active administrator can never be disabled, demoted or removed

Routes (all under /api/my/admin/users):
    GET    ?q=&role=&status=&sort_by=&sort_dir=&page=&page_size=
           list/search with pagination (role resolved from the roles table).
    GET    /<id>  detail
    POST   create staff account (username, full_name, email, role, is_active)
    PUT/PATCH /<id>
           update any writable field (username, full_name, email, role,
           is_active) - this is the edit path used by Settings > Users.
    DELETE /<id>  archive (soft delete)
"""

import json
import re
from datetime import date, datetime

ACTION = "admin/users"

ROLES = ("admin", "manager", "cashier", "warehouse")
SORTABLE = {
    "name": "lower(u.full_name)",
    "username": "lower(u.username)",
    "created_at": "u.created_at",
    "last_login": "u.last_login_at",
    "id": "u.id",
}

USERNAME_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{1,62}[a-z0-9]$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


# --- envelope / serialisation ---------------------------------------------------------

def serialize(value):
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
    for key in ("id", "user_id"):
        value = data.get(key)
        if value not in (None, ""):
            return str(value)
    raw_path = str(args.get("__ow_path") or args.get("path") or "").strip("/")
    if not raw_path:
        return ""
    parts = [p for p in raw_path.split("/") if p]
    if not parts:
        return ""
    if "users" in parts:
        i = parts.index("users")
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

def username_field(value):
    """Normalise and validate a staff username (lowercase login handle)."""
    value = str(value or "").strip().lower()
    if not USERNAME_RE.match(value):
        raise ValidationError(
            "username must be 3-64 characters and contain only lowercase "
            "letters, numbers, dots, hyphens or underscores, and start/end "
            "with a letter or number")
    return value


def full_name_field(value):
    value = str(value or "").strip()
    if not value:
        raise ValidationError("full name is required")
    if len(value) > 200:
        raise ValidationError("full name must be at most 200 characters")
    return value


def email_field(value):
    value = str(value or "").strip()
    if not value:
        return None
    if len(value) > 200:
        raise ValidationError("email must be at most 200 characters")
    if not EMAIL_RE.match(value):
        raise ValidationError("email is not a valid email address")
    return value


def role_field(value, default="cashier"):
    if value in (None, ""):
        return default
    value = str(value).strip().lower()
    if value not in ROLES:
        raise ValidationError(f"role must be one of: {', '.join(ROLES)}")
    return value


def validate_user_fields(data):
    """Validate and normalise the writable staff fields. Returns a dict."""
    out = {}
    if "username" in data:
        out["username"] = username_field(data.get("username"))
    if "full_name" in data:
        out["full_name"] = full_name_field(data.get("full_name"))
    if "email" in data:
        out["email"] = email_field(data.get("email"))
    if "role" in data:
        out["role"] = role_field(data.get("role"))
    if "is_active" in data:
        out["is_active"] = bool_or(data.get("is_active"), True)
    return out


# --- queries --------------------------------------------------------------------------

USER_COLUMNS = """
    u.id, u.username, u.full_name, u.email,
    r.name AS role, r.description AS role_description,
    u.is_active, u.last_login_at, u.created_at, u.updated_at
"""

USER_KEYS = [
    "id", "username", "full_name", "email",
    "role", "role_description",
    "is_active", "last_login_at", "created_at", "updated_at",
]


def status_where(status):
    """Translate the status filter into a SQL fragment."""
    status = (status or "all").strip().lower()
    if status == "active":
        return "u.deleted_at IS NULL AND u.is_active"
    if status == "disabled":
        return "u.deleted_at IS NULL AND NOT u.is_active"
    if status == "archived":
        return "u.deleted_at IS NOT NULL"
    return "u.deleted_at IS NULL"  # "all": active + disabled staff


def ensure_email_free(cur, email, exclude_id=None):
    """Staff emails must be unique among live accounts (app-level check)."""
    if not email:
        return
    if exclude_id is None:
        cur.execute(
            "SELECT 1 FROM users WHERE lower(email) = lower(%s) "
            "AND deleted_at IS NULL", (email,))
    else:
        cur.execute(
            "SELECT 1 FROM users WHERE lower(email) = lower(%s) "
            "AND deleted_at IS NULL AND id <> %s", (email, exclude_id))
    if cur.fetchone():
        raise ValidationError("email is already used by another staff account")


def ensure_username_free(cur, username, exclude_id=None):
    """Usernames are globally unique (DB constraint); pre-check for a clear
    message, including rows already archived by soft delete."""
    if exclude_id is None:
        cur.execute("SELECT 1 FROM users WHERE username = %s", (username,))
    else:
        cur.execute("SELECT 1 FROM users WHERE username = %s AND id <> %s",
                     (username, exclude_id))
    if cur.fetchone():
        raise ValidationError("username is already taken")


def role_id_by_name(cur, role):
    row = cur.execute(
        "SELECT id FROM roles WHERE lower(name) = lower(%s)", (role,)
    ).fetchone()
    if not row:
        raise ValidationError(f"unknown role: {role}")
    return row[0]


def list_users(cur, params):
    where = [status_where(params.get("status"))]
    values = []

    q = (params.get("q") or "").strip()
    if q:
        where.append("(u.username ILIKE %s OR u.full_name ILIKE %s "
                     "OR u.email ILIKE %s)")
        like = f"%{q}%"
        values += [like, like, like]

    role = params.get("role")
    if role not in (None, ""):
        role = str(role).strip().lower()
        if role not in ROLES:
            raise ValidationError(f"role must be one of: {', '.join(ROLES)}")
        where.append("lower(r.name) = %s")
        values.append(role)

    where_sql = " AND ".join(where)
    total = cur.execute(
        f"SELECT COUNT(*) FROM users u "
        f"LEFT JOIN roles r ON r.id = u.role_id WHERE {where_sql}",
        values,
    ).fetchone()[0]

    page = max(1, to_int(params.get("page", 1), "page"))
    page_size = min(max(1, to_int(params.get("page_size", 25), "page_size")), 200)

    sort_key = params.get("sort_by") or "name"
    order_expr = SORTABLE.get(str(sort_key), SORTABLE["name"])
    direction = "DESC" if str(params.get("sort_dir") or "asc").lower() == "desc" else "ASC"

    rows = cur.execute(
        f"SELECT {USER_COLUMNS} FROM users u "
        f"LEFT JOIN roles r ON r.id = u.role_id WHERE {where_sql} "
        f"ORDER BY {order_expr} {direction}, u.id ASC LIMIT %s OFFSET %s",
        values + [page_size, (page - 1) * page_size],
    ).fetchall()
    return {
        "items": [dict(zip(USER_KEYS, r)) for r in rows],
        "total": total, "page": page, "page_size": page_size,
    }


def get_user_detail(cur, user_id):
    row = cur.execute(
        f"SELECT {USER_COLUMNS} FROM users u "
        "LEFT JOIN roles r ON r.id = u.role_id "
        "WHERE u.id = %s AND u.deleted_at IS NULL",
        (user_id,),
    ).fetchone()
    if not row:
        raise ValidationError("user not found")
    user = dict(zip(USER_KEYS, row))
    return user


def active_admins_besides(cur, user_id):
    """Count active, non-deleted administrators other than the given user."""
    return cur.execute(
        "SELECT COUNT(*) FROM users u JOIN roles r ON r.id = u.role_id "
        "WHERE lower(r.name) = 'admin' AND u.is_active "
        "AND u.deleted_at IS NULL AND u.id <> %s",
        (user_id,),
    ).fetchone()[0]


def is_active_admin(cur, user_id):
    row = cur.execute(
        "SELECT 1 FROM users u JOIN roles r ON r.id = u.role_id "
        "WHERE u.id = %s AND lower(r.name) = 'admin' "
        "AND u.is_active AND u.deleted_at IS NULL",
        (user_id,),
    ).fetchone()
    return row is not None


def guard_last_admin(cur, user_id, fields):
    """Reject changes that would leave the store without an active admin."""
    if not is_active_admin(cur, user_id):
        return
    demotes = "role" in fields and fields["role"] != "admin"
    disables = "is_active" in fields and not fields["is_active"]
    if (demotes or disables) and active_admins_besides(cur, user_id) == 0:
        raise ValidationError(
            "cannot disable or demote the last active administrator; "
            "promote another staff member to admin first")


# --- mutations ------------------------------------------------------------------------

def create_user(cur, data, actor_id):
    require(data, "username", "full_name")
    fields = validate_user_fields(data)
    fields.setdefault("role", "cashier")
    fields.setdefault("is_active", True)
    ensure_username_free(cur, fields["username"])
    ensure_email_free(cur, fields.get("email"))

    role_id = role_id_by_name(cur, fields["role"])
    cur.execute(
        "INSERT INTO users (username, full_name, email, role_id, is_active) "
        "VALUES (%s, %s, %s, %s, %s) RETURNING id",
        (fields["username"], fields["full_name"], fields.get("email"),
         role_id, fields["is_active"]),
    )
    user_id = cur.fetchone()[0]
    cur.execute(
        "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) "
        "VALUES (%s, 'user.create', 'user', %s, %s)",
        (actor_id, user_id,
         json.dumps({"username": fields["username"], "role": fields["role"]},
                    default=str)),
    )
    log("user created", id=user_id, username=fields["username"])
    return user_id


def update_user(cur, user_id, data, actor_id):
    fields = validate_user_fields(data)
    if not fields:
        raise ValidationError("no updatable fields provided")

    if "username" in fields:
        ensure_username_free(cur, fields["username"], exclude_id=user_id)
    ensure_email_free(cur, fields.get("email"), exclude_id=user_id)

    guard_last_admin(cur, user_id, fields)

    assignments = []
    params = {}
    if "username" in fields:
        assignments.append("username = %(username)s")
        params["username"] = fields["username"]
    if "full_name" in fields:
        assignments.append("full_name = %(full_name)s")
        params["full_name"] = fields["full_name"]
    if "email" in fields:
        assignments.append("email = %(email)s")
        params["email"] = fields["email"]
    if "is_active" in fields:
        assignments.append("is_active = %(is_active)s")
        params["is_active"] = fields["is_active"]
    if "role" in fields:
        assignments.append("role_id = %(role_id)s")
        params["role_id"] = role_id_by_name(cur, fields["role"])

    cur.execute(
        f"UPDATE users SET {', '.join(assignments)}, updated_at = now() "
        "WHERE id = %(id)s AND deleted_at IS NULL",
        {**params, "id": user_id},
    )
    if cur.rowcount == 0:
        raise ValidationError("user not found")

    cur.execute(
        "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) "
        "VALUES (%s, 'user.update', 'user', %s, %s)",
        (actor_id, user_id,
         json.dumps({"fields": sorted(fields)}, default=str)),
    )
    log("user updated", id=user_id, fields=sorted(fields))


def delete_user(cur, user_id, actor_id):
    cur.execute(
        "SELECT 1 FROM users WHERE id = %s AND deleted_at IS NULL", (user_id,))
    if not cur.fetchone():
        raise ValidationError("user not found")
    if is_active_admin(cur, user_id) and active_admins_besides(cur, user_id) == 0:
        raise ValidationError(
            "cannot remove the last active administrator; "
            "promote another staff member to admin first")
    cur.execute(
        "UPDATE users SET deleted_at = now(), is_active = FALSE, "
        "updated_at = now() WHERE id = %s AND deleted_at IS NULL",
        (user_id,),
    )
    cur.execute(
        "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) "
        "VALUES (%s, 'user.delete', 'user', %s, '{}'::jsonb)",
        (actor_id, user_id),
    )
    log("user archived", id=user_id)


# --- router ---------------------------------------------------------------------------

def main(args, ctx=None):
    if not ctx or not hasattr(ctx, "POSTGRESQL"):
        return fail("Database not configured")

    conn = ctx.POSTGRESQL
    data = request_data(args)
    method = request_method(args)
    try:
        actor_id = data.get("actor_id", data.get("user_id"))
        if actor_id not in (None, ""):
            actor_id = to_int(actor_id, "actor_id")
        else:
            actor_id = None

        if method == "GET":
            with conn.cursor() as cur:
                route_id = request_route_id(args, data)
                if route_id and route_id.isdigit():
                    return ok(get_user_detail(cur, to_int(route_id, "id")))
                return ok(list_users(cur, data))

        if method == "POST":
            with conn.transaction():
                with conn.cursor() as cur:
                    user_id = create_user(cur, data, actor_id)
                    return ok(get_user_detail(cur, user_id))

        if method in ("PUT", "PATCH"):
            route_id = request_route_id(args, data)
            if not route_id or not route_id.isdigit():
                raise ValidationError("user id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    user_id = to_int(route_id, "id")
                    update_user(cur, user_id, data, actor_id)
                    return ok(get_user_detail(cur, user_id))

        if method == "DELETE":
            route_id = request_route_id(args, data)
            if not route_id or not route_id.isdigit():
                raise ValidationError("user id is required")
            with conn.transaction():
                with conn.cursor() as cur:
                    user_id = to_int(route_id, "id")
                    delete_user(cur, user_id, actor_id)
                    return ok({"id": user_id, "archived": True})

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
