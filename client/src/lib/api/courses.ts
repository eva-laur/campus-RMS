import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

export interface Course {
  _id: string;
  courseCode: string;
  title: string;
  description: string | null;
  lecturer: { _id: string; name: string; email: string };
  students: { _id: string; name: string; email: string }[];
  semester: string;
  academicYear: string;
}

const KEY = ["courses"] as const;

function getCourses(): Promise<Course[]> {
  return apiFetch<Course[]>("/courses");
}

/** Every course visible to the caller. */
export function useCourses() {
  return useQuery({ queryKey: KEY, queryFn: getCourses });
}

export function useCreateCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { courseCode: string; title: string; description?: string; semester: string; academicYear: string; lecturer?: string }) =>
      apiFetch<Course>("/courses", { method: "POST", body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdateCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: Partial<Course> & { id: string }) =>
      apiFetch<Course>(`/courses/${id}`, { method: "PUT", body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/courses/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useEnrollStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ courseId, studentId }: { courseId: string; studentId: string }) =>
      apiFetch(`/courses/${courseId}/enroll`, { method: "PUT", body: { studentId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUnenrollStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ courseId, studentId }: { courseId: string; studentId: string }) =>
      apiFetch(`/courses/${courseId}/unenroll`, { method: "PUT", body: { studentId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
