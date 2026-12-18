// React Query hooks over the sales API (src/lib/salesApi.ts).

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  cancelSale,
  checkoutSale,
  getSale,
  listSales,
  type CheckoutPayload,
  type SaleQuery,
} from "@/lib/salesApi";

export function useSales(params: SaleQuery = {}) {
  return useQuery({
    queryKey: ["sales", params],
    queryFn: () => listSales(params),
    placeholderData: keepPreviousData,
  });
}

export function useSale(id: number | string | undefined) {
  return useQuery({
    queryKey: ["sale", id],
    queryFn: () => getSale(id as number | string),
    enabled: id !== undefined && id !== null && id !== "",
  });
}

/** POS checkout. Invalidates sales and catalog stock so the UI reflects the
 *  server-side transaction (stock decrement + audit trail). */
export function useCheckout() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CheckoutPayload) => checkoutSale(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sales"] });
      queryClient.invalidateQueries({ queryKey: ["sale"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["product"] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
  });
}

/** Cancel (void) a completed sale; stock is restored server-side. */
export function useCancelSale() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }: { id: number | string; reason?: string }) =>
      cancelSale(id, reason),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["sales"] });
      queryClient.invalidateQueries({ queryKey: ["sale", String(variables.id)] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
    },
  });
}
