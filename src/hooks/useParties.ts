// React Query hooks over the parties API (src/lib/partiesApi.ts).

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  archiveCustomer,
  archiveSupplier,
  createCustomer,
  createSupplier,
  getCustomer,
  getSupplier,
  listCustomers,
  listSuppliers,
  updateCustomer,
  updateSupplier,
} from "@/lib/partiesApi";

// --- queries ------------------------------------------------------------------

export function useCustomers(params: Record<string, unknown> = {}) {
  return useQuery({
    queryKey: ["customers", params],
    queryFn: () => listCustomers(params),
    placeholderData: keepPreviousData,
  });
}

export function useCustomer(id: number | string | undefined) {
  return useQuery({
    queryKey: ["customer", id],
    queryFn: () => getCustomer(id as number | string),
    enabled: id !== undefined && id !== null && id !== "",
  });
}

export function useSuppliers(params: Record<string, unknown> = {}) {
  return useQuery({
    queryKey: ["suppliers", params],
    queryFn: () => listSuppliers(params),
    placeholderData: keepPreviousData,
  });
}

export function useSupplier(id: number | string | undefined) {
  return useQuery({
    queryKey: ["supplier", id],
    queryFn: () => getSupplier(id as number | string),
    enabled: id !== undefined && id !== null && id !== "",
  });
}

// --- mutations ------------------------------------------------------------------

/** Customer create/update/archive mutations that refresh customer queries. */
export function useCustomerMutations() {
  const queryClient = useQueryClient();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["customers"] });
    queryClient.invalidateQueries({ queryKey: ["customer"] });
  };

  const create = useMutation({
    mutationFn: (payload: Record<string, unknown>) => createCustomer(payload),
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: number | string; payload: Record<string, unknown> }) =>
      updateCustomer(id, payload),
    onSuccess: invalidate,
  });

  const archive = useMutation({
    mutationFn: (id: number | string) => archiveCustomer(id),
    onSuccess: invalidate,
  });

  return { create, update, archive };
}

/** Supplier create/update/archive mutations that refresh supplier queries. */
export function useSupplierMutations() {
  const queryClient = useQueryClient();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["suppliers"] });
    queryClient.invalidateQueries({ queryKey: ["supplier"] });
  };

  const create = useMutation({
    mutationFn: (payload: Record<string, unknown>) => createSupplier(payload),
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: number | string; payload: Record<string, unknown> }) =>
      updateSupplier(id, payload),
    onSuccess: invalidate,
  });

  const archive = useMutation({
    mutationFn: (id: number | string) => archiveSupplier(id),
    onSuccess: invalidate,
  });

  return { create, update, archive };
}