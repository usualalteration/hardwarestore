// Typed client for the OpenServerless sales returns action.
//
// Every action answers with the {success, data, error} envelope, and the
// generated wrapper may nest that envelope under a top-level "body" key, so
// unwrap() normalises both shapes before the app reads any field.

import type { Sale } from "@/lib/salesApi";

export interface ReturnItem {
  id: number;
  sale_item_id: number;
  product_id: number;
  variant_id: number | null;
  qty: number;
  unit_price: number;
  line_total: number;
  product_name: string;
  sku: string;
  sold_name: string;
  unit: string;
}

export interface SaleReturn {
  id: number;
  number: string;
  occurred_at: string;
  return_date: string;
  reason: string;
  restock: boolean;
  status: "pending" | "approved" | "completed" | "rejected";
  refund_total: number;
  sale_id: number;
  sale_number: string;
  sale_status: string;
  customer_id: number | null;
  customer: string | null;
  warehouse_id: number;
  warehouse: string;
  user: string | null;
  item_count: number;
  // Detail-only field returned by GET /sales/returns/<id>.
  items?: ReturnItem[];
}

export interface ReturnListResponse {
  items: SaleReturn[];
  total: number;
  page: number;
  page_size: number;
}

export type ReturnAction = "approve" | "reject" | "complete";

export interface CreateReturnPayload {
  sale_id: number;
  reason: string;
  restock?: boolean;
  items: { sale_item_id: number; qty: number }[];
}

export type ReturnQuery = {
  q?: string;
  status?: string;
  sale_id?: number;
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

export function listReturns(params: ReturnQuery = {}): Promise<ReturnListResponse> {
  return apiFetch<ReturnListResponse>(`sales/returns${toQuery(params)}`);
}

export function getReturn(id: number | string): Promise<SaleReturn> {
  return apiFetch<SaleReturn>(`sales/returns/${id}`);
}

/** Record a return request against a completed sale (status starts pending). */
export function createReturn(payload: CreateReturnPayload): Promise<SaleReturn> {
  return apiFetch<SaleReturn>("sales/returns", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** Approve (restocks when the return asks for it), reject or complete a return. */
export function actReturn(id: number | string, action: ReturnAction, reason?: string): Promise<SaleReturn> {
  return apiFetch<SaleReturn>(`sales/returns/${id}`, {
    method: "PUT",
    body: JSON.stringify({ action, reason: reason ?? null }),
  });
}

/** Re-exported so pages can load a sale's items when recording a return. */
export type { Sale };
