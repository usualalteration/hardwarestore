// Typed client for the OpenServerless catalog actions (backend step #6).
//
// Every action answers with the {success, data, error} envelope, and the
// generated wrapper may nest that envelope under a top-level "body" key, so
// unwrap() normalises both shapes before the app reads any field.

export interface ProductImage {
  id: number;
  url: string;
  alt_text: string | null;
  sort_order: number;
  is_primary: boolean;
}

export interface ProductVariant {
  id: number;
  sku: string | null;
  size: string | null;
  color: string | null;
  packaging: string | null;
  attributes: Record<string, unknown>;
  cost_price: number | null;
  sale_price: number | null;
}

export interface ProductCode {
  id: number;
  code: string;
  note: string | null;
}

export interface ProductBarcode {
  id: number;
  code: string;
  symbology: string;
  is_primary: boolean;
}

export interface CatalogProduct {
  id: number;
  sku: string;
  name: string;
  description: string | null;
  category_id: number | null;
  category: string | null;
  brand_id: number | null;
  brand: string | null;
  unit_id: number;
  unit: string;
  cost_price: number;
  sale_price: number;
  min_sale_price: number;
  tax_rate: number;
  reorder_level: number;
  shelf_location: string | null;
  has_variants: boolean;
  is_active: boolean;
  created_at: string;
  image: string | null;
  primary_barcode: string | null;
  stock: number;
  // Detail-only fields returned by GET /catalog/products/<id>.
  images?: ProductImage[];
  variants?: ProductVariant[];
  barcodes?: ProductBarcode[];
  codes?: ProductCode[];
}

export interface CatalogCategory {
  id: number;
  name: string;
  description: string | null;
  parent_id: number | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string | null;
  product_count?: number;
}

export interface CatalogBrand {
  id: number;
  name: string;
  country: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string | null;
  product_count?: number;
}

export interface CatalogUnit {
  id: number;
  code: string;
  name: string;
  kind: string;
  decimals: number;
  is_active: boolean;
  created_at: string;
  product_count?: number;
}

export interface ProductListResponse {
  items: CatalogProduct[];
  total: number;
  page: number;
  page_size: number;
}

export interface BarcodeLookup {
  barcode: ProductBarcode | null;
  matched?: "barcode" | "product_code";
  product_code?: { id: number; code: string } | null;
  product: CatalogProduct;
  variant: ProductVariant | null;
}

export interface CatalogBarcode {
  id: number;
  product_id: number;
  variant_id: number | null;
  code: string;
  symbology: string;
  is_primary: boolean;
  is_active: boolean;
  created_at: string;
  product_sku: string;
  product_name: string;
}

export type ProductQuery = {
  q?: string;
  code?: string;
  category?: string;
  brand?: string;
  stock?: "in" | "out" | "low";
  status?: "active" | "archived" | "all";
  sort_by?: string;
  order_dir?: "asc" | "desc";
  page?: number;
  page_size?: number;
};

/** Unwrap the action envelope (direct or nested under "body") or throw. */
async function unwrap<T>(response: Response): Promise<T> {
  let raw: unknown = null;
  try {
    raw = await response.json();
  } catch {
    raw = null;
  }
  const payload =
    raw && typeof raw === "object" && "body" in raw
      ? (raw as { body: unknown }).body
      : raw;
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }
  if (payload && typeof payload === "object") {
    const env = payload as { success?: boolean; data?: T; error?: string | null };
    if (env.success === false) {
      throw new Error(env.error || "Request failed");
    }
    if (env.success === true && "data" in env) {
      return env.data as T;
    }
  }
  return payload as T;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/my/${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  return unwrap<T>(response);
}

function toQuery(params: Record<string, unknown>): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "" || value === "all") continue;
    qs.set(key, String(value));
  }
  const suffix = qs.toString();
  return suffix ? `?${suffix}` : "";
}

// --- products -----------------------------------------------------------------

export function listProducts(params: ProductQuery = {}): Promise<ProductListResponse> {
  return apiFetch<ProductListResponse>(`catalog/products${toQuery(params)}`);
}

export function getProduct(id: number | string): Promise<CatalogProduct> {
  return apiFetch<CatalogProduct>(`catalog/products/${id}`);
}

export function createProduct(payload: Record<string, unknown>): Promise<CatalogProduct> {
  return apiFetch<CatalogProduct>("catalog/products", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateProduct(
  id: number | string,
  payload: Record<string, unknown>,
): Promise<CatalogProduct> {
  return apiFetch<CatalogProduct>(`catalog/products/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function archiveProduct(id: number | string): Promise<{ archived: number }> {
  return apiFetch<{ archived: number }>(`catalog/products/${id}`, { method: "DELETE" });
}

/** Permanently delete a product. Only allowed when it has no sales,
 *  movement, return, quote, PO or goods-receipt history; otherwise the
 *  server responds with a clear error and the caller should archive instead. */
export function deleteProduct(id: number | string): Promise<{ deleted: number; purged: boolean }> {
  return apiFetch<{ deleted: number; purged: boolean }>(`catalog/products/${id}`, {
    method: "DELETE",
    body: JSON.stringify({ purge: true }),
  });
}

// --- reference data -------------------------------------------------------------

export function listCategories(params: Record<string, unknown> = {}): Promise<{ items: CatalogCategory[]; total: number }> {
  return apiFetch(`catalog/categories${toQuery(params)}`);
}

export function listBrands(params: Record<string, unknown> = {}): Promise<{ items: CatalogBrand[]; total: number }> {
  return apiFetch(`catalog/brands${toQuery(params)}`);
}

export function listUnits(params: Record<string, unknown> = {}): Promise<{ items: CatalogUnit[]; total: number }> {
  return apiFetch(`catalog/units${toQuery(params)}`);
}

// --- barcodes --------------------------------------------------------------------

export function lookupBarcode(code: string): Promise<BarcodeLookup> {
  return apiFetch<BarcodeLookup>(`catalog/barcodes${toQuery({ code })}`);
}

export function listBarcodes(params: Record<string, unknown> = {}): Promise<{
  items: CatalogBarcode[];
  total: number;
  page: number;
  limit: number;
}> {
  return apiFetch(`catalog/barcodes${toQuery(params)}`);
}

export function createBarcode(payload: Record<string, unknown>): Promise<CatalogBarcode> {
  return apiFetch("catalog/barcodes", { method: "POST", body: JSON.stringify(payload) });
}

export function updateBarcode(
  id: number | string,
  payload: Record<string, unknown>,
): Promise<CatalogBarcode> {
  return apiFetch(`catalog/barcodes/${id}`, { method: "PUT", body: JSON.stringify(payload) });
}

export function deleteBarcode(id: number | string): Promise<{ id: number; deleted: boolean }> {
  return apiFetch(`catalog/barcodes/${id}`, { method: "DELETE" });
}

// --- categories ----------------------------------------------------------------

export function createCategory(payload: Record<string, unknown>): Promise<CatalogCategory> {
  return apiFetch("catalog/categories", { method: "POST", body: JSON.stringify(payload) });
}

export function updateCategory(
  id: number | string,
  payload: Record<string, unknown>,
): Promise<CatalogCategory> {
  return apiFetch(`catalog/categories/${id}`, { method: "PUT", body: JSON.stringify(payload) });
}

export function archiveCategory(id: number | string): Promise<{ id: number; archived: boolean }> {
  return apiFetch(`catalog/categories/${id}`, { method: "DELETE" });
}

// --- brands (management CRUD) ------------------------------------------------------

export function createBrand(payload: Record<string, unknown>): Promise<CatalogBrand> {
  return apiFetch("catalog/brands", { method: "POST", body: JSON.stringify(payload) });
}

export function updateBrand(
  id: number | string,
  payload: Record<string, unknown>,
): Promise<CatalogBrand> {
  return apiFetch(`catalog/brands/${id}`, { method: "PUT", body: JSON.stringify(payload) });
}

export function archiveBrand(id: number | string): Promise<{ id: number; archived: boolean }> {
  return apiFetch(`catalog/brands/${id}`, { method: "DELETE" });
}