// React Query hooks over the catalog API (src/lib/catalogApi.ts).

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  archiveBrand,
  archiveProduct,
  createBarcode,
  createBrand,
  createProduct,
  deleteBarcode,
  getProduct,
  listBarcodes,
  listBrands,
  listCategories,
  listProducts,
  listUnits,
  lookupBarcode,
  updateBarcode,
  updateBrand,
  updateProduct,
  type ProductQuery,
} from "@/lib/catalogApi";

export function useProducts(params: ProductQuery = {}) {
  return useQuery({
    queryKey: ["products", params],
    queryFn: () => listProducts(params),
  });
}

export function useProduct(id: number | string | undefined) {
  return useQuery({
    queryKey: ["product", id],
    queryFn: () => getProduct(id as number | string),
    enabled: id !== undefined && id !== null && id !== "",
  });
}

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: () => listCategories({ is_active: "true", limit: 200 }),
  });
}

export function useBrands(params: Record<string, unknown> = {}) {
  // Callers may pass explicit filters (e.g. {q, limit}); default to the
  // active-brand reference list used by product forms.
  const query = Object.keys(params).length > 0 ? params : { is_active: "true", limit: 200 };
  return useQuery({
    queryKey: ["brands", query],
    queryFn: () => listBrands(query),
  });
}

export function useUnits() {
  return useQuery({
    queryKey: ["units"],
    queryFn: () => listUnits({ is_active: "true", limit: 200 }),
  });
}

export function useBarcodeLookup() {
  return useMutation({
    mutationFn: (code: string) => lookupBarcode(code),
  });
}

export function useBarcodes(params: Record<string, unknown> = {}) {
  return useQuery({
    queryKey: ["barcodes", params],
    queryFn: () => listBarcodes(params),
  });
}

/** Create/update/delete mutations that refresh barcode + product queries. */
export function useBarcodeMutations() {
  const queryClient = useQueryClient();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["barcodes"] });
    queryClient.invalidateQueries({ queryKey: ["products"] });
    queryClient.invalidateQueries({ queryKey: ["product"] });
  };

  const create = useMutation({
    mutationFn: (payload: Record<string, unknown>) => createBarcode(payload),
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: number | string; payload: Record<string, unknown> }) =>
      updateBarcode(id, payload),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: number | string) => deleteBarcode(id),
    onSuccess: invalidate,
  });

  return { create, update, remove };
}

/** Brand management mutations that refresh brand + product queries. */
export function useBrandMutations() {
  const queryClient = useQueryClient();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["brands"] });
    queryClient.invalidateQueries({ queryKey: ["products"] });
    queryClient.invalidateQueries({ queryKey: ["product"] });
  };

  const create = useMutation({
    mutationFn: (payload: Record<string, unknown>) => createBrand(payload),
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: number | string; payload: Record<string, unknown> }) =>
      updateBrand(id, payload),
    onSuccess: invalidate,
  });

  const archive = useMutation({
    mutationFn: (id: number | string) => archiveBrand(id),
    onSuccess: invalidate,
  });

  return { create, update, archive };
}

/** Create/update/archive mutations that refresh every product query. */
export function useProductMutations() {
  const queryClient = useQueryClient();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["products"] });
    queryClient.invalidateQueries({ queryKey: ["product"] });
  };

  const create = useMutation({
    mutationFn: (payload: Record<string, unknown>) => createProduct(payload),
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: number | string; payload: Record<string, unknown> }) =>
      updateProduct(id, payload),
    onSuccess: invalidate,
  });

  const archive = useMutation({
    mutationFn: (id: number | string) => archiveProduct(id),
    onSuccess: invalidate,
  });

  return { create, update, archive };
}