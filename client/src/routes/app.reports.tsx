import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useRole, ROLE_META, can, type Role } from "@/lib/role-context";
import { useBookings } from "@/lib/api/bookings";
import { useAllReservations } from "@/lib/api/bus";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Download, Printer, FileSpreadsheet, FileText, FileCode2, BarChart3, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  LineChart, Line, Legend,
} from "recharts";

export const Route = createFileRoute("/app/reports")({
  head: () => ({ meta: [{ title: "Departmental Reporting & Analytics — CRMS" }] }),
  component: ReportsPage,
});

type Scope = "weekly" | "monthly" | "yearly";

function buildBuckets(scope: Scope): { key: string; start: Date; end: Date }[] {
  if (scope === "weekly") {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - i));
      const end = new Date(d); end.setHours(23, 59, 59, 999);
      return { key: d.toLocaleDateString(undefined, { weekday: "short" }), start: d, end };
    });
  }
  if (scope === "monthly") {
    return Array.from({ length: 4 }, (_, i) => {
      const end = new Date(); end.setHours(23, 59, 59, 999); end.setDate(end.getDate() - (3 - i) * 7);
      const start = new Date(end); start.setDate(start.getDate() - 6); start.setHours(0, 0, 0, 0);
      return { key: `W-${i + 1}`, start, end };
    });
  }
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(); d.setMonth(d.getMonth() - (11 - i));
    const start = new Date(d.getFullYear(), d.getMonth(), 1);
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59);
    return { key: d.toLocaleDateString(undefined, { month: "short" }), start, end };
  });
}

const SCOPE_LABEL: Record<Scope, string> = { weekly: "Last 7 days", monthly: "Last 4 weeks", yearly: "Last 12 months" };

function countInBuckets(buckets: ReturnType<typeof buildBuckets>, dates: Date[]) {
  return buckets.map(b => dates.filter(d => d >= b.start && d <= b.end).length);
}

const ROLE_TERMS: Record<Role, { primary: string; secondary: string; ledger: string }> = {
  library_manager:   { primary: "Loans issued",      secondary: "Returns processed", ledger: "Circulation ledger" },
  logistics_manager: { primary: "Trips operated",    secondary: "Riders boarded",    ledger: "Fleet trip log" },
  it_manager:        { primary: "Equipment checkouts", secondary: "Issues resolved",  ledger: "Hardware ticket log" },
  lab_manager:       { primary: "Lab sessions",      secondary: "Reservations met",  ledger: "Lab usage log" },
  student: { primary: "", secondary: "", ledger: "" },
  faculty: { primary: "", secondary: "", ledger: "" },
  admin:   { primary: "Operations",  secondary: "Transactions",      ledger: "Master operations log" },
};

const RESOURCE_TYPE_BY_ROLE: Partial<Record<Role, "book" | "equipment" | "lab">> = {
  library_manager: "book", it_manager: "equipment", lab_manager: "lab",
};

function ReportsPage() {
  const { user } = useRole();
  if (!can(user?.role, "nav:reports")) return <Navigate to="/app/dashboard" />;
  if (!user) return null;

  const [scope, setScope] = useState<Scope>("monthly");
  const buckets = useMemo(() => buildBuckets(scope), [scope]);
  const terms = ROLE_TERMS[user.role];

  const resourceType = RESOURCE_TYPE_BY_ROLE[user.role];
  const { data: bookings = [] } = useBookings(resourceType ? { resourceType } : {});
  const { data: reservations = [] } = useAllReservations(user.role === "logistics_manager" || user.role === "admin");

  const transactions = useMemo(() => {
    if (user.role === "logistics_manager") {
      const confirmed = reservations.filter(r => r.status === "confirmed");
      const cancelled = reservations.filter(r => r.status === "cancelled");
      const primaryDates = confirmed.map(r => new Date(r.travelDate));
      const secondaryDates = confirmed.map(r => new Date(r.travelDate)); // riders boarded ≈ confirmed reservations
      const v = countInBuckets(buckets, primaryDates);
      const v2 = countInBuckets(buckets, secondaryDates);
      return buckets.map((b, i) => ({ k: b.key, v: v[i], v2: v2[i] }));
    }
    // library/it/lab/admin: derive from real bookings
    const primaryDates = bookings.filter(b => b.checkOutDate).map(b => new Date(b.checkOutDate!));
    const secondaryDates = bookings.filter(b => b.returnDate).map(b => new Date(b.returnDate!));
    const v = countInBuckets(buckets, primaryDates);
    const v2 = countInBuckets(buckets, secondaryDates);
    return buckets.map((b, i) => ({ k: b.key, v: v[i], v2: v2[i] }));
  }, [user.role, bookings, reservations, buckets]);

  const totals = useMemo(() => {
    const sumA = transactions.reduce((a, r) => a + r.v, 0);
    const sumB = transactions.reduce((a, r) => a + r.v2, 0);
    return { sumA, sumB, peak: Math.max(0, ...transactions.map(r => r.v)) };
  }, [transactions]);

  function download(fmt: "PDF" | "Excel" | "CSV") {
    const rows = transactions;
    const headers = ["period", terms.primary || "primary", terms.secondary || "secondary"];
    const stamp = new Date().toISOString().slice(0, 10);
    const base = `crms-${user!.role}-${scope}-${stamp}`;
    if (fmt === "PDF") {
      toast.info("Opening print preview — choose 'Save as PDF'");
      setTimeout(() => window.print(), 250);
      return;
    }
    const csv = [headers.join(","), ...rows.map(r => [r.k, r.v, r.v2].join(","))].join("\n");
    const ext = fmt === "Excel" ? "xls" : "csv";
    const mime = fmt === "Excel" ? "application/vnd.ms-excel" : "text/csv";
    const blob = new Blob([csv], { type: `${mime};charset=utf-8;` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${base}.${ext}`;
    document.body.appendChild(a); a.click();
    document.body.removeChild(a); URL.revokeObjectURL(url);
    toast.success(`${fmt} report downloaded`, { description: `${ROLE_META[user!.role].label} · ${SCOPE_LABEL[scope]}` });
  }
  function print() {
    toast.info("Opening print preview");
    setTimeout(() => window.print(), 250);
  }

  return (
    <>
      <AppHeader title="Departmental Reporting & Analytics" subtitle={`${ROLE_META[user.role].label} · scoped to your service area`} />
      <div className="px-5 lg:px-8 py-6 space-y-6">

        <Card className="bg-card/60 no-print">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div className="flex items-center gap-3">
              <BarChart3 className="h-5 w-5 text-primary" />
              <div>
                <p className="text-sm font-medium">Report scope</p>
                <p className="text-[11px] text-muted-foreground">Built from real activity — charts may be sparse on a fresh install</p>
              </div>
              <Select value={scope} onValueChange={(v) => setScope(v as Scope)}>
                <SelectTrigger className="h-9 w-[200px] ml-2"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="weekly">📅 Weekly Report</SelectItem>
                  <SelectItem value="monthly">📅 Monthly Report</SelectItem>
                  <SelectItem value="yearly">📅 Yearly Report</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" className="bg-primary text-primary-foreground">
                    <Download className="h-4 w-4 mr-1.5" /> Download Report
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => download("PDF")}><FileText className="h-4 w-4 mr-2" /> PDF document</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => download("Excel")}><FileSpreadsheet className="h-4 w-4 mr-2" /> Excel workbook</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => download("CSV")}><FileCode2 className="h-4 w-4 mr-2" /> CSV (raw)</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button size="sm" variant="outline" onClick={print}>
                <Printer className="h-4 w-4 mr-1.5" /> Print Report
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Headline label={`${terms.primary} · ${SCOPE_LABEL[scope]}`}   value={totals.sumA.toLocaleString()} />
          <Headline label={`${terms.secondary} · ${SCOPE_LABEL[scope]}`} value={totals.sumB.toLocaleString()} />
          <Headline label="Peak period"                              value={totals.peak.toLocaleString()} />
          <Headline label="Return rate"              value={totals.sumA ? `${Math.min(100, Math.round((totals.sumB / totals.sumA) * 100))}%` : "—"} tone="primary" />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <Card className="bg-card/60">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">{terms.primary}</CardTitle>
                <p className="text-xs text-muted-foreground">{SCOPE_LABEL[scope]}</p>
              </div>
              <Badge variant="outline" className="text-[10px]">scope · {scope}</Badge>
            </CardHeader>
            <CardContent>
              <div className="h-72">
                <ResponsiveContainer>
                  <BarChart data={transactions} margin={{ left: -10, right: 8, top: 8 }}>
                    <CartesianGrid stroke="oklch(1 0 0 / 0.06)" vertical={false} />
                    <XAxis dataKey="k" stroke="oklch(0.7 0 0)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="oklch(0.7 0 0)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip contentStyle={{ background: "oklch(0.25 0.04 260)", border: "1px solid oklch(0.32 0.035 260)", borderRadius: 8, fontSize: 12 }} />
                    <Bar dataKey="v" fill="oklch(0.62 0.19 275)" radius={[6,6,0,0]} barSize={22} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card/60">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2"><TrendingUp className="h-4 w-4 text-success" />Trend · {terms.primary} vs. {terms.secondary}</CardTitle>
                <p className="text-xs text-muted-foreground">{SCOPE_LABEL[scope]}</p>
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-72">
                <ResponsiveContainer>
                  <LineChart data={transactions} margin={{ left: -10, right: 8, top: 8 }}>
                    <CartesianGrid stroke="oklch(1 0 0 / 0.06)" vertical={false} />
                    <XAxis dataKey="k" stroke="oklch(0.7 0 0)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="oklch(0.7 0 0)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip contentStyle={{ background: "oklch(0.25 0.04 260)", border: "1px solid oklch(0.32 0.035 260)", borderRadius: 8, fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" name={terms.primary}   dataKey="v"  stroke="oklch(0.62 0.19 275)" strokeWidth={2.5} dot={false} />
                    <Line type="monotone" name={terms.secondary} dataKey="v2" stroke="oklch(0.70 0.17 160)" strokeWidth={2.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="bg-card/60">
          <CardHeader>
            <CardTitle className="text-base">{terms.ledger}</CardTitle>
            <p className="text-xs text-muted-foreground">Transaction log · {SCOPE_LABEL[scope]}</p>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead className="text-[11px] uppercase tracking-wider text-muted-foreground bg-background/40 border-y border-border">
                <tr>
                  <th className="text-left  px-5 py-2.5 font-medium">Period</th>
                  <th className="text-right px-3 py-2.5 font-medium">{terms.primary}</th>
                  <th className="text-right px-3 py-2.5 font-medium">{terms.secondary}</th>
                  <th className="text-right px-5 py-2.5 font-medium">Delta</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((r, i, arr) => {
                  const prev = arr[i - 1]?.v ?? r.v;
                  const delta = r.v - prev;
                  return (
                    <tr key={r.k} className="border-b border-border/60">
                      <td className="px-5 py-3 font-medium">{r.k}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{r.v}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{r.v2}</td>
                      <td className={`px-5 py-3 text-right tabular-nums ${delta > 0 ? "text-success" : delta < 0 ? "text-destructive" : "text-muted-foreground"}`}>
                        {delta > 0 ? "+" : ""}{delta}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Headline({ label, value, tone }: { label: string; value: string; tone?: "primary" }) {
  return (
    <Card className="bg-card/60">
      <CardContent className="p-5">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className={`mt-2 text-2xl font-semibold tabular-nums ${tone === "primary" ? "text-primary" : ""}`}>{value}</p>
      </CardContent>
    </Card>
  );
}
