// React Query hooks over the returns API (src/lib/returnsApi.ts).

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  actReturn,
  createReturn,
  getReturn,
  listReturns,
  type CreateReturnPayload,
  type ReturnAction,
  type ReturnQuery,
} from "@/lib/returnsApi";

export function useReturns(params: ReturnQuery = {}) {
  return useQuery({
    queryKey: ["returns", params],
    queryFn: () => listReturns(params),
    placeholderData: keepPreviousData,
  });
}

export function useReturn(id: number | string | undefined) {
  return useQuery({
    queryKey: ["return", id],
    queryFn: () => getReturn(id as number | string),
    enabled: id !== undefined && id !== null && id !== "",
  });
}

/** Create / approve / reject / complete mutations. Approvals restore stock,
 *  so product + sale queries are invalidated alongside returns. */
export function useReturnMutations() {
  const queryClient = useQueryClient();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["returns"] });
    queryClient.invalidateQueries({ queryKey: ["return"] });
    queryClient.invalidateQueries({ queryKey: ["sales"] });
    queryClient.invalidateQueries({ queryKey: ["sale"] });
    queryClient.invalidateQueries({ queryKey: ["products"] });
    queryClient.invalidateQueries({ queryKey: ["product"] });
  };

  const create = useMutation({
    mutationFn: (payload: CreateReturnPayload) => createReturn(payload),
    onSuccess: invalidate,
  });

  const act = useMutation({
    mutationFn: ({ id, action, reason }: { id: number | string; action: ReturnAction; reason?: string }) =>
      actReturn(id, action, reason),
    onSuccess: invalidate,
  });

  return { create, act };
}
