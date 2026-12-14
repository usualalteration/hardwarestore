// Typed client for the OpenServerless parties actions (backend step #10).
//
// Every action answers with the {success, data, error} envelope, and the
// generated wrapper may nest that envelope under a top-level "body" key, so
// unwrap() normalises both shapes before the app reads any field.

export interface PartyAddress {
  id: number;
  label: string;
  line1: string;
  line2: string | null;
  city: string | null;
  region: string | null;
  postal_code: string | null;
  country: string;
  is_default: boolean;
}

export interface PartyContact {
  id: number;
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
  is_primary: boolean;
}

export interface CustomerSale {
  id: number;
  number: string;
  sale_date: string;
  status: string;
  subtotal: number;
  tax_total: number;
  discount: number;
  total: number;
}

export interface CustomerStats {
  completed_orders: number;
  total_spent: number;
  last_purchase_date: string | null;
  return_count: number;
}

export interface PartyCustomer {
  id: number;
  kind: "retail" | "trade";
  name: string;
  vat_number: string | null;
  email: string | null;
  phone: string | null;
  payment_terms_days: number;
  price_list: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string | null;
  order_count: number;
  total_spent: number;
  // Detail-only fields returned by GET /parties/customers/<id>.
  addresses?: PartyAddress[];
  contacts?: PartyContact[];
  billing?: PartyAddress | null;
  purchase_history?: CustomerSale[];
  stats?: CustomerStats;
}

export interface SupplierPurchaseOrder {
  id: number;
  number: string;
  order_date: string;
  expected_date: string | null;
  status: string;
  subtotal: number;
  tax_total: number;
  total: number;
}

export interface SupplierGoodsReceipt {
  id: number;
  number: string;
  received_at: string;
  status: string;
  total: number;
}

export interface SupplierProduct {
  id: number;
  sku: string;
  name: string;
  sale_price: number;
  order_count: number;
  total_qty: number;
}

export interface SupplierStats {
  orders: number;
  total_purchased: number;
  last_order_date: string | null;
  product_count: number;
}

export interface PartySupplier {
  id: number;
  name: string;
  vat_number: string | null;
  email: string | null;
  phone: string | null;
  lead_time_days: number;
  payment_terms_days: number;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string | null;
  order_count: number;
  total_purchased: number;
  // Detail-only fields returned by GET /parties/suppliers/<id>.
  addresses?: PartyAddress[];
  contacts?: PartyContact[];
  products?: SupplierProduct[];
  purchase_orders?: SupplierPurchaseOrder[];
  goods_receipts?: SupplierGoodsReceipt[];
  stats?: SupplierStats;
}

export interface PartyListResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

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
    if (value === undefined || value === null || value === "") continue;
    qs.set(key, String(value));
  }
  const suffix = qs.toString();
  return suffix ? `?${suffix}` : "";
}

// --- customers ------------------------------------------------------------------

export function listCustomers(
  params: Record<string, unknown> = {},
): Promise<PartyListResponse<PartyCustomer>> {
  return apiFetch<PartyListResponse<PartyCustomer>>(
    `parties/customers${toQuery(params)}`,
  );
}

export function getCustomer(id: number | string): Promise<PartyCustomer> {
  return apiFetch<PartyCustomer>(`parties/customers/${id}`);
}

export function createCustomer(
  payload: Record<string, unknown>,
): Promise<PartyCustomer> {
  return apiFetch<PartyCustomer>("parties/customers", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateCustomer(
  id: number | string,
  payload: Record<string, unknown>,
): Promise<PartyCustomer> {
  return apiFetch<PartyCustomer>(`parties/customers/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function archiveCustomer(
  id: number | string,
): Promise<{ id: number; archived: boolean }> {
  return apiFetch<{ id: number; archived: boolean }>(
    `parties/customers/${id}`,
    { method: "DELETE" },
  );
}

// --- suppliers ------------------------------------------------------------------

export function listSuppliers(
  params: Record<string, unknown> = {},
): Promise<PartyListResponse<PartySupplier>> {
  return apiFetch<PartyListResponse<PartySupplier>>(
    `parties/suppliers${toQuery(params)}`,
  );
}

export function getSupplier(id: number | string): Promise<PartySupplier> {
  return apiFetch<PartySupplier>(`parties/suppliers/${id}`);
}

export function createSupplier(
  payload: Record<string, unknown>,
): Promise<PartySupplier> {
  return apiFetch<PartySupplier>("parties/suppliers", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateSupplier(
  id: number | string,
  payload: Record<string, unknown>,
): Promise<PartySupplier> {
  return apiFetch<PartySupplier>(`parties/suppliers/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function archiveSupplier(
  id: number | string,
): Promise<{ id: number; archived: boolean }> {
  return apiFetch<{ id: number; archived: boolean }>(
    `parties/suppliers/${id}`,
    { method: "DELETE" },
  );
}