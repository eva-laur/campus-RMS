import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";
import type { Course } from "./courses";

export interface OutlineTopic { _id: string; week: number; title: string; description: string | null; status: "pending" | "covered" | "partially_covered"; }
export interface Session { _id: string; date: string; topicCovered: string; description: string | null; hoursDelivered: number; remarks: string | null; }
export interface AssignmentSubmission { student: string; marksObtained: number | null; remarks: string | null; submittedAt: string; }
export interface Assignment { _id: string; title: string; description: string | null; dueDate: string; totalMarks: number; submissions: AssignmentSubmission[]; }
export interface LogbookAssessmentScore { student: string; marksObtained: number | null; }
export interface LogbookAssessment { _id: string; title: string; type: "quiz" | "mid-term" | "ca" | "test" | "exam"; date: string; totalMarks: number; scores: LogbookAssessmentScore[]; }
export interface Deadline { _id: string; title: string; type: "assignment" | "exam" | "project" | "other"; date: string; description: string | null; }

export interface Logbook {
  _id: string;
  course: Course;
  lecturer: { _id: string; name: string; email: string };
  academicYear: string;
  semester: string;
  outline: OutlineTopic[];
  sessions: Session[];
  assignments: Assignment[];
  assessments: LogbookAssessment[];
  deadlines: Deadline[];
}

/** Faculty's own logbooks (one per course they teach). */
export function useMyLogbooks() {
  return useQuery({ queryKey: ["logbooks", "my"], queryFn: () => apiFetch<Logbook[]>("/logbooks/my") });
}

/** Student-safe view for one course — per-student marks are pre-filtered
 *  server-side to just the caller's own (see getStudentLogbookViewService). */
export function useStudentLogbookView(courseId: string | undefined) {
  return useQuery({
    queryKey: ["logbooks", "student-view", courseId],
    queryFn: () => apiFetch(`/logbooks/student-view/${courseId}`),
    enabled: !!courseId,
  });
}

function invalidateLogbooks(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["logbooks"] });
}

export function useAddSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ logbookId, ...body }: { logbookId: string; topicCovered: string; description?: string; hoursDelivered?: number; remarks?: string; date?: string }) =>
      apiFetch<Logbook>(`/logbooks/${logbookId}/sessions`, { method: "POST", body }),
    onSuccess: () => invalidateLogbooks(queryClient),
  });
}

export function useAddDeadline() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ logbookId, ...body }: { logbookId: string; title: string; type: Deadline["type"]; date: string; description?: string }) =>
      apiFetch<Logbook>(`/logbooks/${logbookId}/deadlines`, { method: "POST", body }),
    onSuccess: () => invalidateLogbooks(queryClient),
  });
}

export function useDeleteDeadline() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ logbookId, deadlineId }: { logbookId: string; deadlineId: string }) =>
      apiFetch<Logbook>(`/logbooks/${logbookId}/deadlines/${deadlineId}`, { method: "DELETE" }),
    onSuccess: () => invalidateLogbooks(queryClient),
  });
}

export function useUpdateOutlineStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ logbookId, topicId, status }: { logbookId: string; topicId: string; status: OutlineTopic["status"] }) =>
      apiFetch<Logbook>(`/logbooks/${logbookId}/outline/${topicId}/status`, { method: "PATCH", body: { status } }),
    onSuccess: () => invalidateLogbooks(queryClient),
  });
}
