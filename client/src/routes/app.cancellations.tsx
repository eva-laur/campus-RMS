import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { useRole } from "@/lib/role-context";
import { useCourses } from "@/lib/api/courses";
import { useMyNotifications, useSendClassCancellation } from "@/lib/api/notifications";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { CalendarX, AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/app/cancellations")({
  head: () => ({ meta: [{ title: "Class Cancellations — CRMS" }] }),
  component: CancellationsPage,
});

const TIME_SLOTS = ["08:00–10:00", "10:00–12:00", "12:00–14:00", "14:00–16:00", "16:00–18:00"];

function CancellationsPage() {
  const { user, can } = useRole();
  if (!can("nav:cancellations") && user?.role !== "student") return <Navigate to="/app/dashboard" />;
  if (!user) return null;

  const canCancel = can("action:cancelClass");

  const { data: courses = [] } = useCourses();
  const { data: notifications = [], isLoading } = useMyNotifications();
  const sendCancellation = useSendClassCancellation();

  // The cancellation log IS the notification record — there's no separate
  // "class session" entity on the backend, so a cancellation is just a
  // course announcement tagged with type "class_cancellation".
  const visible = useMemo(() => notifications.filter(n => n.type === "class_cancellation"), [notifications]);
  const courseFor = (courseId: string | null) => courses.find(c => c._id === courseId);

  const myCourses = useMemo(
    () => (user.role === "faculty" ? courses.filter(c => c.lecturer._id === user.id) : courses),
    [courses, user]
  );

  const [courseId, setCourseId] = useState<string | undefined>(undefined);
  const activeCourseId = courseId ?? myCourses[0]?._id;
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [slot, setSlot] = useState<string>(TIME_SLOTS[0]);
  const [reason, setReason] = useState("");

  const submit = () => {
    if (!reason.trim()) return toast.error("Provide a reason");
    const course = myCourses.find(c => c._id === activeCourseId);
    if (!course) return toast.error("Select a course");
    sendCancellation.mutate(
      {
        courseId: course._id,
        title: `${course.courseCode} cancelled · ${date} · ${slot}`,
        message: `${course.courseCode} — ${course.title}, originally scheduled ${date} at ${slot}, has been cancelled.\n\nReason: ${reason.trim()}`,
      },
      {
        onSuccess: (res) => {
          toast.success("Class cancellation broadcast", { description: `${res.sent} student${res.sent === 1 ? "" : "s"} notified` });
          setReason("");
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't broadcast cancellation"),
      }
    );
  };

  return (
    <>
      <AppHeader title="Class Cancellations" subtitle={canCancel ? "Cancel a class on a date & time slot — enrolled students are alerted" : "Cancellations affecting your enrolled courses"} />
      <div className="px-3 sm:px-5 lg:px-8 py-6 grid xl:grid-cols-[1fr_1.3fr] gap-5">
        {canCancel && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><CalendarX className="h-4 w-4 text-destructive" /> Cancel a class</CardTitle>
              <p className="text-xs text-muted-foreground">Notifies every student really enrolled in the course; admin can see it too.</p>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-1.5">
                <Label>Course</Label>
                <Select value={activeCourseId} onValueChange={setCourseId}>
                  <SelectTrigger><SelectValue placeholder="Select a course" /></SelectTrigger>
                  <SelectContent>{myCourses.map(c => <SelectItem key={c._id} value={c._id}>{c.courseCode} · {c.title} · {c.students.length} enrolled</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label>Date</Label><Input type="date" value={date} onChange={e => setDate(e.target.value)} /></div>
                <div className="grid gap-1.5">
                  <Label>Time slot</Label>
                  <Select value={slot} onValueChange={setSlot}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{TIME_SLOTS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-1.5"><Label>Reason</Label><Textarea rows={3} value={reason} onChange={e => setReason(e.target.value)} placeholder="Conference travel, illness, …" /></div>
              <Button variant="destructive" onClick={submit} disabled={sendCancellation.isPending || !activeCourseId}>
                {sendCancellation.isPending ? "Broadcasting…" : "Cancel class & notify"}
              </Button>
            </CardContent>
          </Card>
        )}

        <Card className={!canCancel ? "xl:col-span-2" : ""}>
          <CardHeader>
            <CardTitle className="text-base">Cancellation log</CardTitle>
            <p className="text-xs text-muted-foreground">{visible.length} record(s)</p>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
            ) : (
            <ul className="divide-y divide-border">
              {visible.length === 0 && <li className="px-5 py-6 text-center text-sm text-muted-foreground">No cancellations.</li>}
              {visible.map(c => {
                const course = courseFor(c.referenceId);
                return (
                  <li key={c._id} className="px-3 sm:px-5 py-4">
                    <div className="flex items-center gap-2 flex-wrap">
                      <AlertTriangle className="h-3.5 w-3.5 text-destructive" />
                      <p className="text-sm font-semibold">{c.title}</p>
                      {course && <Badge variant="outline" className="text-[10px]">{course.courseCode}</Badge>}
                    </div>
                    <p className="text-sm text-muted-foreground mt-1 whitespace-pre-line">{c.message}</p>
                    <p className="text-[11px] text-muted-foreground mt-1.5">posted {new Date(c.createdAt).toLocaleString()}</p>
                  </li>
                );
              })}
            </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
