import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, apiFetchForm } from "./client";

export interface Bus {
  _id: string;
  plateNumber: string;
  model: string;
  capacity: number;
  status: "active" | "under_maintenance" | "inactive";
  maintenanceNote?: string | null;
}

export interface BusRequest {
  _id: string;
  requester: { _id: string; name: string; email: string; matricule?: string | null; role: string };
  reason: string;
  travelDate: string;
  departureTime: string;
  destination: string;
  numberOfBuses: number;
  estimatedRiders: number | null;
  notes: string | null;
  status: "pending" | "approved" | "rejected";
  managerNote: string | null;
  reviewedBy: { _id: string; name: string } | null;
  reviewedAt: string | null;
  createdAt: string;
}

export function useMyBusRequests() {
  return useQuery({ queryKey: ["bus", "requests", "my"], queryFn: () => apiFetch<BusRequest[]>("/bus/requests/my") });
}
export function useAllBusRequests(enabled = true) {
  return useQuery({ queryKey: ["bus", "requests", "all"], queryFn: () => apiFetch<BusRequest[]>("/bus/requests"), enabled });
}
export function useCreateBusRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { reason: string; travelDate: string; departureTime: string; destination: string; numberOfBuses: number; estimatedRiders?: number; notes?: string }) =>
      apiFetch<BusRequest>("/bus/requests", { method: "POST", body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bus", "requests"] }),
  });
}
export function useReviewBusRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, managerNote }: { id: string; status: "approved" | "rejected"; managerNote?: string }) =>
      apiFetch<BusRequest>(`/bus/requests/${id}/review`, { method: "PATCH", body: { status, managerNote } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bus", "requests"] }),
  });
}

export interface BusRoute {
  _id: string;
  name: string;
  origin: string;
  destination: string;
  stops: string[];
  departureTime: string;
  estimatedArrival: string;
  distanceKm: number | null;
  bus: Bus | string;
  daysOfOperation: string[];
  isActive: boolean;
}

export interface BusReservation {
  _id: string;
  route: BusRoute | string;
  passenger: { _id: string; name: string; email: string; matricule?: string | null } | string;
  travelDate: string;
  seatNumber: number;
  status: "pending" | "confirmed" | "cancelled";
  createdAt: string;
}

export interface SeatAvailability {
  route: BusRoute;
  travelDate: string;
  totalSeats: number;
  bookedSeats: number[];
  availableSeats: number[];
  availableCount: number;
}

export interface FuelLog {
  _id: string;
  bus: Bus | string;
  route: BusRoute | string | null;
  date: string;
  driver: string;
  startOdometer: number;
  endOdometer: number;
  fuelFilled: number;
  pricePerLitre: number;
  notes?: string | null;
  submittedBy: { _id: string; name: string } | string;
  verification: { status: "pending" | "verified" | "rejected"; verifiedBy?: string | null; verifiedAt?: string | null };
}

const KEYS = {
  fleet: ["bus", "fleet"] as const,
  routes: ["bus", "routes"] as const,
  myReservations: ["bus", "reservations", "my"] as const,
  allReservations: ["bus", "reservations", "all"] as const,
  mileage: ["bus", "mileage"] as const,
};

/* ---------------- Fleet ---------------- */

export function useBuses() {
  return useQuery({ queryKey: KEYS.fleet, queryFn: () => apiFetch<Bus[]>("/bus/fleet") });
}
export function useCreateBus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<Bus>) => apiFetch<Bus>("/bus/fleet", { method: "POST", body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEYS.fleet }),
  });
}
export function useUpdateBus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: Partial<Bus> & { id: string }) => apiFetch<Bus>(`/bus/fleet/${id}`, { method: "PUT", body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEYS.fleet }),
  });
}
export function useDeleteBus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/bus/fleet/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEYS.fleet }),
  });
}

/* ---------------- Routes ---------------- */

export function useRoutes() {
  return useQuery({ queryKey: KEYS.routes, queryFn: () => apiFetch<BusRoute[]>("/bus/routes") });
}
export function useCreateRoute() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<BusRoute> & { bus: string }) => apiFetch<BusRoute>("/bus/routes", { method: "POST", body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEYS.routes }),
  });
}
export function useUpdateRoute() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: Partial<BusRoute> & { id: string; bus?: string }) => apiFetch<BusRoute>(`/bus/routes/${id}`, { method: "PUT", body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEYS.routes }),
  });
}

export function useSeatAvailability(routeId: string | undefined, travelDate: string) {
  return useQuery({
    queryKey: ["bus", "availability", routeId, travelDate],
    queryFn: () => apiFetch<SeatAvailability>(`/bus/routes/${routeId}/availability?travelDate=${travelDate}`),
    enabled: !!routeId && !!travelDate,
  });
}

/* ---------------- Reservations ---------------- */

export function useMyReservations() {
  return useQuery({ queryKey: KEYS.myReservations, queryFn: () => apiFetch<BusReservation[]>("/bus/reservations/my") });
}
export function useAllReservations(enabled = true) {
  return useQuery({ queryKey: KEYS.allReservations, queryFn: () => apiFetch<BusReservation[]>("/bus/reservations"), enabled });
}
export function useCreateReservation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { routeId: string; travelDate: string; seatNumber: number }) =>
      apiFetch<BusReservation>("/bus/reservations", { method: "POST", body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEYS.myReservations });
      qc.invalidateQueries({ queryKey: KEYS.allReservations });
      qc.invalidateQueries({ queryKey: ["bus", "availability"] });
    },
  });
}
export function useCancelReservation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/bus/reservations/${id}/cancel`, { method: "PATCH" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEYS.myReservations });
      qc.invalidateQueries({ queryKey: KEYS.allReservations });
      qc.invalidateQueries({ queryKey: ["bus", "availability"] });
    },
  });
}

/** Manager/admin only — confirms a pending reservation. */
export function useConfirmReservation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/bus/reservations/${id}/confirm`, { method: "PATCH" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEYS.myReservations });
      qc.invalidateQueries({ queryKey: KEYS.allReservations });
    },
  });
}

/* ---------------- Mileage / fuel ---------------- */

export function useFuelLogs() {
  return useQuery({ queryKey: KEYS.mileage, queryFn: () => apiFetch<FuelLog[]>("/bus/mileage") });
}
export function useAddFuelLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { busId: string; routeId?: string; date: string; driver: string; startOdometer: number; endOdometer: number; fuelFilled: number; pricePerLitre: number; notes?: string }) => {
      const form = new FormData();
      Object.entries(body).forEach(([k, v]) => { if (v !== undefined && v !== "") form.append(k, String(v)); });
      return apiFetchForm<FuelLog>("/bus/mileage", form, "POST");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEYS.mileage }),
  });
}
export function useVerifyFuelLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: "verified" | "rejected" }) =>
      apiFetch<FuelLog>(`/bus/mileage/${id}/verify`, { method: "PATCH", body: { status } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEYS.mileage }),
  });
}
