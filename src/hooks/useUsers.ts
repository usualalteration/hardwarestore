// React Query hooks over the admin/users API (src/lib/usersApi.ts).

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  archiveUser,
  createUser,
  getUser,
  listUsers,
  setUserActive,
  updateUser,
  type StaffInput,
} from "@/lib/usersApi";

// --- queries ------------------------------------------------------------------

export function useUsers(params: Record<string, unknown> = {}) {
  return useQuery({
    queryKey: ["users", params],
    queryFn: () => listUsers(params),
    placeholderData: keepPreviousData,
  });
}

export function useUser(id: number | string | undefined) {
  return useQuery({
    queryKey: ["user", id],
    queryFn: () => getUser(id as number | string),
    enabled: id !== undefined && id !== null && id !== "",
  });
}

// --- mutations ------------------------------------------------------------------

/** Staff create/update/enable-disable/archive mutations that refresh user queries. */
export function useUserMutations() {
  const queryClient = useQueryClient();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["users"] });
    queryClient.invalidateQueries({ queryKey: ["user"] });
  };

  const create = useMutation({
    mutationFn: (payload: StaffInput) => createUser(payload),
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: number | string; payload: Partial<StaffInput> }) =>
      updateUser(id, payload),
    onSuccess: invalidate,
  });

  const setActive = useMutation({
    mutationFn: ({ id, isActive }: { id: number | string; isActive: boolean }) =>
      setUserActive(id, isActive),
    onSuccess: invalidate,
  });

  const archive = useMutation({
    mutationFn: (id: number | string) => archiveUser(id),
    onSuccess: invalidate,
  });

  return { create, update, setActive, archive };
}
