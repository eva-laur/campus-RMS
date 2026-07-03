import { createFileRoute } from "@tanstack/react-router";
import { useRole, isManager, ROLE_META } from "@/lib/role-context";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Users, Boxes, PackageCheck, AlertTriangle, ArrowUpRight, ArrowDownRight,
  Wrench, Activity, BookOpen, CalendarClock, GraduationCap, CheckCircle2,
  Library, Bus, Laptop, FlaskConical,
} from "lucide-react";
import {
  ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, CartesianGrid,
  PieChart, Pie, Cell, Legend,
} from "recharts";

export const Route = createFileRoute("/app/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — CRMS" }] }),
  component: Dashboard,
});

function Dashboard() {
  const { user } = useRole();
  if (!user) return null;
  if (user.role === "admin") return <OperationsDashboard />;
  if (user.role === "lab_manager") return <OperationsDashboard />;
  if (isManager(user.role)) return <ScopedManagerDashboard />;
  if (user.role === "faculty") return <FacultyDashboard />;
  return <StudentDashboard />;
}

/* ---------------- Scoped manager dashboards (only their own domain) ---------------- */

const SCOPE: Record<"library_manager" | "logistics_manager" | "it_manager", {
  icon: typeof Library; title: string; subtitle: string;
  metrics: { label: string; value: string; hint?: string; tone?: "success"|"warning"|"primary" }[];
  workspaceTo: "/app/library" | "/app/bus" | "/app/it-equipment";
  workspaceLabel: string;
}> = {
  library_manager: {
    icon: Library, title: "Library Catalog Console", subtitle: "Books, academic reports & novels — circulation & inventory",
    metrics: [
      { label: "Titles in catalog",   value: "2,318" },
      { label: "Copies available",    value: "1,742", tone: "success" },
      { label: "Active loans",        value: "576",   tone: "primary" },
      { label: "Overdue returns",     value: "12",    tone: "warning" },
    ],
    workspaceTo: "/app/library", workspaceLabel: "Open Library Catalog",
  },
  logistics_manager: {
    icon: Bus, title: "Fleet & Logistics Console", subtitle: "Fleet · routes · reservations · fuel & mileage · maintenance",
    metrics: [
      { label: "Buses active",          value: "8 / 11", tone: "success" },
      { label: "Trips operated today",  value: "24" },
      { label: "Seats confirmed",       value: "187",    tone: "primary" },
      { label: "Maintenance open",      value: "3",      tone: "warning" },
    ],
    workspaceTo: "/app/bus", workspaceLabel: "Open Bus & Transport",
  },
  it_manager: {
    icon: Laptop, title: "IT Equipment Console", subtitle: "Projectors · cameras · laptops · microphones · displays",
    metrics: [
      { label: "Items tracked",     value: "486" },
      { label: "Available",         value: "342", tone: "success" },
      { label: "Checked out",       value: "128", tone: "primary" },
      { label: "Pending requests",  value: "9",   tone: "warning" },
    ],
    workspaceTo: "/app/it-equipment", workspaceLabel: "Open IT Equipment",
  },
};

function ScopedManagerDashboard() {
  const { user } = useRole();
  if (!user) return null;
  const cfg = SCOPE[user.role as keyof typeof SCOPE];
  if (!cfg) return <OperationsDashboard />;
  const Icon = cfg.icon;
  return (
    <>
      <AppHeader title={cfg.title} subtitle={cfg.subtitle} />
      <div className="px-5 lg:px-8 py-6 space-y-6">
        <Card className="bg-card/60">
          <CardContent className="p-5 flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-xl bg-primary/15 ring-1 ring-primary/40 flex items-center justify-center">
                <Icon className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-sm font-medium">{ROLE_META[user.role].label}</p>
                <p className="text-[11px] text-muted-foreground">{ROLE_META[user.role].tagline}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="border-primary/40 text-primary">SCOPED VIEW</Badge>
              <a href={cfg.workspaceTo} className="text-xs font-medium px-3 py-1.5 rounded-md bg-primary text-primary-foreground hover:opacity-90">
                {cfg.workspaceLabel}
              </a>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {cfg.metrics.map(m => (
            <Card key={m.label} className={`bg-card/60 ${m.tone === "warning" ? "ring-1 ring-warning/30" : ""}`}>
              <CardContent className="p-5">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{m.label}</p>
                <p className={`mt-3 text-2xl font-semibold tracking-tight ${
                  m.tone === "warning" ? "text-warning"
                  : m.tone === "success" ? "text-success"
                  : m.tone === "primary" ? "text-primary" : ""
                }`}>{m.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="bg-card/60">
          <CardHeader>
            <CardTitle className="text-base">Your workspace</CardTitle>
            <p className="text-xs text-muted-foreground">
              You only see {ROLE_META[user.role].short.toLowerCase()} resources — other domains are managed by their respective managers.
            </p>
          </CardHeader>
          <CardContent>
            <ul className="grid sm:grid-cols-2 gap-2 text-sm">
              <li className="rounded-lg border border-border p-3"><a href={cfg.workspaceTo} className="font-medium text-primary hover:underline">→ {cfg.workspaceLabel}</a><p className="text-[11px] text-muted-foreground mt-0.5">Manage inventory, requests and circulation.</p></li>
              <li className="rounded-lg border border-border p-3"><a href="/app/reports" className="font-medium text-primary hover:underline">→ Departmental Reports & Analytics</a><p className="text-[11px] text-muted-foreground mt-0.5">Weekly · monthly · yearly · with PDF/Excel/CSV export.</p></li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

const MANAGER_PROFILE = {
  library_manager:   { icon: Library,      title: "Library Catalog Console",     metric: "Books in circulation",   value: "2,318", second: "Holds today", secondVal: "47" },
  logistics_manager: { icon: Bus,          title: "Fleet & Logistics Console",   metric: "Active routes today",    value: "12",    second: "Buses on duty", secondVal: "8 / 11" },
  it_manager:        { icon: Laptop,       title: "IT Equipment Console",        metric: "Hardware items tracked", value: "486",   second: "Open requests", secondVal: "9" },
  lab_manager:       { icon: FlaskConical, title: "Lab Halls Console",           metric: "Lab rooms supervised",   value: "24",    second: "Occupancy now", secondVal: "63%" },
} as const;

/* ---------------- OPERATIONS (Admin + Manager, role-gated panels) ---------------- */

const utilizationData = Array.from({ length: 12 }, (_, i) => {
  const hour = 8 + i;
  return {
    hour: `${hour}:00`,
    bookings: Math.round(20 + 30 * Math.sin(i / 2) + Math.random() * 12),
    occupancy: Math.round(40 + 35 * Math.sin(i / 2.2) + Math.random() * 10),
  };
});

const categoryData = [
  { name: "Amphitheaters", value: 38, color: "oklch(0.62 0.16 155)" },
  { name: "Specialty Labs", value: 27, color: "oklch(0.82 0.17 85)" },
  { name: "Equipment",     value: 21, color: "oklch(0.55 0.12 170)" },
  { name: "Meeting Rooms", value: 14, color: "oklch(0.7 0.14 110)" },
];

const maintenance = [
  { item: "3D Printer · LAB-FAB-02", status: "Scheduled Calibration", eta: "Tomorrow, 09:00", tone: "warning" },
  { item: "Projector PR-018 · Amphi B", status: "Lamp Replacement",     eta: "In progress",     tone: "default" },
  { item: "HVAC · Server Room S-1",    status: "Quarterly Inspection",  eta: "Fri, 14:00",      tone: "default" },
  { item: "Microscope MX-09 · Bio Lab",status: "Out of service",        eta: "Awaiting parts",  tone: "destructive" },
];

const audit = [
  { t: "14:42:18", a: "OVERRIDE", who: "j.mbarga", msg: "Conflict #C-2087 resolved → Graduation Defense priority granted" },
  { t: "14:39:02", a: "CHECKOUT", who: "j.mbarga", msg: "Camera SONY-A7IV → IUC-2024-STU-0421 · due 2026-06-25" },
  { t: "14:31:55", a: "BOOKING",  who: "s.etoa",   msg: "Amphi A booked 2026-06-23 10:00–12:00 (CS-401 Lecture)" },
  { t: "14:18:11", a: "USER",     who: "system",   msg: "New faculty account provisioned · Dr. K. Owusu" },
  { t: "14:02:30", a: "AUTH",     who: "system",   msg: "Failed SSO attempt from 41.213.x.x (rate-limited)" },
  { t: "13:55:08", a: "MAINT",    who: "p.diallo", msg: "3D Printer LAB-FAB-02 marked for calibration window" },
];

function OperationsDashboard() {
  const { user, can } = useRole();
  const showUsers = can("nav:users");
  const showAudit = can("nav:audit");
  const profile = user && user.role !== "admin" && isManager(user.role)
    ? MANAGER_PROFILE[user.role as keyof typeof MANAGER_PROFILE]
    : null;
  const headerTitle = profile?.title ?? (showAudit ? "Operations Console" : "Resource Operations");
  return (
    <>
      <AppHeader
        title={headerTitle}
        subtitle={showAudit
          ? "Live overview of campus resources, conflicts and infrastructure"
          : profile
            ? `${ROLE_META[user!.role].label} workspace — ${ROLE_META[user!.role].tagline}`
            : "Resource utilization, checkouts and conflict queue"}
      />
      <div className="px-5 lg:px-8 py-6 space-y-6">
        {profile && (
          <Card className="bg-card/60">
            <CardContent className="p-5 flex items-center gap-4">
              <div className="h-11 w-11 rounded-xl bg-primary/15 ring-1 ring-primary/40 flex items-center justify-center">
                <profile.icon className="h-5 w-5 text-primary" />
              </div>
              <div className="grid grid-cols-2 gap-8 flex-1">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{profile.metric}</p>
                  <p className="text-2xl font-semibold tracking-tight">{profile.value}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{profile.second}</p>
                  <p className="text-2xl font-semibold tracking-tight">{profile.secondVal}</p>
                </div>
              </div>
              <Badge variant="outline" className="border-primary/40 text-primary">SPECIALIZED</Badge>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {showUsers
            ? <MetricCard icon={Users}        label="Total Managed Users"        value="1,420" delta="+24 this week" trend="up" />
            : <MetricCard icon={CalendarClock} label="Bookings Today"            value="64"    delta="+8 vs yesterday" trend="up" />}
          <MetricCard icon={Boxes}        label="Total Institutional Resources" value="185"  delta="+3 this month" trend="up" />
          <MetricCard icon={PackageCheck} label="Active Physical Checkouts"  value="34"   delta="−6 vs. yesterday" trend="down" />
          <MetricCard icon={AlertTriangle} label="Unresolved Schedule Conflicts" value="3" delta="Requires action" tone="warning" />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <Card className="xl:col-span-2 bg-card/60 backdrop-blur">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Peak Resource Utilization</CardTitle>
                <p className="text-xs text-muted-foreground">Hourly bookings and occupancy across all facilities · today</p>
              </div>
              <Badge variant="outline" className="text-[10px]">LIVE</Badge>
            </CardHeader>
            <CardContent>
              <div className="h-72">
                <ResponsiveContainer>
                  <ComposedChart data={utilizationData} margin={{ left: -10, right: 8, top: 8 }}>
                    <CartesianGrid stroke="oklch(1 0 0 / 0.06)" vertical={false} />
                    <XAxis dataKey="hour" stroke="oklch(0.7 0 0)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="oklch(0.7 0 0)" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ background: "oklch(0.21 0.03 160)", border: "1px solid oklch(0.32 0.03 160)", borderRadius: 8, fontSize: 12 }}
                    />
                    <Bar dataKey="bookings" fill="oklch(0.62 0.16 155 / 0.7)" radius={[6,6,0,0]} barSize={18} />
                    <Line type="monotone" dataKey="occupancy" stroke="oklch(0.82 0.17 85)" strokeWidth={2.5} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card/60 backdrop-blur">
            <CardHeader>
              <CardTitle className="text-base">Allocation by Category</CardTitle>
              <p className="text-xs text-muted-foreground">Share of total bookings this term</p>
            </CardHeader>
            <CardContent>
              <div className="h-72">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3}>
                      {categoryData.map(d => <Cell key={d.name} fill={d.color} stroke="none" />)}
                    </Pie>
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <Card className="bg-card/60 backdrop-blur">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2"><Wrench className="h-4 w-4 text-warning"/> Maintenance Registry</CardTitle>
                <p className="text-xs text-muted-foreground">Active equipment status</p>
              </div>
              <Badge variant="outline" className="text-[10px]">{maintenance.length} OPEN</Badge>
            </CardHeader>
            <CardContent className="pt-0">
              <ul className="divide-y divide-border">
                {maintenance.map(m => (
                  <li key={m.item} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{m.item}</p>
                      <p className="text-[11px] text-muted-foreground">{m.status}</p>
                    </div>
                    <div className="text-right">
                      <Badge variant={m.tone === "destructive" ? "destructive" : m.tone === "warning" ? "outline" : "secondary"}
                        className={m.tone === "warning" ? "border-warning/40 text-warning" : ""}>
                        {m.eta}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {showAudit && (
          <Card id="audit" className="bg-card/60 backdrop-blur">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2"><Activity className="h-4 w-4 text-success"/> Audit Engine Terminal</CardTitle>
                <p className="text-xs text-muted-foreground">Immutable infrastructure & security feed</p>
              </div>
              <Badge variant="outline" className="text-[10px] border-success/40 text-success">● STREAMING</Badge>
            </CardHeader>
            <CardContent>
              <div className="rounded-lg border border-border bg-background/60 font-mono text-[11px] leading-relaxed p-3 max-h-72 overflow-auto">
                {audit.map((row, i) => (
                  <div key={i} className="flex gap-3 py-0.5">
                    <span className="text-muted-foreground shrink-0">{row.t}</span>
                    <span className={`shrink-0 w-[80px] font-semibold ${
                      row.a === "OVERRIDE" ? "text-warning" :
                      row.a === "CHECKOUT" ? "text-primary" :
                      row.a === "AUTH"     ? "text-destructive" :
                      "text-success"
                    }`}>{row.a}</span>
                    <span className="shrink-0 w-[80px] text-muted-foreground">{row.who}</span>
                    <span className="text-foreground/90">{row.msg}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
          )}
        </div>
      </div>
    </>
  );
}

function MetricCard({ icon: Icon, label, value, delta, trend = "up", tone }: {
  icon: typeof Users; label: string; value: string; delta: string;
  trend?: "up" | "down"; tone?: "warning";
}) {
  return (
    <Card className={`bg-card/60 backdrop-blur ${tone === "warning" ? "ring-1 ring-warning/40" : ""}`}>
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <div className={`h-9 w-9 rounded-lg flex items-center justify-center ${
            tone === "warning" ? "bg-warning/15 text-warning" : "bg-primary/15 text-primary"
          }`}>
            <Icon className="h-4 w-4" />
          </div>
          <span className={`text-[11px] inline-flex items-center gap-0.5 ${
            tone === "warning" ? "text-warning" : trend === "up" ? "text-success" : "text-destructive"
          }`}>
            {tone !== "warning" && (trend === "up" ? <ArrowUpRight className="h-3 w-3"/> : <ArrowDownRight className="h-3 w-3"/>)}
            {delta}
          </span>
        </div>
        <p className="mt-4 text-2xl font-semibold tracking-tight">{value}</p>
        <p className="text-[11px] text-muted-foreground mt-0.5">{label}</p>
      </CardContent>
    </Card>
  );
}

/* ---------------- FACULTY ---------------- */

function FacultyDashboard() {
  return (
    <>
      <AppHeader title="Faculty Workspace" subtitle="Resource bookings and academic logbook at a glance" />
      <div className="px-5 lg:px-8 py-6 space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard icon={CalendarClock} label="My Upcoming Bookings" value="6"  delta="2 this week" />
          <MetricCard icon={BookOpen}      label="Active Courses"        value="4"  delta="Spring 2026" />
          <MetricCard icon={GraduationCap} label="Students Under Review" value="142" delta="+12 enrolled" />
          <MetricCard icon={CheckCircle2}  label="Attendance Logged"     value="87%" delta="Last 30 days" trend="up" />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <Card className="xl:col-span-2 bg-card/60">
            <CardHeader><CardTitle className="text-base">My Upcoming Resource Bookings</CardTitle></CardHeader>
            <CardContent className="pt-0">
              <ul className="divide-y divide-border">
                {[
                  { r: "Amphi A", c: "CS-401 · Distributed Systems", w: "Mon 10:00–12:00", s: "Confirmed" },
                  { r: "Lab L-204", c: "CS-220 · Networks Practical", w: "Tue 14:00–16:00", s: "Confirmed" },
                  { r: "Projector PR-018", c: "CS-401 · Lecture",        w: "Mon 10:00–12:00", s: "Bundled" },
                  { r: "Meeting Room M-3", c: "Thesis defense prep",     w: "Wed 09:00–10:30", s: "Pending" },
                ].map((b, i) => (
                  <li key={i} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{b.r}</p>
                      <p className="text-[11px] text-muted-foreground">{b.c} · {b.w}</p>
                    </div>
                    <Badge variant={b.s === "Pending" ? "outline" : "secondary"}
                      className={b.s === "Pending" ? "border-warning/40 text-warning" : "border-success/40 text-success"}>
                      {b.s}
                    </Badge>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card className="bg-card/60">
            <CardHeader><CardTitle className="text-base">Quick Actions</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {[
                "Open Master Schedule",
                "Log today's attendance",
                "Update CA marks · CS-401",
                "Request projector for Friday",
              ].map(a => (
                <button key={a} className="w-full text-left px-3 py-2.5 rounded-lg border border-border bg-background/40 hover:bg-accent text-sm">
                  {a}
                </button>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

/* ---------------- STUDENT ---------------- */

function StudentDashboard() {
  return (
    <>
      <AppHeader title="My Campus" subtitle="Personal bookings, borrowed assets and academic progress" />
      <div className="px-5 lg:px-8 py-6 space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard icon={CalendarClock} label="My Active Bookings" value="2" delta="This week" />
          <MetricCard icon={Boxes}         label="Borrowed Assets"     value="1" delta="Due in 3 days" tone="warning" />
          <MetricCard icon={CheckCircle2}  label="Attendance Rate"     value="92%" delta="+2% vs last term" trend="up" />
          <MetricCard icon={GraduationCap} label="Current GPA"         value="3.71" delta="Top 18% cohort" trend="up" />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <Card className="xl:col-span-2 bg-card/60">
            <CardHeader>
              <CardTitle className="text-base">Course Progress</CardTitle>
              <p className="text-xs text-muted-foreground">Continuous assessment & attendance per course</p>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { c: "CS-401 · Distributed Systems", g: 82, a: 96 },
                { c: "CS-220 · Computer Networks",   g: 76, a: 88 },
                { c: "MA-310 · Linear Algebra",      g: 71, a: 90 },
                { c: "EE-150 · Signals & Systems",   g: 68, a: 84 },
              ].map(c => (
                <div key={c.c}>
                  <div className="flex items-center justify-between mb-1.5">
                    <p className="text-sm font-medium">{c.c}</p>
                    <span className="text-xs text-muted-foreground">grade {c.g}% · attendance {c.a}%</span>
                  </div>
                  <Progress value={c.g} className="h-1.5" />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="bg-card/60">
            <CardHeader><CardTitle className="text-base">Today</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {[
                { t: "10:00", b: "CS-401 Lecture · Amphi A" },
                { t: "14:00", b: "CS-220 Lab · L-204" },
                { t: "17:30", b: "Return: Camera SONY-A7IV" },
              ].map(s => (
                <div key={s.t} className="flex items-center gap-3 rounded-lg border border-border bg-background/40 px-3 py-2.5">
                  <div className="text-xs font-mono text-primary w-12">{s.t}</div>
                  <div className="text-sm">{s.b}</div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
