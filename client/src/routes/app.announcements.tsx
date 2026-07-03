import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { useRole, can } from "@/lib/role-context";
import { useCourses } from "@/lib/api/courses";
import { useMyNotifications, useSendCourseAnnouncement } from "@/lib/api/notifications";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Megaphone, Send, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/app/announcements")({
  head: () => ({ meta: [{ title: "Announcements — CRMS" }] }),
  component: AnnouncementsPage,
});

function AnnouncementsPage() {
  const { user } = useRole();
  if (!can(user?.role, "nav:announcements")) return <Navigate to="/app/dashboard" />;
  if (!user) return null;

  const canPost = can(user.role, "action:postAnnouncement");

  const { data: courses = [] } = useCourses();
  const { data: notifications = [], isLoading } = useMyNotifications();
  const sendAnnouncement = useSendCourseAnnouncement();

  // Announcements are notifications of type "announcement", with referenceId = the course's _id
  const visible = useMemo(
    () => notifications.filter(n => n.type === "announcement"),
    [notifications]
  );
  const courseFor = (courseId: string | null) => courses.find(c => c._id === courseId);

  const myCourses = useMemo(
    () => courses.filter(c => c.lecturer._id === user.id),
    [courses, user.id]
  );

  const [courseId, setCourseId] = useState<string | undefined>(undefined);
  const activeCourseId = courseId ?? myCourses[0]?._id;
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const submit = () => {
    if (!title.trim() || !body.trim()) return toast.error("Title and body required");
    if (!activeCourseId) return toast.error("Select a course");
    sendAnnouncement.mutate({ courseId: activeCourseId, title: title.trim(), message: body.trim() }, {
      onSuccess: (res) => {
        toast.success(`Announcement posted to ${res.sent} student${res.sent === 1 ? "" : "s"}`);
        setTitle(""); setBody("");
      },
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't post announcement"),
    });
  };

  return (
    <>
      <AppHeader title="Announcements" subtitle={canPost ? "Reach the class enrolled in a specific course" : "Updates from your lecturers"} />
      <div className="px-3 sm:px-5 lg:px-8 py-6 grid xl:grid-cols-[1fr_1.4fr] gap-5">
        {canPost && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><Megaphone className="h-4 w-4 text-primary" /> Compose</CardTitle>
              <p className="text-xs text-muted-foreground">Only students enrolled in the selected course will see this.</p>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-1.5">
                <Label>Course / Class</Label>
                <Select value={activeCourseId} onValueChange={setCourseId}>
                  <SelectTrigger><SelectValue placeholder="Select a course" /></SelectTrigger>
                  <SelectContent>
                    {myCourses.map(c => <SelectItem key={c._id} value={c._id}>{c.courseCode} · {c.title} · {c.students.length} enrolled</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5"><Label>Title</Label><Input value={title} onChange={e => setTitle(e.target.value)} /></div>
              <div className="grid gap-1.5"><Label>Message</Label><Textarea rows={5} value={body} onChange={e => setBody(e.target.value)} /></div>
              <Button onClick={submit} disabled={sendAnnouncement.isPending} className="gap-1.5"><Send className="h-4 w-4" /> Post announcement</Button>
            </CardContent>
          </Card>
        )}

        <Card className={!canPost ? "xl:col-span-2" : ""}>
          <CardHeader>
            <CardTitle className="text-base">Inbox</CardTitle>
            <p className="text-xs text-muted-foreground">{visible.length} announcement(s)</p>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
            ) : (
            <ul className="divide-y divide-border">
              {visible.length === 0 && <li className="px-5 py-6 text-center text-sm text-muted-foreground">No announcements.</li>}
              {visible.map(a => {
                const course = courseFor(a.referenceId);
                return (
                  <li key={a._id} className="px-3 sm:px-5 py-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <p className="text-sm font-semibold">{a.title}</p>
                      {course && <Badge variant="outline" className="text-[10px]">{course.courseCode}</Badge>}
                    </div>
                    <p className="text-sm mt-1.5 whitespace-pre-line">{a.message}</p>
                    <p className="text-[11px] text-muted-foreground mt-2">{new Date(a.createdAt).toLocaleDateString()}</p>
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
