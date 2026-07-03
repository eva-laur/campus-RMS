import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useRole, can } from "@/lib/role-context";
import { useCourses } from "@/lib/api/courses";
import { useAttendanceByCourse, useAttendanceByStudent, useCommitAttendanceSession, type AttendanceSession } from "@/lib/api/attendance";
import { useResults } from "@/lib/api/results";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { BookOpen, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/app/logbook")({
  head: () => ({ meta: [{ title: "Academic Logbook — CRMS" }] }),
  component: LogbookPage,
});

function LogbookPage() {
  const { user } = useRole();
  if (!user) return null;
  if (can(user.role, "action:logAttendance")) return <FacultyLogbook />;
  if (can(user.role, "nav:logbook")) return <StudentLogbook />;
  return <Navigate to="/app/dashboard" />;
}

/* ---- faculty: real attendance-taking, backed by the Attendance module ---- */

type Status = "present" | "late" | "absent" | null;

function FacultyLogbook() {
  const { user } = useRole();
  const { data: courses = [] } = useCourses();
  const myCourses = useMemo(() => courses.filter(c => c.lecturer._id === user?.id), [courses, user]);

  const [courseId, setCourseId] = useState<string | undefined>(undefined);
  const activeCourseId = courseId ?? myCourses[0]?._id;
  const course = myCourses.find(c => c._id === activeCourseId);

  const { data: sessions = [], isLoading } = useAttendanceByCourse(activeCourseId);
  const commit = useCommitAttendanceSession();

  // Roster = students enrolled in the selected course (real enrollment, not a fake roster lookup)
  const roster = course?.students ?? [];
  const [currentSession, setCurrentSession] = useState<Record<string, Status>>({});

  /** Score out of 20: starts full, -2 per absent session, -1 per late, from real history + today's draft. */
  const attendanceScore = (studentId: string): number => {
    let score = 20;
    for (const s of sessions) {
      for (const r of s.records) {
        const id = typeof r.student === "string" ? r.student : r.student._id;
        if (id !== studentId) continue;
        if (r.status === "absent") score -= 2;
        else if (r.status === "late") score -= 1;
      }
    }
    const today = currentSession[studentId];
    if (today === "absent") score -= 2;
    else if (today === "late") score -= 1;
    return Math.max(0, score);
  };

  const tally = useMemo(() => {
    const t = { present: 0, absent: 0, late: 0, none: 0 };
    roster.forEach(s => {
      const v = currentSession[s._id];
      if (v === "present") t.present++;
      else if (v === "absent") t.absent++;
      else if (v === "late") t.late++;
      else t.none++;
    });
    return t;
  }, [currentSession, roster]);

  const commitSession = () => {
    if (!course) return;
    const records = roster.map(s => ({ student: s._id, status: (currentSession[s._id] ?? "absent") as NonNullable<Status> }));
    commit.mutate({ course: course._id, records }, {
      onSuccess: () => { toast.success("Session recorded"); setCurrentSession({}); },
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't record session"),
    });
  };

  return (
    <>
      <AppHeader title="Academic Logbook" subtitle="Record attendance — roster is your course's real enrollment" />
      <div className="px-3 sm:px-5 lg:px-8 py-6 space-y-5">
        <div className="grid sm:grid-cols-[1fr_auto] gap-3 items-end">
          <div className="grid gap-1.5">
            <label className="text-xs text-muted-foreground">Course</label>
            <Select value={activeCourseId} onValueChange={setCourseId}>
              <SelectTrigger><SelectValue placeholder="Select a course" /></SelectTrigger>
              <SelectContent>{myCourses.map(c => <SelectItem key={c._id} value={c._id}>{c.courseCode} · {c.title}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] items-center">
            <Badge variant="outline" className="border-success/40 text-success">Present · {tally.present}</Badge>
            <Badge variant="outline" className="border-warning/40 text-warning">Late · {tally.late}</Badge>
            <Badge variant="outline" className="border-destructive/40 text-destructive">Absent · {tally.absent}</Badge>
            <Badge variant="outline">Unmarked · {tally.none}</Badge>
            <button onClick={commitSession} disabled={!course || commit.isPending} className="ml-2 h-8 px-3 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 disabled:opacity-50">
              {commit.isPending ? "Saving…" : "Commit session"}
            </button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2"><BookOpen className="h-4 w-4 text-primary"/> Class roster — {course?.courseCode}</CardTitle>
            <p className="text-xs text-muted-foreground">{roster.length} enrolled students · attendance score starts at 20 and decrements by 2 (Absent) / 1 (Late), computed from {sessions.length} recorded session{sessions.length === 1 ? "" : "s"}</p>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {!course ? (
              <p className="text-center text-muted-foreground py-8">You have no courses yet.</p>
            ) : isLoading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
            ) : (
            <table className="w-full text-sm min-w-[640px]">
              <thead className="text-[11px] uppercase tracking-wider text-muted-foreground bg-background/40 border-y border-border">
                <tr>
                  <th className="text-left px-3 sm:px-5 py-2.5 font-medium">Student</th>
                  <th className="text-center px-3 py-2.5 font-medium">Attendance (today)</th>
                  <th className="text-right px-3 sm:px-5 py-2.5 font-medium w-28">Attend /20</th>
                </tr>
              </thead>
              <tbody>
                {roster.length === 0 && <tr><td colSpan={3} className="text-center py-6 text-muted-foreground">No students enrolled in this course.</td></tr>}
                {roster.map((s, idx) => {
                  const cur = currentSession[s._id] ?? null;
                  const score = attendanceScore(s._id);
                  return (
                    <tr key={s._id} className={cn(idx % 2 === 0 ? "bg-transparent" : "bg-background/20", "border-b border-border/60")}>
                      <td className="px-3 sm:px-5 py-3">
                        <p className="font-medium">{s.name}</p>
                        <p className="text-[11px] text-muted-foreground">{s.email}</p>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex justify-center gap-1.5">
                          {(["present","late","absent"] as const).map(opt => (
                            <button key={opt} onClick={() => setCurrentSession(p => ({ ...p, [s._id]: cur === opt ? null : opt }))}
                              className={cn("h-7 px-2 text-[11px] font-semibold rounded-md border transition-all capitalize",
                                cur === opt && opt === "present" && "bg-success/20 border-success/60 text-success",
                                cur === opt && opt === "late" && "bg-warning/20 border-warning/60 text-warning",
                                cur === opt && opt === "absent" && "bg-destructive/20 border-destructive/60 text-destructive",
                                cur !== opt && "border-border text-muted-foreground hover:bg-accent/40",
                              )}>
                              {opt}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 sm:px-5 py-3 text-right">
                        <span className={cn("font-mono font-semibold",
                          score >= 16 ? "text-success" : score >= 10 ? "text-warning" : "text-destructive")}>
                          {score}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

/* ---- student: real attendance % + real grade breakdown ---- */

function StudentLogbook() {
  const { user } = useRole();
  if (!user) return null;

  const { data: sessions = [], isLoading: loadingAttendance } = useAttendanceByStudent(user.id);
  const { data: results = [], isLoading: loadingResults } = useResults();

  // Group sessions by course, compute this student's % present-or-late per course
  const perCourse = useMemo(() => {
    const byCourse: Record<string, { code: string; title: string; total: number; presentish: number }> = {};
    for (const s of sessions) {
      const course = typeof s.course === "string" ? null : s.course;
      if (!course) continue;
      const rec = s.records.find(r => (typeof r.student === "string" ? r.student : r.student._id) === user.id);
      if (!rec) continue;
      byCourse[course._id] ??= { code: course.courseCode, title: course.title, total: 0, presentish: 0 };
      byCourse[course._id].total += 1;
      if (rec.status !== "absent") byCourse[course._id].presentish += 1;
    }
    return Object.values(byCourse).map(c => ({ ...c, pct: c.total ? Math.round((c.presentish / c.total) * 100) : 100 }));
  }, [sessions, user.id]);

  const overall = perCourse.length ? Math.round(perCourse.reduce((s, c) => s + c.pct, 0) / perCourse.length) : 100;

  return (
    <>
      <AppHeader title="My Academic Logbook" subtitle="Personal attendance and assessment record" />
      <div className="px-3 sm:px-5 lg:px-8 py-6 grid grid-cols-1 xl:grid-cols-[1fr_1.4fr] gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{user.name}</CardTitle>
            <p className="text-xs text-muted-foreground font-mono">{user.matricule ?? user.email}</p>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-muted-foreground">Overall attendance</span>
                <span className="font-medium">{overall}%</span>
              </div>
              <div className="h-3 rounded-full bg-background overflow-hidden border border-border">
                <div className="h-full rounded-full bg-primary" style={{ width: `${overall}%` }} />
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground flex items-center gap-1.5">
                <CheckCircle2 className="h-3 w-3 text-success" /> Above 75% threshold required to sit final exams.
              </p>
            </div>

            <div className="space-y-3">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Per-course attendance</p>
              {loadingAttendance ? (
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              ) : perCourse.length === 0 ? (
                <p className="text-xs text-muted-foreground">No attendance recorded yet.</p>
              ) : perCourse.map(c => (
                <div key={c.code}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="truncate">{c.code} · {c.title}</span>
                    <span className="text-muted-foreground">{c.pct}%</span>
                  </div>
                  <Progress value={c.pct} className="h-1.5"/>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Official grade breakdown</CardTitle>
            <p className="text-xs text-muted-foreground">Published results, by course</p>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {loadingResults ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
            ) : (
            <table className="w-full text-sm min-w-[480px]">
              <thead className="text-[11px] uppercase tracking-wider text-muted-foreground bg-background/40 border-y border-border">
                <tr>
                  <th className="text-left px-5 py-2.5 font-medium">Course</th>
                  <th className="text-right px-3 py-2.5 font-medium">Score</th>
                  <th className="text-right px-5 py-2.5 font-medium">Grade</th>
                </tr>
              </thead>
              <tbody>
                {results.length === 0 && <tr><td colSpan={3} className="text-center py-6 text-muted-foreground">No results published yet.</td></tr>}
                {results.map((r, i) => (
                  <tr key={r._id} className={cn(i % 2 === 0 ? "bg-transparent" : "bg-background/20", "border-b border-border/60")}>
                    <td className="px-5 py-3 font-medium">{r.course.courseCode} · {r.course.title}</td>
                    <td className="px-3 py-3 text-right font-mono font-semibold">{r.finalScore.toFixed(1)}%</td>
                    <td className="px-5 py-3 text-right">
                      <Badge variant="outline" className={r.finalScore >= 50 ? "border-success/40 text-success" : "border-destructive/40 text-destructive"}>{r.grade}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
