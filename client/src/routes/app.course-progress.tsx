import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useRole, can } from "@/lib/role-context";
import { useCourses, useCreateCourse, useUpdateCourse, useDeleteCourse, useEnrollStudent, type Course } from "@/lib/api/courses";
import { useCourseProgress, useUpdateTopicStatus, useAddTopic, useCreateCourseProgress } from "@/lib/api/courseProgress";
import { useUsers } from "@/lib/api/users";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, ListChecks, CheckCircle2, Loader2, BookOpen, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/app/course-progress")({
  head: () => ({ meta: [{ title: "Course Progress — CRMS" }] }),
  component: ProgressPage,
});

function ProgressPage() {
  const { user } = useRole();
  if (!can(user?.role, "nav:courseProgress")) return <Navigate to="/app/dashboard" />;
  if (!user) return null;

  const canEdit = can(user.role, "action:editSyllabus");
  const canManageCourses = can(user.role, "action:editSyllabus") && user.role === "faculty";

  return (
    <>
      <AppHeader title="Course Progress" subtitle={canEdit ? "Manage your courses, syllabus and lesson tracking" : "Track what your lecturers have covered"} />
      <div className="px-3 sm:px-5 lg:px-8 py-6">
        {canManageCourses ? (
          <Tabs defaultValue="progress">
            <TabsList>
              <TabsTrigger value="progress"><ListChecks className="h-3.5 w-3.5 mr-1.5" />Syllabus Progress</TabsTrigger>
              <TabsTrigger value="courses"><BookOpen className="h-3.5 w-3.5 mr-1.5" />My Courses</TabsTrigger>
            </TabsList>
            <div className="mt-5">
              <TabsContent value="progress"><ProgressPanel user={user} canEdit={canEdit} /></TabsContent>
              <TabsContent value="courses"><CourseManagerPanel user={user} /></TabsContent>
            </div>
          </Tabs>
        ) : (
          <ProgressPanel user={user} canEdit={canEdit} />
        )}
      </div>
    </>
  );
}

function ProgressPanel({ user, canEdit }: { user: NonNullable<ReturnType<typeof useRole>["user"]>; canEdit: boolean }) {

  const { data: courses = [], isLoading: loadingCourses } = useCourses();
  const { data: allProgress = [], isLoading: loadingProgress } = useCourseProgress();

  const myCourses = useMemo(() => {
    if (user.role === "student") return courses.filter(c => c.students.some(s => s._id === user.id));
    if (user.role === "faculty") return courses.filter(c => c.lecturer._id === user.id);
    return courses; // admin sees all
  }, [courses, user]);

  const [courseId, setCourseId] = useState<string | undefined>(undefined);
  const activeCourseId = courseId ?? myCourses[0]?._id;
  const course = myCourses.find(c => c._id === activeCourseId);
  const progress = allProgress.find(p => p.course._id === activeCourseId);

  const createProgress = useCreateCourseProgress();
  const updateStatus = useUpdateTopicStatus();
  const addTopic = useAddTopic();

  const covered = progress?.topics.filter(t => t.status === "completed").length ?? 0;
  const total = progress?.topics.length ?? 0;
  const pct = total ? Math.round((covered / total) * 100) : 0;

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: "", description: "" });

  const toggle = (topicId: string, currentStatus: string) => {
    if (!progress) return;
    updateStatus.mutate({ progressId: progress._id, topicId, status: currentStatus === "completed" ? "planned" : "completed" }, {
      onSuccess: () => toast.success(currentStatus === "completed" ? "Marked uncovered" : "Marked covered"),
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't update"),
    });
  };

  const submitTopic = () => {
    if (!form.title) return toast.error("Title required");
    if (!progress) return;
    addTopic.mutate({ progressId: progress._id, title: form.title, description: form.description }, {
      onSuccess: () => { toast.success("Lesson added"); setOpen(false); setForm({ title: "", description: "" }); },
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't add lesson"),
    });
  };

  if (loadingCourses || loadingProgress) {
    return <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="space-y-5">
      <AppHeader title="Course Progress" subtitle={canEdit ? "Track lectures covered after each session" : "Track what your lecturer has covered to date"} />
      <div className="space-y-5">
        <div className="grid sm:grid-cols-[1fr_auto] gap-3 items-end">
          <div className="grid gap-1.5">
            <Label>Course</Label>
            <Select value={activeCourseId} onValueChange={setCourseId}>
              <SelectTrigger><SelectValue placeholder="Select a course" /></SelectTrigger>
              <SelectContent>
                {myCourses.map(c => <SelectItem key={c._id} value={c._id}>{c.courseCode} · {c.title}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {canEdit && progress && (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild><Button className="gap-1.5"><Plus className="h-4 w-4" /> Add lesson</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Add a syllabus lesson</DialogTitle></DialogHeader>
                <div className="grid gap-3 py-2">
                  <div className="grid gap-1.5"><Label>Lesson title</Label><Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></div>
                  <div className="grid gap-1.5"><Label>Notes (optional)</Label><Input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></div>
                </div>
                <DialogFooter><Button onClick={submitTopic} disabled={addTopic.isPending}>Add lesson</Button></DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>

        {!course ? (
          <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">You have no courses yet.</CardContent></Card>
        ) : !progress ? (
          <Card><CardContent className="p-10 text-center space-y-3">
            <p className="text-sm text-muted-foreground">No syllabus has been created for {course.courseCode} yet.</p>
            {canEdit && (
              <Button size="sm" onClick={() => createProgress.mutate(course._id, {
                onSuccess: () => toast.success("Syllabus initialized — add your first lesson"),
                onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't create syllabus"),
              })} disabled={createProgress.isPending}>Initialize syllabus</Button>
            )}
          </CardContent></Card>
        ) : (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2"><ListChecks className="h-4 w-4 text-primary" /> {course.courseCode} · {course.title}</CardTitle>
              <p className="text-xs text-muted-foreground">{covered} of {total} lessons covered</p>
            </div>
            <div className="w-40">
              <Progress value={pct} className="h-2" />
              <p className="text-[10px] text-muted-foreground mt-1 text-right">{pct}%</p>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <ul className="divide-y divide-border">
              {progress.topics.length === 0 && <li className="px-5 py-6 text-sm text-muted-foreground text-center">No syllabus items yet.</li>}
              {progress.topics.map(t => (
                <li key={t._id} className="px-3 sm:px-5 py-3 grid grid-cols-[auto_1fr_auto] items-center gap-3">
                  <button
                    disabled={!canEdit || updateStatus.isPending}
                    onClick={() => toggle(t._id, t.status)}
                    className={`h-7 w-7 rounded-md border flex items-center justify-center ${t.status === "completed" ? "bg-success/15 border-success text-success" : "border-border"}`}
                    aria-label="Toggle covered">
                    {t.status === "completed" && <CheckCircle2 className="h-4 w-4" />}
                  </button>
                  <div className="min-w-0">
                    <p className={`text-sm font-medium truncate ${t.status === "completed" ? "line-through text-muted-foreground" : ""}`}>{t.title}</p>
                    <p className="text-[11px] text-muted-foreground">{new Date(t.dateCovered).toLocaleDateString()}{t.description ? ` — ${t.description}` : ""}</p>
                  </div>
                  <Badge variant="outline" className={
                    t.status === "completed" ? "border-success/40 text-success" :
                    t.status === "ongoing" ? "border-primary/40 text-primary" : "border-warning/40 text-warning"
                  }>{t.status}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        )}
      </div>
    </div>
  );
}

/* ================= Course Manager Panel (faculty only) ================= */
const SEMESTERS = ["Semester 1", "Semester 2", "Summer"];
const CURRENT_YEAR = `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`;

function CourseManagerPanel({ user }: { user: NonNullable<ReturnType<typeof useRole>["user"]> }) {
  const { data: courses = [], isLoading } = useCourses();
  const { data: allUsers = [] } = useUsers();
  const myCourses = useMemo(() => courses.filter(c => c.lecturer._id === user.id), [courses, user.id]);
  const students = useMemo(() => allUsers.filter(u => u.role === "student"), [allUsers]);

  const createCourse = useCreateCourse();
  const updateCourse = useUpdateCourse();
  const deleteCourse = useDeleteCourse();
  const enrollStudent = useEnrollStudent();

  const empty = { courseCode: "", title: "", description: "", semester: "Semester 1", academicYear: CURRENT_YEAR };
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
  const [form, setForm] = useState(empty);
  const [enrollCourseId, setEnrollCourseId] = useState<string | null>(null);
  const [enrollStudentId, setEnrollStudentId] = useState("");

  const openCreate = () => { setEditing(null); setForm(empty); setOpen(true); };
  const openEdit = (c: Course) => { setEditing(c); setForm({ courseCode: c.courseCode, title: c.title, description: c.description ?? "", semester: c.semester, academicYear: c.academicYear }); setOpen(true); };

  const save = () => {
    if (!form.courseCode || !form.title) return toast.error("Course code and title required");
    if (editing) {
      updateCourse.mutate({ id: editing._id, ...form }, {
        onSuccess: () => { toast.success("Course updated"); setOpen(false); },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't update"),
      });
    } else {
      createCourse.mutate(form, {
        onSuccess: () => { toast.success(`${form.courseCode} created`); setOpen(false); setForm(empty); },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't create course"),
      });
    }
  };

  const enroll = (courseId: string) => {
    if (!enrollStudentId) return toast.error("Select a student");
    enrollStudent.mutate({ courseId, studentId: enrollStudentId }, {
      onSuccess: () => { toast.success("Student enrolled"); setEnrollCourseId(null); setEnrollStudentId(""); },
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't enroll"),
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-medium">My Courses</h3>
          <p className="text-xs text-muted-foreground">{myCourses.length} course(s) you teach</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="gap-1.5" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> New course</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>{editing ? "Edit course" : "Create a new course"}</DialogTitle></DialogHeader>
            <div className="grid gap-3 py-2">
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label>Course code</Label><Input value={form.courseCode} onChange={e => setForm({ ...form, courseCode: e.target.value.toUpperCase() })} placeholder="CS-401" disabled={!!editing} /></div>
                <div className="grid gap-1.5"><Label>Title</Label><Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></div>
              </div>
              <div className="grid gap-1.5"><Label>Description (optional)</Label><Textarea rows={2} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label>Semester</Label>
                  <Select value={form.semester} onValueChange={v => setForm({ ...form, semester: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{SEMESTERS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="grid gap-1.5"><Label>Academic year</Label><Input value={form.academicYear} onChange={e => setForm({ ...form, academicYear: e.target.value })} placeholder="2025/2026" /></div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={save} disabled={createCourse.isPending || updateCourse.isPending}>
                {editing ? "Save changes" : "Create course"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
      ) : myCourses.length === 0 ? (
        <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">No courses yet — create your first one above.</CardContent></Card>
      ) : (
        myCourses.map(c => (
          <Card key={c._id}>
            <CardHeader className="flex flex-row items-start justify-between gap-2">
              <div>
                <p className="text-base font-semibold">{c.courseCode} · {c.title}</p>
                <p className="text-xs text-muted-foreground">{c.semester} · {c.academicYear} · {c.students.length} enrolled</p>
                {c.description && <p className="text-xs text-muted-foreground mt-0.5">{c.description}</p>}
              </div>
              <div className="flex gap-1.5">
                <Button size="sm" variant="outline" onClick={() => openEdit(c)}>Edit</Button>
                <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => deleteCourse.mutate(c._id, {
                  onSuccess: () => toast.success(`${c.courseCode} deleted`),
                  onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't delete"),
                })}><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Enrolled students ({c.students.length})</p>
                {enrollCourseId !== c._id ? (
                  <Button size="sm" variant="outline" className="gap-1.5 h-7 text-xs" onClick={() => setEnrollCourseId(c._id)}>
                    <UserPlus className="h-3 w-3" /> Enroll student
                  </Button>
                ) : (
                  <div className="flex items-center gap-2">
                    <Select value={enrollStudentId} onValueChange={setEnrollStudentId}>
                      <SelectTrigger className="h-7 w-56 text-xs"><SelectValue placeholder="Select student" /></SelectTrigger>
                      <SelectContent>
                        {students.filter(s => !c.students.some(e => e._id === s._id)).map(s =>
                          <SelectItem key={s._id} value={s._id}>{s.name} · {s.matricule ?? s.email}</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                    <Button size="sm" className="h-7 text-xs" onClick={() => enroll(c._id)} disabled={enrollStudent.isPending}>Enroll</Button>
                    <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEnrollCourseId(null)}>Cancel</Button>
                  </div>
                )}
              </div>
              {c.students.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">No students enrolled yet.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {c.students.map(s => (
                    <Badge key={s._id} variant="secondary" className="text-[10px]">{s.name}</Badge>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
