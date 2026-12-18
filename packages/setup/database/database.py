"""setup/database — idempotent PostgreSQL schema + initial sample data.

HardwareStore ERP (single-store retail). Creates every table, index,
constraint and document-numbering sequence from docs/ARCHITECTURE.md, then
seeds reference data and the 16-tool visual catalog (SKU IMG-001..IMG-016,
images mapped from public/products/tool-NN.png).

All statements are idempotent; seeding is guarded by a durable marker table.
No credentials are ever returned or exposed.
"""

# ---------------------------------------------------------------------------
# DDL — order respects foreign-key dependencies.
# ---------------------------------------------------------------------------

DDL = [
    # --- reference: units of measure -------------------------------------
    """
    CREATE TABLE IF NOT EXISTS units_of_measure (
        id         BIGSERIAL PRIMARY KEY,
        code       TEXT NOT NULL,
        name       TEXT NOT NULL,
        kind       TEXT NOT NULL DEFAULT 'count'
                   CHECK (kind IN ('count', 'weight', 'volume', 'length')),
        decimals   SMALLINT NOT NULL DEFAULT 0,
        is_active  BOOLEAN NOT NULL DEFAULT TRUE,
        deleted_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """,
    """
    CREATE UNIQUE INDEX IF NOT EXISTS uq_units_code
        ON units_of_measure (code) WHERE deleted_at IS NULL
    """,

    # --- brands ------------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS brands (
        id            BIGSERIAL PRIMARY KEY,
        name          TEXT NOT NULL,
        country       TEXT,
        contact_email TEXT,
        contact_phone TEXT,
        notes         TEXT,
        is_active     BOOLEAN NOT NULL DEFAULT TRUE,
        deleted_at    TIMESTAMPTZ,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at    TIMESTAMPTZ
    )
    """,
    """
    CREATE UNIQUE INDEX IF NOT EXISTS uq_brands_name
        ON brands (lower(name)) WHERE deleted_at IS NULL
    """,

    # --- product categories --------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS product_categories (
        id          BIGSERIAL PRIMARY KEY,
        name        TEXT NOT NULL,
        description TEXT,
        parent_id   BIGINT REFERENCES product_categories (id),
        sort_order  INTEGER NOT NULL DEFAULT 0,
        is_active   BOOLEAN NOT NULL DEFAULT TRUE,
        deleted_at  TIMESTAMPTZ,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at  TIMESTAMPTZ
    )
    """,
    """
    CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_name
        ON product_categories (lower(name)) WHERE deleted_at IS NULL
    """,
    "CREATE INDEX IF NOT EXISTS idx_categories_parent ON product_categories (parent_id)",

    # --- products -------------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS products (
        id             BIGSERIAL PRIMARY KEY,
        sku            TEXT NOT NULL,
        name           TEXT NOT NULL,
        description    TEXT,
        category_id    BIGINT REFERENCES product_categories (id),
        brand_id       BIGINT REFERENCES brands (id),
        unit_id        BIGINT NOT NULL REFERENCES units_of_measure (id),
        cost_price     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
        sale_price     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (sale_price >= 0),
        min_sale_price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (min_sale_price >= 0),
        tax_rate       NUMERIC(5,2) NOT NULL DEFAULT 22
                       CHECK (tax_rate >= 0 AND tax_rate <= 100),
        reorder_level  NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
        shelf_location TEXT,
        has_variants   BOOLEAN NOT NULL DEFAULT FALSE,
        is_active      BOOLEAN NOT NULL DEFAULT TRUE,
        deleted_at     TIMESTAMPTZ,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at     TIMESTAMPTZ
    )
    """,
    """
    CREATE UNIQUE INDEX IF NOT EXISTS uq_products_sku
        ON products (upper(sku)) WHERE deleted_at IS NULL
    """,
    "CREATE INDEX IF NOT EXISTS idx_products_category ON products (category_id)",
    "CREATE INDEX IF NOT EXISTS idx_products_brand ON products (brand_id)",
    "CREATE INDEX IF NOT EXISTS idx_products_name_lower ON products (lower(name))",

    # --- product images --------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS product_images (
        id         BIGSERIAL PRIMARY KEY,
        product_id BIGINT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
        url        TEXT NOT NULL,
        alt_text   TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_primary BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_product_images_product ON product_images (product_id)",
    """
    CREATE UNIQUE INDEX IF NOT EXISTS uq_product_images_primary
        ON product_images (product_id) WHERE is_primary
    """,

    # --- product variants -------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS product_variants (
        id           BIGSERIAL PRIMARY KEY,
        product_id   BIGINT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
        sku          TEXT,
        size         TEXT,
        color        TEXT,
        packaging    TEXT,
        attributes   JSONB NOT NULL DEFAULT '{}',
        cost_price   NUMERIC(12,2) CHECK (cost_price IS NULL OR cost_price >= 0),
        sale_price   NUMERIC(12,2) CHECK (sale_price IS NULL OR sale_price >= 0),
        is_active    BOOLEAN NOT NULL DEFAULT TRUE,
        deleted_at   TIMESTAMPTZ,
        created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_variants_product ON product_variants (product_id)",
    """
    CREATE UNIQUE INDEX IF NOT EXISTS uq_variants_product_attrs
        ON product_variants (product_id, attributes) WHERE deleted_at IS NULL
    """,

    # --- barcodes -----------------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS barcodes (
        id         BIGSERIAL PRIMARY KEY,
        product_id BIGINT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
        variant_id BIGINT REFERENCES product_variants (id) ON DELETE CASCADE,
        code       TEXT NOT NULL,
        symbology  TEXT NOT NULL DEFAULT 'EAN13'
                   CHECK (symbology IN ('EAN13', 'CODE128', 'QR', 'OTHER')),
        is_primary BOOLEAN NOT NULL DEFAULT FALSE,
        is_active  BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """,
    """
    CREATE UNIQUE INDEX IF NOT EXISTS uq_barcodes_code
        ON barcodes (code) WHERE is_active
    """,
    "CREATE INDEX IF NOT EXISTS idx_barcodes_product ON barcodes (product_id)",
    "CREATE INDEX IF NOT EXISTS idx_barcodes_variant ON barcodes (variant_id)",

    # --- alternative product codes (manufacturer refs, internal aliases) ------
    """
    CREATE TABLE IF NOT EXISTS product_codes (
        id         BIGSERIAL PRIMARY KEY,
        product_id BIGINT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
        code       TEXT NOT NULL,
        note       TEXT,
        is_active  BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """,
    """
    CREATE UNIQUE INDEX IF NOT EXISTS uq_product_codes_code
        ON product_codes (code) WHERE is_active
    """,
    "CREATE INDEX IF NOT EXISTS idx_product_codes_product ON product_codes (product_id)",

    # --- predefined packages (sellable bundles of one or more products) -------
    """
    CREATE TABLE IF NOT EXISTS product_packages (
        id          BIGSERIAL PRIMARY KEY,
        sku         TEXT,
        name        TEXT NOT NULL,
        description TEXT,
        contents    JSONB NOT NULL DEFAULT '[]',
        sale_price  NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (sale_price >= 0),
        tax_rate    NUMERIC(5,2) NOT NULL DEFAULT 22
                    CHECK (tax_rate >= 0 AND tax_rate <= 100),
        is_active   BOOLEAN NOT NULL DEFAULT TRUE,
        deleted_at  TIMESTAMPTZ,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at  TIMESTAMPTZ
    )
    """,
    """
    CREATE UNIQUE INDEX IF NOT EXISTS uq_product_packages_sku
        ON product_packages (upper(sku)) WHERE deleted_at IS NULL AND sku IS NOT NULL
    """,
    "CREATE INDEX IF NOT EXISTS idx_product_packages_name ON product_packages (lower(name))",

    # --- discount rules ---------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS discount_rules (
        id          BIGSERIAL PRIMARY KEY,
        name        TEXT NOT NULL,
        kind        TEXT NOT NULL CHECK (kind IN ('percent', 'fixed')),
        scope       TEXT NOT NULL DEFAULT 'all'
                    CHECK (scope IN ('all', 'product', 'category', 'brand')),
        product_id  BIGINT REFERENCES products (id) ON DELETE CASCADE,
        category_id BIGINT REFERENCES product_categories (id) ON DELETE CASCADE,
        brand_id    BIGINT REFERENCES brands (id) ON DELETE CASCADE,
        value       NUMERIC(12,2) NOT NULL CHECK (value > 0),
        min_qty     NUMERIC(12,3) NOT NULL DEFAULT 1 CHECK (min_qty > 0),
        min_amount  NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (min_amount >= 0),
        valid_from  DATE,
        valid_until DATE,
        is_active   BOOLEAN NOT NULL DEFAULT TRUE,
        deleted_at  TIMESTAMPTZ,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at  TIMESTAMPTZ,
        CHECK (kind <> 'percent' OR value <= 100),
        CHECK (valid_until IS NULL OR valid_from IS NULL OR valid_until >= valid_from),
        CHECK ((scope = 'all' AND product_id IS NULL AND category_id IS NULL AND brand_id IS NULL)
               OR (scope = 'product' AND product_id IS NOT NULL)
               OR (scope = 'category' AND category_id IS NOT NULL)
               OR (scope = 'brand' AND brand_id IS NOT NULL))
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_discount_rules_scope ON discount_rules (scope)",
    "CREATE INDEX IF NOT EXISTS idx_discount_rules_active ON discount_rules (is_active)",

    # --- incremental migrations for databases created by earlier revisions ----
    "ALTER TABLE products ADD COLUMN IF NOT EXISTS min_sale_price NUMERIC(12,2) NOT NULL DEFAULT 0",
    "ALTER TABLE products DROP CONSTRAINT IF EXISTS products_min_sale_price_check",
    "ALTER TABLE products ADD CONSTRAINT products_min_sale_price_check CHECK (min_sale_price >= 0)",
    "ALTER TABLE product_variants ADD COLUMN IF NOT EXISTS size TEXT",
    "ALTER TABLE product_variants ADD COLUMN IF NOT EXISTS color TEXT",
    "ALTER TABLE product_variants ADD COLUMN IF NOT EXISTS packaging TEXT",

    # --- customers / suppliers ------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS customers (
        id                 BIGSERIAL PRIMARY KEY,
        kind               TEXT NOT NULL DEFAULT 'retail'
                           CHECK (kind IN ('retail', 'trade')),
        name               TEXT NOT NULL,
        vat_number         TEXT,
        email              TEXT,
        phone              TEXT,
        payment_terms_days INTEGER NOT NULL DEFAULT 0,
        price_list         TEXT,
        notes              TEXT,
        is_active          BOOLEAN NOT NULL DEFAULT TRUE,
        deleted_at         TIMESTAMPTZ,
        created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at         TIMESTAMPTZ
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_customers_name ON customers (lower(name))",
    """
    CREATE TABLE IF NOT EXISTS suppliers (
        id                 BIGSERIAL PRIMARY KEY,
        name               TEXT NOT NULL,
        vat_number         TEXT,
        email              TEXT,
        phone              TEXT,
        lead_time_days     INTEGER NOT NULL DEFAULT 0 CHECK (lead_time_days >= 0),
        payment_terms_days INTEGER NOT NULL DEFAULT 30,
        notes              TEXT,
        is_active          BOOLEAN NOT NULL DEFAULT TRUE,
        deleted_at         TIMESTAMPTZ,
        created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at         TIMESTAMPTZ
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_suppliers_name ON suppliers (lower(name))",

    # --- addresses / contacts (exactly one owner) ------------------------------------
    """
    CREATE TABLE IF NOT EXISTS addresses (
        id          BIGSERIAL PRIMARY KEY,
        customer_id BIGINT REFERENCES customers (id) ON DELETE CASCADE,
        supplier_id BIGINT REFERENCES suppliers (id) ON DELETE CASCADE,
        label       TEXT NOT NULL DEFAULT 'main',
        line1       TEXT NOT NULL,
        line2       TEXT,
        city        TEXT,
        region      TEXT,
        postal_code TEXT,
        country     TEXT NOT NULL DEFAULT 'IT',
        is_default  BOOLEAN NOT NULL DEFAULT FALSE,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        CHECK (num_nonnulls(customer_id, supplier_id) = 1)
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_addresses_customer ON addresses (customer_id)",
    "CREATE INDEX IF NOT EXISTS idx_addresses_supplier ON addresses (supplier_id)",
    """
    CREATE TABLE IF NOT EXISTS contacts (
        id          BIGSERIAL PRIMARY KEY,
        customer_id BIGINT REFERENCES customers (id) ON DELETE CASCADE,
        supplier_id BIGINT REFERENCES suppliers (id) ON DELETE CASCADE,
        name        TEXT NOT NULL,
        role        TEXT,
        email       TEXT,
        phone       TEXT,
        is_primary  BOOLEAN NOT NULL DEFAULT FALSE,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        CHECK (num_nonnulls(customer_id, supplier_id) = 1)
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_contacts_customer ON contacts (customer_id)",
    "CREATE INDEX IF NOT EXISTS idx_contacts_supplier ON contacts (supplier_id)",

    # --- warehouses --------------------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS warehouses (
        id         BIGSERIAL PRIMARY KEY,
        code       TEXT NOT NULL,
        name       TEXT NOT NULL,
        address    TEXT,
        is_default BOOLEAN NOT NULL DEFAULT FALSE,
        is_active  BOOLEAN NOT NULL DEFAULT TRUE,
        deleted_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """,
    """
    CREATE UNIQUE INDEX IF NOT EXISTS uq_warehouses_code
        ON warehouses (code) WHERE deleted_at IS NULL
    """,

    # --- roles / permissions / users ------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS roles (
        id          BIGSERIAL PRIMARY KEY,
        name        TEXT NOT NULL UNIQUE,
        description TEXT,
        is_system   BOOLEAN NOT NULL DEFAULT FALSE,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS permissions (
        id          BIGSERIAL PRIMARY KEY,
        code        TEXT NOT NULL UNIQUE,
        description TEXT,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS role_permissions (
        role_id       BIGINT NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
        permission_id BIGINT NOT NULL REFERENCES permissions (id) ON DELETE CASCADE,
        PRIMARY KEY (role_id, permission_id)
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS users (
        id            BIGSERIAL PRIMARY KEY,
        username      TEXT NOT NULL UNIQUE,
        full_name     TEXT NOT NULL,
        email         TEXT,
        role_id       BIGINT REFERENCES roles (id),
        password_hash TEXT,
        is_active     BOOLEAN NOT NULL DEFAULT TRUE,
        last_login_at TIMESTAMPTZ,
        deleted_at    TIMESTAMPTZ,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at    TIMESTAMPTZ
    )
    """,

    # --- inventory ------------------------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS inventory (
        id           BIGSERIAL PRIMARY KEY,
        warehouse_id BIGINT NOT NULL REFERENCES warehouses (id),
        product_id   BIGINT NOT NULL REFERENCES products (id),
        variant_id   BIGINT REFERENCES product_variants (id),
        qty_on_hand  NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (qty_on_hand >= 0),
        qty_reserved NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (qty_reserved >= 0),
        counted_at   TIMESTAMPTZ,
        updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
        CHECK (qty_reserved <= qty_on_hand)
    )
    """,
    """
    CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_slot
        ON inventory (warehouse_id, product_id, COALESCE(variant_id, 0))
    """,
    "CREATE INDEX IF NOT EXISTS idx_inventory_product ON inventory (product_id)",

    # --- inventory movements (append-only ledger) ---------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS inventory_movements (
        id             BIGSERIAL PRIMARY KEY,
        occurred_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
        warehouse_id   BIGINT NOT NULL REFERENCES warehouses (id),
        product_id     BIGINT NOT NULL REFERENCES products (id),
        variant_id     BIGINT REFERENCES product_variants (id),
        movement_type  TEXT NOT NULL
                       CHECK (movement_type IN ('receipt', 'sale', 'return',
                                                'adjustment', 'transfer', 'writeoff')),
        qty_change     NUMERIC(12,3) NOT NULL,
        qty_after      NUMERIC(12,3) NOT NULL,
        reference_type TEXT,
        reference_id   BIGINT,
        reference_note TEXT,
        user_id        BIGINT REFERENCES users (id),
        created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_movements_product_time
        ON inventory_movements (product_id, occurred_at DESC)
    """,
    "CREATE INDEX IF NOT EXISTS idx_movements_warehouse ON inventory_movements (warehouse_id)",
    "CREATE INDEX IF NOT EXISTS idx_movements_reference ON inventory_movements (reference_type, reference_id)",

    # --- stock adjustments -----------------------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS stock_adjustments (
        id           BIGSERIAL PRIMARY KEY,
        number       TEXT NOT NULL UNIQUE,
        occurred_on  DATE NOT NULL DEFAULT CURRENT_DATE,
        warehouse_id BIGINT NOT NULL REFERENCES warehouses (id),
        reason       TEXT NOT NULL,
        lines        JSONB NOT NULL DEFAULT '[]',
        user_id      BIGINT REFERENCES users (id),
        created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_adjustments_date ON stock_adjustments (occurred_on DESC)",

    # --- sales ------------------------------------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS sales (
        id           BIGSERIAL PRIMARY KEY,
        number       TEXT NOT NULL UNIQUE,
        occurred_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        sale_date    DATE NOT NULL DEFAULT CURRENT_DATE,
        customer_id  BIGINT REFERENCES customers (id),
        warehouse_id BIGINT NOT NULL REFERENCES warehouses (id),
        user_id      BIGINT REFERENCES users (id),
        status       TEXT NOT NULL DEFAULT 'completed'
                     CHECK (status IN ('draft', 'held', 'completed', 'refunded', 'cancelled')),
        subtotal     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
        discount     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
        tax_total    NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (tax_total >= 0),
        total        NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total >= 0),
        notes        TEXT,
        created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at   TIMESTAMPTZ
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_sales_date ON sales (sale_date DESC)",
    "CREATE INDEX IF NOT EXISTS idx_sales_customer ON sales (customer_id)",
    "CREATE INDEX IF NOT EXISTS idx_sales_status ON sales (status)",
    """
    CREATE TABLE IF NOT EXISTS sale_items (
        id           BIGSERIAL PRIMARY KEY,
        sale_id      BIGINT NOT NULL REFERENCES sales (id) ON DELETE CASCADE,
        product_id   BIGINT NOT NULL REFERENCES products (id),
        variant_id   BIGINT REFERENCES product_variants (id),
        product_name TEXT NOT NULL,
        sku          TEXT NOT NULL,
        qty          NUMERIC(12,3) NOT NULL CHECK (qty > 0),
        unit_price   NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
        discount     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
        tax_rate     NUMERIC(5,2) NOT NULL DEFAULT 22,
        line_total   NUMERIC(12,2) NOT NULL
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items (sale_id)",
    "CREATE INDEX IF NOT EXISTS idx_sale_items_product ON sale_items (product_id)",
    """
    CREATE TABLE IF NOT EXISTS sale_payments (
        id        BIGSERIAL PRIMARY KEY,
        sale_id   BIGINT NOT NULL REFERENCES sales (id) ON DELETE CASCADE,
        method    TEXT NOT NULL CHECK (method IN ('cash', 'card', 'transfer', 'other')),
        amount    NUMERIC(12,2) NOT NULL CHECK (amount > 0),
        paid_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
        reference TEXT
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_sale_payments_sale ON sale_payments (sale_id)",

    # --- sale returns ---------------------------------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS sale_returns (
        id           BIGSERIAL PRIMARY KEY,
        number       TEXT NOT NULL UNIQUE,
        sale_id      BIGINT NOT NULL REFERENCES sales (id),
        occurred_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        return_date  DATE NOT NULL DEFAULT CURRENT_DATE,
        customer_id  BIGINT REFERENCES customers (id),
        warehouse_id BIGINT NOT NULL REFERENCES warehouses (id),
        reason       TEXT NOT NULL,
        restock      BOOLEAN NOT NULL DEFAULT TRUE,
        status       TEXT NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'approved', 'completed', 'rejected')),
        refund_total NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (refund_total >= 0),
        user_id      BIGINT REFERENCES users (id),
        created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at   TIMESTAMPTZ
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_returns_sale ON sale_returns (sale_id)",
    "CREATE INDEX IF NOT EXISTS idx_returns_status ON sale_returns (status)",
    "CREATE INDEX IF NOT EXISTS idx_returns_date ON sale_returns (return_date DESC)",
    """
    CREATE TABLE IF NOT EXISTS return_items (
        id           BIGSERIAL PRIMARY KEY,
        return_id    BIGINT NOT NULL REFERENCES sale_returns (id) ON DELETE CASCADE,
        sale_item_id BIGINT NOT NULL REFERENCES sale_items (id),
        product_id   BIGINT NOT NULL REFERENCES products (id),
        variant_id   BIGINT REFERENCES product_variants (id),
        qty          NUMERIC(12,3) NOT NULL CHECK (qty > 0),
        unit_price   NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
        line_total   NUMERIC(12,2) NOT NULL
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_return_items_return ON return_items (return_id)",

    # --- quotes ------------------------------------------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS quotes (
        id          BIGSERIAL PRIMARY KEY,
        number      TEXT NOT NULL UNIQUE,
        quote_date  DATE NOT NULL DEFAULT CURRENT_DATE,
        valid_until DATE,
        customer_id BIGINT REFERENCES customers (id),
        status      TEXT NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft', 'sent', 'accepted', 'rejected', 'expired')),
        subtotal    NUMERIC(12,2) NOT NULL DEFAULT 0,
        discount    NUMERIC(12,2) NOT NULL DEFAULT 0,
        tax_total   NUMERIC(12,2) NOT NULL DEFAULT 0,
        total       NUMERIC(12,2) NOT NULL DEFAULT 0,
        notes       TEXT,
        user_id     BIGINT REFERENCES users (id),
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at  TIMESTAMPTZ
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_quotes_customer ON quotes (customer_id)",
    "CREATE INDEX IF NOT EXISTS idx_quotes_status ON quotes (status)",
    "CREATE INDEX IF NOT EXISTS idx_quotes_date ON quotes (quote_date DESC)",
    """
    CREATE TABLE IF NOT EXISTS quote_items (
        id           BIGSERIAL PRIMARY KEY,
        quote_id     BIGINT NOT NULL REFERENCES quotes (id) ON DELETE CASCADE,
        product_id   BIGINT NOT NULL REFERENCES products (id),
        variant_id   BIGINT REFERENCES product_variants (id),
        product_name TEXT NOT NULL,
        qty          NUMERIC(12,3) NOT NULL CHECK (qty > 0),
        unit_price   NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
        tax_rate     NUMERIC(5,2) NOT NULL DEFAULT 22,
        line_total   NUMERIC(12,2) NOT NULL
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_quote_items_quote ON quote_items (quote_id)",

    # --- purchase orders ------------------------------------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS purchase_orders (
        id            BIGSERIAL PRIMARY KEY,
        number        TEXT NOT NULL UNIQUE,
        order_date    DATE NOT NULL DEFAULT CURRENT_DATE,
        expected_date DATE,
        supplier_id   BIGINT NOT NULL REFERENCES suppliers (id),
        warehouse_id  BIGINT NOT NULL REFERENCES warehouses (id),
        status        TEXT NOT NULL DEFAULT 'draft'
                      CHECK (status IN ('draft', 'ordered', 'partial', 'received', 'cancelled')),
        subtotal      NUMERIC(12,2) NOT NULL DEFAULT 0,
        tax_total     NUMERIC(12,2) NOT NULL DEFAULT 0,
        total         NUMERIC(12,2) NOT NULL DEFAULT 0,
        notes         TEXT,
        user_id       BIGINT REFERENCES users (id),
        created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at    TIMESTAMPTZ
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_pos_supplier ON purchase_orders (supplier_id)",
    "CREATE INDEX IF NOT EXISTS idx_pos_status ON purchase_orders (status)",
    "CREATE INDEX IF NOT EXISTS idx_pos_date ON purchase_orders (order_date DESC)",
    """
    CREATE TABLE IF NOT EXISTS purchase_order_items (
        id                BIGSERIAL PRIMARY KEY,
        purchase_order_id BIGINT NOT NULL REFERENCES purchase_orders (id) ON DELETE CASCADE,
        product_id        BIGINT NOT NULL REFERENCES products (id),
        variant_id        BIGINT REFERENCES product_variants (id),
        product_name      TEXT NOT NULL,
        qty               NUMERIC(12,3) NOT NULL CHECK (qty > 0),
        unit_cost         NUMERIC(12,2) NOT NULL CHECK (unit_cost >= 0),
        tax_rate          NUMERIC(5,2) NOT NULL DEFAULT 22,
        line_total        NUMERIC(12,2) NOT NULL
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_po_items_order ON purchase_order_items (purchase_order_id)",

    # --- goods receipts ----------------------------------------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS goods_receipts (
        id                BIGSERIAL PRIMARY KEY,
        number            TEXT NOT NULL UNIQUE,
        purchase_order_id BIGINT REFERENCES purchase_orders (id),
        supplier_id       BIGINT NOT NULL REFERENCES suppliers (id),
        warehouse_id      BIGINT NOT NULL REFERENCES warehouses (id),
        received_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
        status            TEXT NOT NULL DEFAULT 'posted'
                          CHECK (status IN ('draft', 'posted')),
        notes             TEXT,
        user_id           BIGINT REFERENCES users (id),
        created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at        TIMESTAMPTZ
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_grn_po ON goods_receipts (purchase_order_id)",
    "CREATE INDEX IF NOT EXISTS idx_grn_supplier ON goods_receipts (supplier_id)",
    "CREATE INDEX IF NOT EXISTS idx_grn_date ON goods_receipts (received_at DESC)",
    """
    CREATE TABLE IF NOT EXISTS goods_receipt_items (
        id               BIGSERIAL PRIMARY KEY,
        goods_receipt_id BIGINT NOT NULL REFERENCES goods_receipts (id) ON DELETE CASCADE,
        product_id       BIGINT NOT NULL REFERENCES products (id),
        variant_id       BIGINT REFERENCES product_variants (id),
        qty              NUMERIC(12,3) NOT NULL CHECK (qty > 0),
        unit_cost        NUMERIC(12,2) NOT NULL CHECK (unit_cost >= 0),
        line_total       NUMERIC(12,2) NOT NULL
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_grn_items_receipt ON goods_receipt_items (goods_receipt_id)",

    # --- expenses ------------------------------------------------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS expenses (
        id             BIGSERIAL PRIMARY KEY,
        expense_date   DATE NOT NULL DEFAULT CURRENT_DATE,
        category       TEXT NOT NULL,
        description    TEXT,
        amount         NUMERIC(12,2) NOT NULL CHECK (amount > 0),
        payment_method TEXT NOT NULL DEFAULT 'cash'
                       CHECK (payment_method IN ('cash', 'card', 'transfer', 'other')),
        supplier_id    BIGINT REFERENCES suppliers (id),
        user_id        BIGINT REFERENCES users (id),
        notes          TEXT,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at     TIMESTAMPTZ
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses (expense_date DESC)",
    "CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses (category)",

    # --- audit logs --------------------------------------------------------------------------------------------------
    """
    CREATE TABLE IF NOT EXISTS audit_logs (
        id          BIGSERIAL PRIMARY KEY,
        occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        user_id     BIGINT REFERENCES users (id),
        action      TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id   BIGINT,
        details     JSONB NOT NULL DEFAULT '{}',
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs (entity_type, entity_id)",
    "CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs (user_id)",
    "CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_logs (occurred_at DESC)",

    # --- POS duplicate-submission guard (task #12) ------------------------------------
    # A client-generated idempotency key lets the POS retry a checkout safely:
    # the unique partial index makes the second submission return the first sale.
    "ALTER TABLE sales ADD COLUMN IF NOT EXISTS idempotency_key TEXT",
    "CREATE UNIQUE INDEX IF NOT EXISTS uq_sales_idempotency_key "
    "ON sales (idempotency_key) WHERE idempotency_key IS NOT NULL",
]

# Document-numbering sequences (gaps on rollback are accepted by design).
SEQUENCES = [
    "CREATE SEQUENCE IF NOT EXISTS seq_invoice",
    "CREATE SEQUENCE IF NOT EXISTS seq_sale",
    "CREATE SEQUENCE IF NOT EXISTS seq_return",
    "CREATE SEQUENCE IF NOT EXISTS seq_quote",
    "CREATE SEQUENCE IF NOT EXISTS seq_po",
    "CREATE SEQUENCE IF NOT EXISTS seq_grn",
    "CREATE SEQUENCE IF NOT EXISTS seq_adj",
]

TABLES = [
    "units_of_measure", "brands", "product_categories", "products",
    "product_images", "product_variants", "barcodes", "product_codes",
    "product_packages", "discount_rules", "customers",
    "suppliers", "addresses", "contacts", "warehouses", "roles",
    "permissions", "role_permissions", "users", "inventory",
    "inventory_movements", "stock_adjustments", "sales", "sale_items",
    "sale_payments", "sale_returns", "return_items", "quotes",
    "quote_items", "purchase_orders", "purchase_order_items",
    "goods_receipts", "goods_receipt_items", "expenses", "audit_logs",
]

# ---------------------------------------------------------------------------
# Seed data — guarded by a durable marker so re-runs are no-ops.
# ---------------------------------------------------------------------------

UNITS = [
    ("pc", "Piece", "count", 0),
    ("pack", "Pack", "count", 0),
    ("box", "Box", "count", 0),
    ("bag", "Bag", "count", 0),
    ("pair", "Pair", "count", 0),
    ("set", "Set", "count", 0),
    ("roll", "Roll", "count", 0),
    ("kg", "Kilogram", "weight", 3),
    ("m", "Meter", "length", 2),
    ("m2", "Square meter", "length", 2),
    ("L", "Litre", "volume", 3),
]

ROLES = [
    ("admin", "Full access", True),
    ("manager", "Day-to-day management", True),
    ("cashier", "POS sales only", True),
    ("warehouse", "Stock and receiving", True),
]

PERMISSIONS = [
    ("products.manage", "Create/edit products, categories, brands"),
    ("sales.create", "Ring up sales at POS"),
    ("sales.refund", "Approve sale returns"),
    ("quotes.manage", "Create and convert quotes"),
    ("purchase.manage", "Create purchase orders"),
    ("inventory.manage", "Adjust stock, receive goods"),
    ("reports.view", "View reports and dashboard"),
    ("users.manage", "Manage users and roles"),
    ("settings.manage", "Edit store settings"),
]

ROLE_PERMISSIONS = {
    "admin": [p[0] for p in PERMISSIONS],
    "manager": ["products.manage", "sales.create", "sales.refund",
                "quotes.manage", "purchase.manage", "inventory.manage",
                "reports.view"],
    "cashier": ["sales.create"],
    "warehouse": ["inventory.manage", "purchase.manage", "reports.view"],
}

WAREHOUSES = [
    ("MAIN", "Store floor", "Via Roma 1, Milano", True),
    ("YARD", "Yard storage", "Via Roma 1, Milano", False),
]

CATEGORIES = [
    "Hand Tools", "Power Tools", "Measuring Tools", "Screws and Fasteners",
    "Electrical Supplies", "Plumbing Supplies", "Paint and Accessories",
    "Adhesives and Sealants", "Construction Materials", "Gardening Tools",
    "Safety Equipment", "Household Hardware",
]

# Categories seeded by an earlier revision. The reconciliation step deactivates
# them (never deletes - categories are configurable data) once no active product
# references them.
RETIRED_CATEGORIES = [
    "Tools", "Fasteners", "Paint & Coatings", "General Hardware",
    "Electrical", "Plumbing", "Gardening", "Building Materials",
]

BRANDS = ["Bosch", "Stanley", "Makita", "Legrand", "Weber", "Trotter"]

USERS = [
    ("admin", "Anna Verdi", "anna.verdi@hardwarestore.example", "admin"),
    ("cashier1", "Sara Rossi", "sara.rossi@hardwarestore.example", "cashier"),
]

# Staff accounts for Settings > Users (admin/users action). Seeded once by
# _seed_staff; after that the rows are live data and setup never touches
# them again, so staff edits made in the UI persist across re-runs.
STAFF = [
    # (username, full_name, email, role, is_active)
    ("admin", "Anna Verdi", "anna.verdi@hardwarestore.example", "admin", True),
    ("lmoretti", "Luca Moretti", "luca.moretti@hardwarestore.example", "manager", True),
    ("cashier1", "Sara Rossi", "sara.rossi@hardwarestore.example", "cashier", True),
    ("dgrandi", "Davide Grandi", "davide.grandi@hardwarestore.example", "warehouse", True),
    ("pesposito", "Paolo Esposito", "paolo.esposito@hardwarestore.example", "cashier", False),
]

# The 16 tools identified from the reference image (Step 2 catalog).
# Prices are EXAMPLE values from the supplied image metadata; costs and
# stock are clearly marked sample data. Brands are unknown (NULL) — the
# image does not identify them and none are invented.
CATALOG_TOOLS = [
    # (sku, name, category, unit_code, description, price, cost, stock, image)
    ("IMG-001", "Claw hammer", "Hand Tools", "pc",
     "Steel claw hammer with a non-slip grip for driving and removing nails.",
     "14.90", "8.94", 24, "/products/tool-01.png"),
    ("IMG-002", "Cordless drill", "Power Tools", "pc",
     "Compact cordless drill for everyday drilling and screwdriving jobs.",
     "69.90", "41.94", 9, "/products/tool-02.png"),
    ("IMG-003", "Adjustable wrench", "Hand Tools", "pc",
     "Steel wrench with an adjustable jaw for gripping nuts and bolts of different sizes.",
     "12.90", "7.74", 18, "/products/tool-03.png"),
    ("IMG-004", "Screwdriver", "Hand Tools", "pc",
     "Hand screwdriver with a comfortable red handle for household repairs.",
     "5.90", "3.54", 40, "/products/tool-04.png"),
    ("IMG-005", "Tape measure", "Measuring Tools", "pc",
     "Retractable tape measure in a durable case for quick, accurate measurements.",
     "8.90", "5.34", 32, "/products/tool-05.png"),
    ("IMG-006", "Pliers", "Hand Tools", "pc",
     "All-purpose pliers with cushioned grips for holding, bending and cutting wire.",
     "11.90", "7.14", 21, "/products/tool-06.png"),
    ("IMG-007", "Screws (assorted)", "Screws and Fasteners", "pack",
     "Assorted metal screws for general fixing and assembly projects.",
     "4.90", "2.94", 55, "/products/tool-07.png"),
    ("IMG-008", "Box of nails", "Screws and Fasteners", "box",
     "Convenient box of metal nails for woodworking and general repairs.",
     "6.90", "4.14", 30, "/products/tool-08.png"),
    ("IMG-009", "Paint roller", "Paint and Accessories", "pc",
     "Paint roller with a soft sleeve for smooth coverage on walls and ceilings.",
     "9.90", "5.94", 26, "/products/tool-09.png"),
    ("IMG-010", "Paintbrush", "Paint and Accessories", "pc",
     "Wooden-handled paintbrush for trim, edges and small painting jobs.",
     "7.90", "4.74", 28, "/products/tool-10.png"),
    ("IMG-011", "Circular saw blade", "Power Tools", "pc",
     "Toothed circular saw blade for making clean cuts in suitable materials.",
     "19.90", "11.94", 14, "/products/tool-11.png"),
    ("IMG-012", "Spirit level", "Measuring Tools", "pc",
     "Lightweight spirit level with easy-to-read vials for horizontal and vertical alignment.",
     "13.90", "8.34", 16, "/products/tool-12.png"),
    ("IMG-013", "Padlock", "Household Hardware", "pc",
     "Metal padlock for securing lockers, gates and storage boxes.",
     "10.90", "6.54", 22, "/products/tool-13.png"),
    ("IMG-014", "Work gloves", "Safety Equipment", "pair",
     "Protective work gloves with reinforced palms for handling tools and materials.",
     "8.90", "5.34", 35, "/products/tool-14.png"),
    ("IMG-015", "Door hinge", "Household Hardware", "pc",
     "Metal door hinge with pre-drilled mounting holes for installation or replacement.",
     "5.90", "3.54", 44, "/products/tool-15.png"),
    ("IMG-016", "Duct tape", "Adhesives and Sealants", "roll",
     "Versatile gray duct tape for temporary repairs, bundling and sealing.",
     "6.90", "4.14", 38, "/products/tool-16.png"),
]

CUSTOMERS = [
    ("retail", "Giulia Ferrari", None, "3391234567", 0, "retail"),
    ("retail", "Marco Bianchi", None, "3389876543", 0, "retail"),
    ("trade", "Edilcostruzioni Srl", "IT12345678901", "0245678901", 30, "trade"),
]

SUPPLIERS = [
    ("ToolPro Distribuzione Srl", "IT09876543210", 3, 30),
    ("Ferramenta Lombarda Spa", "IT05554443332", 5, 45),
]


def _seed(cur):
    """Idempotent seed. Returns a summary dict of what was inserted."""
    cur.execute(
        "CREATE TABLE IF NOT EXISTS setup_seed_markers ("
        " key TEXT PRIMARY KEY, seeded_at TIMESTAMPTZ NOT NULL DEFAULT now())"
    )
    cur.execute("SELECT 1 FROM setup_seed_markers WHERE key = %s", ("v1-catalog",))
    if cur.fetchone():
        counts = {}
        for table in ("products", "product_images", "inventory", "product_categories",
                      "brands", "units_of_measure", "customers", "suppliers",
                      "users", "roles", "permissions", "warehouses"):
            cur.execute(f"SELECT count(*) FROM {table}")
            counts[table] = cur.fetchone()[0]
        return {"skipped": "seed marker v1-catalog already present", "counts": counts}

    inserted = {}

    # Units of measure
    cur.executemany(
        "INSERT INTO units_of_measure (code, name, kind, decimals) "
        "VALUES (%s, %s, %s, %s) ON CONFLICT DO NOTHING",
        UNITS,
    )
    inserted["units_of_measure"] = len(UNITS)

    # Brands
    cur.executemany(
        "INSERT INTO brands (name) VALUES (%s) ON CONFLICT DO NOTHING",
        [(b,) for b in BRANDS],
    )
    inserted["brands"] = len(BRANDS)

    # Categories
    for i, name in enumerate(CATEGORIES):
        cur.execute(
            "INSERT INTO product_categories (name, sort_order) VALUES (%s, %s) "
            "ON CONFLICT DO NOTHING",
            (name, i),
        )
    inserted["product_categories"] = len(CATEGORIES)

    # Warehouses
    cur.executemany(
        "INSERT INTO warehouses (code, name, address, is_default) "
        "VALUES (%s, %s, %s, %s) ON CONFLICT DO NOTHING",
        WAREHOUSES,
    )
    inserted["warehouses"] = len(WAREHOUSES)

    # Roles + permissions + mapping
    cur.executemany(
        "INSERT INTO roles (name, description, is_system) VALUES (%s, %s, %s) "
        "ON CONFLICT (name) DO NOTHING",
        ROLES,
    )
    cur.executemany(
        "INSERT INTO permissions (code, description) VALUES (%s, %s) "
        "ON CONFLICT (code) DO NOTHING",
        PERMISSIONS,
    )
    for role_name, codes in ROLE_PERMISSIONS.items():
        cur.execute(
            "INSERT INTO role_permissions (role_id, permission_id) "
            "SELECT r.id, p.id FROM roles r, permissions p "
            "WHERE r.name = %s AND p.code = ANY(%s::text[]) "
            "ON CONFLICT DO NOTHING",
            (role_name, codes),
        )
    inserted["roles"] = len(ROLES)
    inserted["permissions"] = len(PERMISSIONS)

    # Users (password_hash NULL until the auth stage; sample accounts)
    cur.executemany(
        "INSERT INTO users (username, full_name, email, role_id) "
        "VALUES (%s, %s, %s, (SELECT id FROM roles WHERE name = %s)) "
        "ON CONFLICT (username) DO NOTHING",
        [(u, f, e, r) for (u, f, e, r) in USERS],
    )
    inserted["users"] = len(USERS)

    # The 16 catalog tools + images + opening stock
    cur.execute("SELECT id FROM warehouses WHERE code = 'MAIN'")
    main_wh = cur.fetchone()[0]
    cur.execute("SELECT id FROM units_of_measure WHERE code = 'pc'")
    unit_pc = cur.fetchone()[0]

    product_ids = {}
    for (sku, name, category, unit_code, desc, price, cost, stock, image) in CATALOG_TOOLS:
        cur.execute("SELECT id FROM units_of_measure WHERE code = %s", (unit_code,))
        unit_id = cur.fetchone()[0]
        cur.execute(
            "INSERT INTO products (sku, name, description, category_id, brand_id, "
            "unit_id, cost_price, sale_price, tax_rate, reorder_level, shelf_location) "
            "VALUES (%s, %s, %s, (SELECT id FROM product_categories WHERE name = %s), "
            "NULL, %s, %s, %s, 22, %s, %s) ON CONFLICT DO NOTHING "
            "RETURNING id",
            (sku, name, desc, category, unit_id, cost, price,
             max(3, round(stock * 0.25)), "IMG-SHELF"),
        )
        row = cur.fetchone()
        if row:
            product_ids[sku] = row[0]
        else:
            cur.execute("SELECT id FROM products WHERE sku = %s", (sku,))
            product_ids[sku] = cur.fetchone()[0]

        pid = product_ids[sku]
        cur.execute(
            "INSERT INTO product_images (product_id, url, alt_text, sort_order, is_primary) "
            "VALUES (%s, %s, %s, 0, TRUE) ON CONFLICT DO NOTHING",
            (pid, image, name),
        )
        cur.execute(
            "INSERT INTO inventory (warehouse_id, product_id, qty_on_hand) "
            "VALUES (%s, %s, %s) ON CONFLICT DO NOTHING",
            (main_wh, pid, stock),
        )
    inserted["products"] = len(CATALOG_TOOLS)
    inserted["product_images"] = len(CATALOG_TOOLS)
    inserted["inventory"] = len(CATALOG_TOOLS)

    # Sample customers + suppliers
    cur.executemany(
        "INSERT INTO customers (kind, name, vat_number, phone, payment_terms_days, price_list) "
        "VALUES (%s, %s, %s, %s, %s, %s) ON CONFLICT DO NOTHING",
        CUSTOMERS,
    )
    cur.executemany(
        "INSERT INTO suppliers (name, vat_number, lead_time_days, payment_terms_days) "
        "VALUES (%s, %s, %s, %s) ON CONFLICT DO NOTHING",
        SUPPLIERS,
    )
    inserted["customers"] = len(CUSTOMERS)
    inserted["suppliers"] = len(SUPPLIERS)

    cur.execute(
        "INSERT INTO setup_seed_markers (key) VALUES (%s) ON CONFLICT DO NOTHING",
        ("v1-catalog",),
    )
    return {"inserted": inserted}


def _seed_staff(cur):
    """One-time staff migration (marker 'v2-staff'): bring the two bootstrap
    rows up to the staff personas and add the remaining accounts. Guarded by
    a durable marker, so once it has run, later user edits in Settings are
    never overwritten by setup re-runs."""
    cur.execute(
        "SELECT 1 FROM setup_seed_markers WHERE key = %s", ("v2-staff",)
    )
    if cur.fetchone():
        return {"skipped": "seed marker v2-staff already present"}

    for (username, full_name, email, role, is_active) in STAFF:
        cur.execute(
            "UPDATE users SET full_name = %s, email = %s, is_active = %s, "
            "updated_at = now() WHERE username = %s",
            (full_name, email, is_active, username),
        )
        if cur.rowcount == 0:
            cur.execute(
                "INSERT INTO users (username, full_name, email, role_id, is_active) "
                "VALUES (%s, %s, %s, "
                "(SELECT id FROM roles WHERE name = %s), %s) "
                "ON CONFLICT (username) DO NOTHING",
                (username, full_name, email, role, is_active),
            )

    cur.execute(
        "INSERT INTO setup_seed_markers (key) VALUES (%s) ON CONFLICT DO NOTHING",
        ("v2-staff",),
    )
    return {"inserted_or_updated": len(STAFF)}


def _reconcile_units(cur):
    """Idempotent unit reconciliation, run on every setup regardless of the
    one-time seed marker: ensure the standard UNITS exist (upsert by code,
    re-activate). Units are configurable data, never deleted here."""
    for (code, name, kind, decimals) in UNITS:
        cur.execute(
            "SELECT id FROM units_of_measure "
            "WHERE lower(code) = lower(%s) AND deleted_at IS NULL",
            (code,),
        )
        row = cur.fetchone()
        if row:
            cur.execute(
                "UPDATE units_of_measure SET name = %s, kind = %s, decimals = %s, "
                "is_active = TRUE, deleted_at = NULL WHERE id = %s",
                (name, kind, decimals, row[0]),
            )
        else:
            cur.execute(
                "INSERT INTO units_of_measure (code, name, kind, decimals) "
                "VALUES (%s, %s, %s, %s)",
                (code, name, kind, decimals),
            )


def _reconcile_categories(cur):
    """Idempotent catalog reconciliation, run on every setup regardless of the
    one-time seed marker:
      1. ensure the standard CATEGORIES exist (upsert by name, re-activate);
      2. point the seeded tools at their standard category (by sku);
      3. deactivate retired sample categories no active product uses.
    Never deletes categories - they are configurable data."""
    for i, name in enumerate(CATEGORIES):
        cur.execute(
            "SELECT id FROM product_categories "
            "WHERE lower(name) = lower(%s) AND deleted_at IS NULL",
            (name,),
        )
        row = cur.fetchone()
        if row:
            cur.execute(
                "UPDATE product_categories "
                "SET sort_order = %s, is_active = TRUE, deleted_at = NULL, "
                "updated_at = now() WHERE id = %s",
                (i, row[0]),
            )
        else:
            cur.execute(
                "INSERT INTO product_categories (name, sort_order) "
                "VALUES (%s, %s)",
                (name, i),
            )

    for tool in CATALOG_TOOLS:
        sku, category = tool[0], tool[2]
        cur.execute(
            "UPDATE products p SET category_id = c.id, updated_at = now() "
            "FROM product_categories c "
            "WHERE p.sku = %s AND p.deleted_at IS NULL "
            "AND lower(c.name) = lower(%s) AND c.deleted_at IS NULL",
            (sku, category),
        )

    for name in RETIRED_CATEGORIES:
        cur.execute(
            "UPDATE product_categories SET is_active = FALSE, updated_at = now() "
            "WHERE lower(name) = lower(%s) AND deleted_at IS NULL "
            "AND NOT EXISTS ("
            "  SELECT 1 FROM products p "
            "  WHERE p.category_id = product_categories.id "
            "    AND p.deleted_at IS NULL"
            ")",
            (name,),
        )


def main(args, ctx=None):
    if not ctx or not hasattr(ctx, "POSTGRESQL"):
        return {"success": False, "data": None, "error": "Database not configured"}

    conn = ctx.POSTGRESQL
    try:
        with conn.transaction():
            with conn.cursor() as cur:
                for stmt in DDL:
                    cur.execute(stmt)
                for stmt in SEQUENCES:
                    cur.execute(stmt)
                seed_result = _seed(cur)
                staff_result = _seed_staff(cur)
                _reconcile_units(cur)
                _reconcile_categories(cur)
        return {
            "success": True,
            "data": {
                "tables": len(TABLES),
                "sequences": len(SEQUENCES),
                "seed": seed_result,
                "staff": staff_result,
            },
            "error": None,
        }
    except Exception as e:  # pragma: no cover - surfaced via action result
        conn.rollback()
        return {"success": False, "data": None, "error": f"{type(e).__name__}: {e}"}