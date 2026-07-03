import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./client";
import type { Course } from "./courses";

export interface Assessment {
  title: string;
  type: "quiz" | "test" | "assignment" | "exam";
  score: number;
  totalMarks: number;
}

export interface Result {
  _id: string;
  student: { _id: string; name: string; email: string };
  course: Course;
  lecturer: { _id: string; name: string; email: string };
  assessments: Assessment[];
  finalScore: number;
  grade: string;
  createdAt: string;
}

function getResults(): Promise<Result[]> {
  return apiFetch<Result[]>("/results");
}

/** Scoped server-side: students see only their own results, faculty only
 *  results for courses they lecture, admin/managers see everything. */
export function useResults() {
  return useQuery({ queryKey: ["results"], queryFn: getResults });
}
