import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";
import type { Course } from "./courses";

export interface AttendanceRecord { student: { _id: string; name: string; email: string } | string; status: "present" | "absent" | "late"; }
export interface AttendanceSession {
  _id: string;
  course: Course | string;
  lecturer: { _id: string; name: string; email: string } | string;
  date: string;
  records: AttendanceRecord[];
}

/** Every session for one course (faculty marking view). */
export function useAttendanceByCourse(courseId: string | undefined) {
  return useQuery({
    queryKey: ["attendance", "course", courseId],
    queryFn: () => apiFetch<AttendanceSession[]>(`/attendance/course/${courseId}`),
    enabled: !!courseId,
  });
}

/** Every session a given student appears in (their own — used on the student logbook view). */
export function useAttendanceByStudent(studentId: string | undefined) {
  return useQuery({
    queryKey: ["attendance", "student", studentId],
    queryFn: () => apiFetch<AttendanceSession[]>(`/attendance/student/${studentId}`),
    enabled: !!studentId,
  });
}

/** Creates a session and marks every roster student's status in one call —
 *  matches what the old mock's "Commit session" button did, just for real. */
export function useCommitAttendanceSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ course, records }: { course: string; records: { student: string; status: AttendanceRecord["status"] }[] }) => {
      const session = await apiFetch<AttendanceSession>("/attendance", { method: "POST", body: { course } });
      for (const r of records) {
        await apiFetch(`/attendance/${session._id}/mark`, { method: "PUT", body: r });
      }
      return session;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["attendance"] }),
  });
}
