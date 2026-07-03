import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

export type ResourceType = "equipment" | "lab" | "book" | "general";
export type ResourceStatus = "available" | "unavailable" | "under_maintenance";

export interface Resource {
  _id: string;
  name: string;
  location: string;
  quantity: number;
  type: ResourceType;
  category: string | null;
  isbn: string | null;
  author: string | null;
  totalCopies: number;
  availableCopies: number;
  brand: string | null;
  speciality: string | null;
  level: string | null;
  assetTag: string | null;
  condition: "Excellent" | "Good" | "Worn" | "Faulty" | null;
  status: ResourceStatus;
  maintenanceNote: string | null;
  createdAt: string;
}

const RESOURCES_KEY = ["resources"] as const;

function getResources(params: { type?: ResourceType; search?: string } = {}): Promise<Resource[]> {
  const qs = new URLSearchParams(params as Record<string, string>).toString();
  return apiFetch<Resource[]>(`/resources${qs ? `?${qs}` : ""}`);
}

function createResourceRequest(input: Partial<Resource>): Promise<Resource> {
  return apiFetch<Resource>("/resources", { method: "POST", body: input });
}

function updateResourceRequest({ id, ...input }: Partial<Resource> & { id: string }): Promise<Resource> {
  return apiFetch<Resource>(`/resources/${id}`, { method: "PUT", body: input });
}

function deleteResourceRequest(id: string): Promise<{ message: string }> {
  return apiFetch(`/resources/${id}`, { method: "DELETE" });
}

/** `type` narrows to one resource type — e.g. "book" for the library page,
 *  "equipment" for IT, "lab" for lab halls. Omit for the full catalog. */
export function useResources(params: { type?: ResourceType; search?: string } = {}) {
  return useQuery({
    queryKey: [...RESOURCES_KEY, params],
    queryFn: () => getResources(params),
  });
}

export function useCreateResource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createResourceRequest,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: RESOURCES_KEY }),
  });
}

export function useUpdateResource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateResourceRequest,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: RESOURCES_KEY }),
  });
}

export function useDeleteResource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteResourceRequest,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: RESOURCES_KEY }),
  });
}
