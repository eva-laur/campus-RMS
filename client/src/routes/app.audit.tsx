import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useRole, MANAGER_AUDIT_SCOPE } from "@/lib/role-context";
import { useAuditLogs, type AuditEntry } from "@/lib/api/audit";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ShieldCheck, Download, Filter, Search, Terminal, Activity, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/app/audit")({
  head: () => ({ meta: [{ title: "Audit Log Terminal — CRMS" }] }),
  component: AuditPage,
});

const MODULES = ["users", "bookings", "resources", "bus", "notifications", "courseProgress", "logbooks", "attendance"];

function fmtTs(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
function statusTone(s: number) {
  if (s >= 500) return "text-destructive";
  if (s >= 400) return "text-warning";
  if (s >= 200 && s < 300) return "text-success";
  return "text-muted-foreground";
}
function actionTone(a: string) {
  if (a.startsWith("DELETE") || a.includes("FAILED") || a.startsWith("OVERRIDE") || a.startsWith("CANCEL")) return "text-rose-300";
  if (a.startsWith("CREATE") || a.startsWith("USER_REGISTER") || a.startsWith("USER_LOGIN")) return "text-emerald-300";
  if (a.startsWith("UPDATE") || a.startsWith("VERIFY") || a.startsWith("SET_")) return "text-amber-300";
  return "text-indigo-300";
}

function AuditPage() {
  const { user, can } = useRole();
  if (!can("nav:audit")) return <Navigate to="/app/dashboard" />;

  // Manager audit views are scoped to their domain's modules — admin sees everything.
  const scope = user ? MANAGER_AUDIT_SCOPE[user.role] : undefined;

  const { data, isLoading, isError } = useAuditLogs();
  const allLogs = data?.logs ?? [];
  const logs = useMemo(() => scope ? allLogs.filter(l => scope.includes(l.module)) : allLogs, [allLogs, scope]);

  const [moduleFilter, setModuleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 25;

  const filtered = useMemo(() => {
    return logs.filter(l => {
      if (moduleFilter !== "all" && l.module !== moduleFilter) return false;
      if (statusFilter !== "all") {
        const bucket = Math.floor(l.status / 100);
        if (String(bucket) !== statusFilter) return false;
      }
      if (start && new Date(l.createdAt) < new Date(start)) return false;
      if (end && new Date(l.createdAt) > new Date(end + "T23:59:59")) return false;
      if (query) {
        const q = query.toLowerCase();
        const haystack = [l._id, l.actor?.name ?? "", l.action, l.module, l.targetId ?? "", l.ip ?? ""].join(" ").toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [logs, moduleFilter, statusFilter, start, end, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageLogs = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const exportCsv = () => {
    const header = "id,timestamp,actor,role,action,module,target,status,ip";
    const rows = filtered.map(l => [l._id, l.createdAt, l.actor?.name ?? "system", l.actorRole, l.action, l.module, l.targetId ?? "", l.status, l.ip ?? ""].join(","));
    const blob = new Blob([header + "\n" + rows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `crms-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click(); URL.revokeObjectURL(url);
    toast.success(`Exported ${filtered.length} audit entries`);
  };

  const resetFilters = () => { setModuleFilter("all"); setStatusFilter("all"); setQuery(""); setStart(""); setEnd(""); setPage(1); };

  const stats = useMemo(() => {
    const total = logs.length;
    const errors = logs.filter(l => l.status >= 400).length;
    const overrides = logs.filter(l => l.action.startsWith("OVERRIDE")).length;
    const last = logs[0]?.createdAt;
    return { total, errors, overrides, last };
  }, [logs]);

  return (
    <>
      <AppHeader title="Audit Log Terminal" subtitle="Real, append-only activity ledger · 90-day retention window" />
      <div className="p-3 sm:p-5 lg:p-8 space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={Activity}    label="Entries"             value={String(stats.total)} />
          <StatCard icon={ShieldCheck} label="Override events"     value={String(stats.overrides)} />
          <StatCard icon={Terminal}    label="Error responses"     value={String(stats.errors)} tone={stats.errors > 0 ? "warn" : undefined} />
          <StatCard icon={Filter}      label="Last activity"       value={stats.last ? fmtTs(stats.last) : "—"} mono />
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3 flex-wrap">
            <div>
              <CardTitle className="text-base flex items-center gap-2"><Filter className="h-4 w-4 text-primary" /> Query filters</CardTitle>
              <p className="text-xs text-muted-foreground">Filter by module, status class, date range or full-text search</p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={resetFilters}>Reset</Button>
              <Button size="sm" className="gap-1.5" onClick={exportCsv}><Download className="h-3.5 w-3.5" /> Export CSV ({filtered.length})</Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-5">
              <div className="grid gap-1.5">
                <Label className="text-[11px] uppercase tracking-wider text-muted-foreground">Module</Label>
                <Select value={moduleFilter} onValueChange={(v) => { setModuleFilter(v); setPage(1); }}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="all">All modules</SelectItem>{(scope ?? MODULES).map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label className="text-[11px] uppercase tracking-wider text-muted-foreground">Status</Label>
                <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Any</SelectItem>
                    <SelectItem value="2">2xx · Success</SelectItem>
                    <SelectItem value="4">4xx · Client error</SelectItem>
                    <SelectItem value="5">5xx · Server error</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5"><Label className="text-[11px] uppercase tracking-wider text-muted-foreground">From</Label><Input type="date" className="h-9" value={start} onChange={(e) => { setStart(e.target.value); setPage(1); }} /></div>
              <div className="grid gap-1.5"><Label className="text-[11px] uppercase tracking-wider text-muted-foreground">To</Label><Input type="date" className="h-9" value={end} onChange={(e) => { setEnd(e.target.value); setPage(1); }} /></div>
              <div className="grid gap-1.5">
                <Label className="text-[11px] uppercase tracking-wider text-muted-foreground">Search</Label>
                <div className="relative">
                  <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input placeholder="actor, action, id, ip…" className="h-9 pl-8 text-xs" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between bg-[#0B1220] border-b border-border">
            <div className="flex items-center gap-2">
              <div className="flex gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-rose-500/70" /><span className="h-2.5 w-2.5 rounded-full bg-amber-500/70" /><span className="h-2.5 w-2.5 rounded-full bg-emerald-500/70" /></div>
              <p className="text-[11px] font-mono text-muted-foreground ml-1">crms@audit-engine ~ tail -f /var/log/crms/audit.log</p>
            </div>
            <Badge variant="outline" className="font-mono text-[10px]">{filtered.length} / {logs.length}</Badge>
          </CardHeader>
          <CardContent className="p-0">
            <div className="bg-[#070C18] font-mono text-[11.5px] leading-[1.55] max-h-[560px] overflow-auto">
              <div className="px-4 py-2 sticky top-0 bg-[#0B1220] border-b border-border grid grid-cols-[170px_140px_170px_120px_60px_1fr] gap-2 text-[10px] uppercase tracking-wider text-muted-foreground min-w-[760px]">
                <span>Timestamp</span><span>Actor</span><span>Action</span><span>Module</span><span>Code</span><span>Target / IP</span>
              </div>
              {isLoading ? (
                <div className="px-4 py-10 flex items-center justify-center gap-2 text-muted-foreground text-xs"><Loader2 className="h-4 w-4 animate-spin" /> Loading audit log…</div>
              ) : isError ? (
                <div className="px-4 py-10 text-center text-destructive text-xs">Couldn't load audit log.</div>
              ) : pageLogs.length === 0 ? (
                <div className="px-4 py-10 text-center text-muted-foreground text-xs">No matching entries</div>
              ) : (
                pageLogs.map(l => (
                  <div key={l._id} className="px-4 py-1.5 grid grid-cols-[170px_140px_170px_120px_60px_1fr] gap-2 border-b border-border/40 hover:bg-white/[0.02] min-w-[760px]">
                    <span className="text-muted-foreground">{fmtTs(l.createdAt)}</span>
                    <span><span className="text-foreground">{l.actor?.name ?? "system"}</span><span className="text-muted-foreground"> · {l.actorRole}</span></span>
                    <span className={actionTone(l.action)}>{l.action}</span>
                    <span className="text-muted-foreground">{l.module}</span>
                    <span className={statusTone(l.status)}>{l.status}</span>
                    <span className="text-muted-foreground truncate"><span className="text-muted-foreground/70">{l.ip}</span> {l.targetId ? `· ${l.targetId}` : ""}</span>
                  </div>
                ))
              )}
            </div>
            <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-card/40 text-xs">
              <p className="text-muted-foreground">
                Page <span className="font-mono">{page}</span> of <span className="font-mono">{pageCount}</span>
                <span className="mx-2">·</span>Showing <span className="font-mono">{pageLogs.length}</span> of <span className="font-mono">{filtered.length}</span>
              </p>
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</Button>
                <Button size="sm" variant="outline" disabled={page >= pageCount} onClick={() => setPage(p => Math.min(pageCount, p + 1))}>Next</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function StatCard({ icon: Icon, label, value, mono, tone }: { icon: typeof Activity; label: string; value: string; mono?: boolean; tone?: "warn" }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <div className={`h-10 w-10 rounded-lg flex items-center justify-center ring-1 ${tone === "warn" ? "bg-warning/15 ring-warning/30 text-warning" : "bg-primary/15 ring-primary/30 text-primary"}`}>
            <Icon className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
            <p className={`text-base font-semibold leading-tight ${mono ? "font-mono" : ""}`}>{value}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
