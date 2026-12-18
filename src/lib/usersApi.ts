// Typed client for the OpenServerless admin/users action (staff accounts).
//
// Every action answers with the {success, data, error} envelope, and the
// generated wrapper may nest that envelope under a top-level "body" key, so
// unwrap() normalises both shapes before the app reads any field.

export type StaffRole = "admin" | "manager" | "cashier" | "warehouse";

export interface StaffUser {
  id: number;
  username: string;
  full_name: string;
  email: string | null;
  role: StaffRole | string;
  role_description: string | null;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string | null;
}

export interface StaffListResponse {
  items: StaffUser[];
  total: number;
  page: number;
  page_size: number;
}

export interface StaffInput {
  username: string;
  full_name: string;
  email?: string | null;
  role: StaffRole | string;
  is_active?: boolean;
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

// --- staff accounts -----------------------------------------------------------------

export function listUsers(params: Record<string, unknown> = {}): Promise<StaffListResponse> {
  return apiFetch<StaffListResponse>(`admin/users${toQuery(params)}`);
}

export function getUser(id: number | string): Promise<StaffUser> {
  return apiFetch<StaffUser>(`admin/users/${id}`);
}

export function createUser(payload: StaffInput): Promise<StaffUser> {
  return apiFetch<StaffUser>("admin/users", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateUser(
  id: number | string,
  payload: Partial<StaffInput>,
): Promise<StaffUser> {
  return apiFetch<StaffUser>(`admin/users/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function setUserActive(
  id: number | string,
  is_active: boolean,
): Promise<StaffUser> {
  return updateUser(id, { is_active });
}

export function archiveUser(id: number | string): Promise<{ id: number; archived: boolean }> {
  return apiFetch<{ id: number; archived: boolean }>(`admin/users/${id}`, {
    method: "DELETE",
  });
}
