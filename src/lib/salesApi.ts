// Typed client for the OpenServerless sales action (backend task #12).
//
// Every action answers with the {success, data, error} envelope, and the
// generated wrapper may nest that envelope under a top-level "body" key, so
// unwrap() normalises both shapes before the app reads any field.

export interface SaleLineItem {
  id: number;
  product_id: number;
  variant_id: number | null;
  product_name: string;
  sku: string;
  qty: number;
  unit_price: number;
  discount: number;
  tax_rate: number;
  line_total: number;
  unit: string;
}

export interface SalePayment {
  id: number;
  method: "cash" | "card" | "transfer" | "other";
  amount: number;
  paid_at: string;
  reference: string | null;
}

export interface SaleReturnRef {
  id: number;
  number: string;
  status: string;
  return_date: string;
  refund_total: number;
}

export interface Sale {
  id: number;
  number: string;
  occurred_at: string;
  sale_date: string;
  status: "draft" | "held" | "completed" | "refunded" | "cancelled";
  customer_id: number | null;
  customer: string | null;
  warehouse_id: number;
  warehouse: string;
  user: string | null;
  subtotal: number;
  discount: number;
  tax_total: number;
  total: number;
  item_count: number;
  payment_count: number;
  paid: number;
  // Detail-only fields returned by GET /sales/sales/<id>.
  items?: SaleLineItem[];
  payments?: SalePayment[];
  returns?: SaleReturnRef[];
  duplicate?: boolean;
}

export interface SaleListResponse {
  items: Sale[];
  total: number;
  page: number;
  page_size: number;
}

export interface CheckoutLine {
  product_id: number;
  variant_id?: number | null;
  qty: number;
  unit_price?: number;
  discount?: number;
}

export interface CheckoutPayload {
  items: CheckoutLine[];
  customer_id?: number | null;
  sale_discount?: number;
  notes?: string;
  idempotency_key?: string;
  payments: { method: "cash" | "card" | "transfer" | "other"; amount: number; reference?: string | null }[];
}

export type SaleQuery = {
  q?: string;
  status?: string;
  payment_method?: string;
  customer_id?: number;
  date_from?: string;
  date_to?: string;
  sort_by?: string;
  sort_dir?: "asc" | "desc";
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

export function listSales(params: SaleQuery = {}): Promise<SaleListResponse> {
  return apiFetch<SaleListResponse>(`sales/sales${toQuery(params)}`);
}

export function getSale(id: number | string): Promise<Sale> {
  return apiFetch<Sale>(`sales/sales/${id}`);
}

export function checkoutSale(payload: CheckoutPayload): Promise<Sale> {
  return apiFetch<Sale>("sales/sales", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function cancelSale(id: number | string, reason?: string): Promise<Sale> {
  return apiFetch<Sale>(`sales/sales/${id}`, {
    method: "PUT",
    body: JSON.stringify({ action: "cancel", reason: reason ?? null }),
  });
}
