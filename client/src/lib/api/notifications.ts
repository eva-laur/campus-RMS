import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

export interface Notification {
  _id: string;
  recipient: string;
  title: string;
  message: string;
  type: "booking" | "result" | "attendance" | "general" | "announcement" | "class_cancellation";
  read: boolean;
  referenceId: string | null; // for type "announcement"/"class_cancellation", this is the Course._id
  createdAt: string;
}

const KEY = ["notifications", "me"] as const;

function getMyNotifications(): Promise<Notification[]> {
  return apiFetch<Notification[]>("/notifications/me");
}

export function useMyNotifications() {
  return useQuery({ queryKey: KEY, queryFn: getMyNotifications });
}

/** Faculty/admin only — recipients are derived server-side from the course's
 *  real enrollment (course.students), never from a client-supplied list. */
export function useSendCourseAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { courseId: string; title: string; message: string }) =>
      apiFetch<{ sent: number }>("/notifications/bulk", { method: "POST", body: { ...body, type: "announcement" } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

/** Same underlying endpoint as useSendCourseAnnouncement — a class
 *  cancellation IS a course announcement, just tagged with a distinct type
 *  so the Cancellations page can show only these, separate from the general
 *  Announcements inbox. There's no separate "class session" entity on the
 *  backend; the notification itself is the record. */
export function useSendClassCancellation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { courseId: string; title: string; message: string }) =>
      apiFetch<{ sent: number }>("/notifications/bulk", { method: "POST", body: { ...body, type: "class_cancellation" } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}
