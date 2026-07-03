import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

export type BookingStatus =
  | "pending" | "approved" | "rejected" | "checked_out" | "returned" | "overdue" | "cancelled";

export interface BookingResource {
  _id: string;
  name: string;
  location: string;
  type: "equipment" | "lab" | "book" | "general";
  category: string | null;
}

export interface Booking {
  _id: string;
  resource: BookingResource;
  user: { _id: string; name: string; email: string; role: string };
  startTime: string | null;
  endTime: string | null;
  dueDate: string | null;
  checkOutDate: string | null;
  returnDate: string | null;
  purpose: string;
  status: BookingStatus;
  managerNote: string | null;
  checkoutCondition: string | null;
  checkoutNote: string | null;
  returnCondition: string | null;
  createdAt: string;
}

const BOOKINGS_KEY = ["bookings"] as const;

function getBookings(params: { status?: string; resourceType?: string } = {}): Promise<Booking[]> {
  const qs = new URLSearchParams(params as Record<string, string>).toString();
  return apiFetch<Booking[]>(`/bookings${qs ? `?${qs}` : ""}`);
}

function createBookingRequest(input: {
  resource: string;
  startTime?: string;
  endTime?: string;
  dueDate?: string;
  purpose: string;
  /** Staff only — books the item for another user (checkout desk). Verified server-side. */
  onBehalfOf?: string;
}): Promise<Booking> {
  return apiFetch<Booking>("/bookings", { method: "POST", body: input });
}

function cancelBookingRequest(id: string): Promise<{ message: string; booking: Booking }> {
  return apiFetch(`/bookings/${id}/cancel`, { method: "PATCH" });
}

function approveBookingRequest({ id, status, managerNote, dueDate }: { id: string; status: "approved" | "rejected"; managerNote?: string; dueDate?: string }): Promise<Booking> {
  return apiFetch<Booking>(`/bookings/${id}/status`, { method: "PATCH", body: { status, managerNote, dueDate } });
}

function checkOutBookingRequest({ id, note, condition }: { id: string; note?: string; condition?: string }): Promise<Booking> {
  return apiFetch<Booking>(`/bookings/${id}/checkout`, { method: "PATCH", body: { note, condition } });
}

function returnBookingRequest({ id, condition }: { id: string; condition?: string }): Promise<Booking> {
  return apiFetch<Booking>(`/bookings/${id}/return`, { method: "PATCH", body: { condition } });
}

/**
 * Bookings visible to the current user — students/faculty automatically get
 * only their own (enforced server-side); managers/admin see everything.
 * Pass `{ status, resourceType }` to filter further (e.g. the "My Borrowed
 * Assets" page uses this with no status filter, then splits client-side).
 */
export function useBookings(params: { status?: string; resourceType?: string } = {}) {
  return useQuery({
    queryKey: [...BOOKINGS_KEY, params],
    queryFn: () => getBookings(params),
  });
}

export function useCreateBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createBookingRequest,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BOOKINGS_KEY }),
  });
}

export interface AvailabilitySlot { startTime: string; endTime: string; status: string; }

/** Privacy-preserving busy/free slots for one resource over a date range —
 *  visible to everyone with bookings:view, not scoped to "my own bookings"
 *  like useBookings() is, since a shared room/lab calendar needs everyone to
 *  see when it's busy. Never includes who booked it or why. */
export function useResourceAvailability(resourceId: string | undefined, weekStart: string, weekEnd: string) {
  return useQuery({
    queryKey: ["bookings", "availability", resourceId, weekStart, weekEnd],
    queryFn: () => apiFetch<AvailabilitySlot[]>(`/bookings/resource/${resourceId}/availability?weekStart=${weekStart}&weekEnd=${weekEnd}`),
    enabled: !!resourceId,
  });
}

export function useCancelBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: cancelBookingRequest,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BOOKINGS_KEY }),
  });
}

/** Manager/admin only (route is gated by checkPermission("bookings","approve")). */
export function useApproveBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: approveBookingRequest,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BOOKINGS_KEY }),
  });
}

/** Booking owner (self-service) or manager/admin (handing the item over). */
export function useCheckOutBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: checkOutBookingRequest,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: BOOKINGS_KEY });
      queryClient.invalidateQueries({ queryKey: ["resources"] }); // availableCopies changed
    },
  });
}

/** Booking owner (self-service) or manager/admin (receiving the item back). */
export function useReturnBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: returnBookingRequest,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: BOOKINGS_KEY });
      queryClient.invalidateQueries({ queryKey: ["resources"] }); // availableCopies changed
    },
  });
}

function overrideBookingRequest({ id, justification }: { id: string; justification: string }): Promise<{ booking: Booking; displaced: Booking[] }> {
  return apiFetch(`/bookings/${id}/override`, { method: "PATCH", body: { justification } });
}

/** Manager/admin only — force-approves this booking and auto-cancels any
 *  *approved* booking it overlaps (with notification to the displaced user).
 *  Does not touch other *pending* competitors in the same slot — reject
 *  those separately with useApproveBooking({status:"rejected"}). */
export function useOverrideBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: overrideBookingRequest,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BOOKINGS_KEY }),
  });
}
