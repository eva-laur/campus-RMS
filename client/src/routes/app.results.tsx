import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useRole, can } from "@/lib/role-context";
import { useResults } from "@/lib/api/results";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Download, GraduationCap, ShieldCheck, FileText, Lock, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/app/results")({
  head: () => ({ meta: [{ title: "Academic Results Portal — CRMS" }] }),
  component: ResultsPage,
});

function gradeTone(grade: string): "success" | "warning" | "destructive" {
  if (["A", "B", "C"].includes(grade)) return "success";
  if (grade === "D") return "warning";
  return "destructive";
}

function ResultsPage() {
  const { user } = useRole();
  if (!can(user?.role, "nav:results")) return <Navigate to="/app/dashboard" />;
  if (!user) return null;

  const { data: results = [], isLoading, isError } = useResults();

  const average = results.length ? results.reduce((a, r) => a + r.finalScore, 0) / results.length : 0;
  const passing = results.filter(r => r.finalScore >= 50).length;

  return (
    <>
      <AppHeader title="Academic Results Portal" subtitle="Off-campus access to your official semester record" />
      <div className="px-5 lg:px-8 py-6 space-y-6">

        <Card className="bg-card/60 border-primary/30">
          <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-primary/15 ring-1 ring-primary/40 flex items-center justify-center">
                <ShieldCheck className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle className="text-base">Official Academic Performance Portal</CardTitle>
                <p className="text-[11px] text-muted-foreground">Encrypted session · {user.matricule ?? user.email}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="border-success/40 text-success text-[10px]"><Lock className="h-3 w-3 mr-1" /> SECURE CHANNEL</Badge>
              <Button size="sm" onClick={() => toast.success("Transcript PDF queued", { description: `Sent to ${user.email}` })}>
                <Download className="h-4 w-4 mr-1.5" /> Download Digital Transcript (PDF)
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Stat label="Average score"      value={`${average.toFixed(1)}%`} hint={`across ${results.length} course${results.length === 1 ? "" : "s"}`} />
              <Stat label="Courses passing"    value={`${passing} / ${results.length}`} hint="50% pass threshold" />
              <Stat label="Standing"           value={average >= 50 ? "Good Standing" : "At risk"} hint="based on average score" tone={average >= 50 ? "success" : undefined} />
              <Stat label="Records"            value={`${results.length}`} hint="course results published" />
            </div>
          </CardContent>
        </Card>

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading results…</div>
        ) : isError ? (
          <p className="text-center text-sm text-destructive py-10">Couldn't load your results.</p>
        ) : results.length === 0 ? (
          <Card className="bg-card/60"><CardContent className="p-10 text-center text-sm text-muted-foreground">No results published yet.</CardContent></Card>
        ) : (
          results.map(r => (
            <Card key={r._id} className="bg-card/60">
              <CardHeader className="flex flex-row items-center justify-between gap-3 flex-wrap">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <GraduationCap className="h-4 w-4 text-primary" /> {r.course.courseCode} · {r.course.title}
                  </CardTitle>
                  <p className="text-[11px] text-muted-foreground">{r.course.semester} · {r.course.academicYear} · {r.lecturer.name}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary/15 text-primary text-sm font-semibold ring-1 ring-primary/30">{r.grade}</span>
                  <div className="text-right">
                    <p className="text-lg font-semibold tabular-nums">{r.finalScore.toFixed(1)}%</p>
                    <Badge variant="outline" className={
                      gradeTone(r.grade) === "success" ? "border-success/40 text-success" :
                      gradeTone(r.grade) === "warning" ? "border-warning/40 text-warning" : "border-destructive/40 text-destructive"
                    }>{r.finalScore >= 50 ? "Passed" : "Failed"}</Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-sm min-w-[560px]">
                  <thead className="text-[11px] uppercase tracking-wider text-muted-foreground bg-background/40 border-y border-border">
                    <tr>
                      <th className="text-left px-5 py-2.5 font-medium">Assessment</th>
                      <th className="text-left px-3 py-2.5 font-medium">Type</th>
                      <th className="text-right px-3 py-2.5 font-medium">Score</th>
                      <th className="text-left px-5 py-2.5 font-medium w-[35%]">Performance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.assessments.length === 0 && (
                      <tr><td colSpan={4} className="text-center text-muted-foreground py-6">No assessments recorded yet.</td></tr>
                    )}
                    {r.assessments.map((a, i) => (
                      <tr key={i} className="border-b border-border/60">
                        <td className="px-5 py-3 flex items-center gap-2"><FileText className="h-3.5 w-3.5 text-muted-foreground" />{a.title}</td>
                        <td className="px-3 py-3"><Badge variant="outline" className="text-[10px] capitalize">{a.type}</Badge></td>
                        <td className="px-3 py-3 text-right font-semibold tabular-nums">{a.score} / {a.totalMarks}</td>
                        <td className="px-5 py-3"><Progress value={(a.score / a.totalMarks) * 100} className="h-1.5" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint: string; tone?: "success" }) {
  return (
    <div className="rounded-lg border border-border bg-background/40 p-4">
      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${tone === "success" ? "text-success" : ""}`}>{value}</p>
      <p className="text-[11px] text-muted-foreground mt-0.5">{hint}</p>
    </div>
  );
}
