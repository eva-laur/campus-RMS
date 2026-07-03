import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";
import type { Role } from "../role-context";

export interface UserRow {
  _id: string;
  name: string;
  email: string;
  role: Role;
  matricule: string | null;
  createdAt: string;
}

const USERS_KEY = ["users"] as const;

function getAllUsers(): Promise<UserRow[]> {
  return apiFetch<UserRow[]>("/users");
}

function updateUserRole(id: string, role: Role): Promise<UserRow> {
  return apiFetch<UserRow>(`/users/${id}`, { method: "PUT", body: { role } });
}

function deleteUser(id: string): Promise<{ message: string }> {
  return apiFetch(`/users/${id}`, { method: "DELETE" });
}

/** Admin-only: list every registered account. */
export interface BorrowerLookup {
  _id: string;
  name: string;
  email: string;
  matricule: string | null;
  role: Role;
}

/** Checkout-desk lookup — narrower than useUsers(): library/IT/lab managers
 *  can call this (users:lookup), not just admin (users:view). Modeled as a
 *  mutation since it's triggered imperatively (scan/type + look up), not a
 *  continuously-subscribed list. */
export function useLookupBorrower() {
  return useMutation({
    mutationFn: (matricule: string) => apiFetch<BorrowerLookup>(`/users/lookup/${encodeURIComponent(matricule)}`),
  });
}

export function useUsers() {
  return useQuery({ queryKey: USERS_KEY, queryFn: getAllUsers });
}

export function useUpdateUserRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, role }: { id: string; role: Role }) => updateUserRole(id, role),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: USERS_KEY }),
  });
}

export function useDeleteUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteUser(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: USERS_KEY }),
  });
}
