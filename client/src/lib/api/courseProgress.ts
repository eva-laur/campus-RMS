import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";
import type { Course } from "./courses";

export interface Topic {
  _id: string;
  title: string;
  description: string | null;
  dateCovered: string;
  status: "planned" | "ongoing" | "completed";
}

export interface ProgressAssessment {
  _id: string;
  type: "quiz" | "test" | "assignment" | "exam";
  title: string;
  date: string;
  description: string | null;
}

export interface CourseProgress {
  _id: string;
  course: Course;
  lecturer: { _id: string; name: string; email: string };
  topics: Topic[];
  assessments: ProgressAssessment[];
}

const KEY = ["course-progress"] as const;

function getCourseProgress(): Promise<CourseProgress[]> {
  return apiFetch<CourseProgress[]>("/courseProgress");
}

/** This is a syllabus (topics/assessment *plan*, not per-student data), so
 *  it isn't scoped server-side the way results/logbooks are — any role with
 *  course_progress:view sees every course's plan. */
export function useCourseProgress() {
  return useQuery({ queryKey: KEY, queryFn: getCourseProgress });
}

export function useUpdateTopicStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ progressId, topicId, status }: { progressId: string; topicId: string; status: Topic["status"] }) =>
      apiFetch(`/courseProgress/${progressId}/topic/${topicId}/status`, { method: "PATCH", body: { status } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useAddTopic() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ progressId, ...body }: { progressId: string; title: string; description?: string; status?: Topic["status"] }) =>
      apiFetch(`/courseProgress/${progressId}/topic`, { method: "PUT", body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useCreateCourseProgress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (course: string) => apiFetch<CourseProgress>("/courseProgress", { method: "POST", body: { course } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}
