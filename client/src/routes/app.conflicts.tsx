import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useRole, can } from "@/lib/role-context";
import { useBookings, useOverrideBooking, useApproveBooking, type Booking } from "@/lib/api/bookings";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, ShieldAlert, Clock, ArrowRightLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/app/conflicts")({
  head: () => ({ meta: [{ title: "Conflict Resolution Centre — CRMS" }] }),
  component: ConflictsPage,
});

interface ConflictGroup {
  key: string;
  resource: string;
  windowStart: Date;
  windowEnd: Date;
  requests: Booking[];
}

/** Two competing requests can only exist as "pending" — the backend already
 *  refuses to create a new booking that overlaps an *approved* one (see
 *  createBookingService), so a real conflict is always a cluster of 2+
 *  still-pending requests for an overlapping slot on the same resource. */
function findConflictGroups(bookings: Booking[]): ConflictGroup[] {
  const pending = bookings
    .filter(b => b.status === "pending" && b.startTime && b.endTime)
    .sort((a, b) => new Date(a.startTime!).getTime() - new Date(b.startTime!).getTime());

  const byResource: Record<string, Booking[]> = {};
  for (const b of pending) {
    const id = b.resource?._id ?? "unknown";
    (byResource[id] ??= []).push(b);
  }

  const groups: ConflictGroup[] = [];
  for (const [resourceId, list] of Object.entries(byResource)) {
    let cluster: Booking[] = [];
    let clusterEnd = -Infinity;
    const flush = () => {
      if (cluster.length >= 2) {
        const start = Math.min(...cluster.map(b => new Date(b.startTime!).getTime()));
        const end = Math.max(...cluster.map(b => new Date(b.endTime!).getTime()));
        groups.push({ key: `${resourceId}-${start}`, resource: cluster[0].resource!.name, windowStart: new Date(start), windowEnd: new Date(end), requests: cluster });
      }
      cluster = [];
    };
    for (const b of list) {
      const s = new Date(b.startTime!).getTime();
      const e = new Date(b.endTime!).getTime();
      if (cluster.length === 0 || s < clusterEnd) { cluster.push(b); clusterEnd = Math.max(clusterEnd, e); }
      else { flush(); cluster.push(b); clusterEnd = e; }
    }
    flush();
  }
  return groups;
}

const roleWeight: Record<string, number> = { admin: 3, faculty: 2, library_manager: 2, it_manager: 2, lab_manager: 2, logistics_manager: 2, student: 1 };

function ConflictsPage() {
  const { user } = useRole();
  if (!can(user?.role, "nav:conflicts")) return <Navigate to="/app/dashboard" />;

  // Scope the bookings query to the manager's resource domain — lab_manager
  // only needs to resolve conflicts on labs (type:"lab"), admin sees all.
  // The conflict scanner only runs on pending+time-slot bookings anyway, so
  // this is just a performance optimisation for admin, not a permission fence.
  const resourceType = user?.role === "lab_manager" ? "lab" : undefined;
  const { data: bookings = [], isLoading } = useBookings(resourceType ? { resourceType } : {});
  const groups = useMemo(() => findConflictGroups(bookings), [bookings]);

  const overrideBooking = useOverrideBooking();
  const rejectBooking = useApproveBooking();

  const [selectedReq, setSelectedReq] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [resolving, setResolving] = useState<string | null>(null);

  const slaBreachCount = groups.filter(g => g.windowStart.getTime() - Date.now() < 1000 * 60 * 60 * 24).length;

  const execute = (g: ConflictGroup) => {
    const chosenId = selectedReq[g.key];
    const reason = (reasons[g.key] ?? "").trim();
    if (!chosenId || reason.length < 12) return;
    setResolving(g.key);

    overrideBooking.mutate({ id: chosenId, justification: reason }, {
      onSuccess: () => {
        const losers = g.requests.filter(r => r._id !== chosenId);
        let remaining = losers.length;
        if (remaining === 0) {
          toast.success(`Override executed for ${g.resource}`, { description: "Decision committed to the audit log." });
          setResolving(null);
          return;
        }
        losers.forEach(loser => {
          rejectBooking.mutate({ id: loser._id, status: "rejected", managerNote: `Lost conflict resolution: ${reason}` }, {
            onSettled: () => {
              remaining -= 1;
              if (remaining === 0) {
                toast.success(`Override executed for ${g.resource}`, { description: "Decision committed to the audit log." });
                setResolving(null);
              }
            },
          });
        });
      },
      onError: (e) => { toast.error(e instanceof Error ? e.message : "Override failed"); setResolving(null); },
    });
  };

  return (
    <>
      <AppHeader title="Conflict Resolution Centre" subtitle="Operational queue · administrative override journal" />
      <div className="px-3 sm:px-5 lg:px-8 py-6 space-y-5">
        <div className="grid grid-cols-3 gap-4">
          <Card className="bg-card/60"><CardContent className="p-5">
            <p className="text-[11px] text-muted-foreground uppercase tracking-wider">Active queue</p>
            <p className="text-2xl font-semibold mt-1">{groups.length}</p>
          </CardContent></Card>
          <Card className="bg-card/60"><CardContent className="p-5">
            <p className="text-[11px] text-muted-foreground uppercase tracking-wider">Pending requests involved</p>
            <p className="text-2xl font-semibold mt-1">{groups.reduce((a, g) => a + g.requests.length, 0)}</p>
          </CardContent></Card>
          <Card className={`bg-card/60 ${slaBreachCount > 0 ? "ring-1 ring-warning/30" : ""}`}><CardContent className="p-5">
            <p className="text-[11px] text-warning uppercase tracking-wider">Within 24h</p>
            <p className="text-2xl font-semibold mt-1">{slaBreachCount}</p>
          </CardContent></Card>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Scanning bookings for conflicts…</div>
        ) : groups.length === 0 ? (
          <Card className="bg-card/60"><CardContent className="p-10 text-center">
            <ShieldAlert className="h-8 w-8 text-success mx-auto" />
            <p className="mt-3 font-medium">Queue is clear</p>
            <p className="text-sm text-muted-foreground">{resourceType ? `No overlapping pending requests on any ${resourceType} resource right now.` : "No overlapping pending requests on any resource right now."}</p><p className="text-xs text-muted-foreground mt-1">Conflicts only appear when 2+ pending bookings cover the same time slot on the same resource.</p>
          </CardContent></Card>
        ) : groups.map(g => {
          const chosen = selectedReq[g.key];
          const reason = reasons[g.key] ?? "";
          const canExecute = !!chosen && reason.trim().length >= 12 && resolving !== g.key;
          return (
            <Card key={g.key} className="bg-card/60 backdrop-blur">
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="border-warning/40 text-warning text-[10px]">UNRESOLVED</Badge>
                    <Badge variant="outline" className="text-[10px]">{g.requests.length} competing requests</Badge>
                  </div>
                  <CardTitle className="text-base mt-2 flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-warning" /> {g.resource}</CardTitle>
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                    <Clock className="h-3 w-3" /> {g.windowStart.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · {g.windowStart.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}–{g.windowEnd.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
                <ArrowRightLeft className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label className="text-xs text-muted-foreground mb-2 block">Which request takes priority?</Label>
                  <RadioGroup value={chosen ?? ""} onValueChange={(v) => setSelectedReq(p => ({ ...p, [g.key]: v }))} className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {g.requests.map(r => (
                      <Label key={r._id} htmlFor={r._id}
                        className="cursor-pointer rounded-xl border border-border bg-background/40 p-3.5 flex items-start gap-3 hover:bg-accent/40 has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:checked]:ring-1 has-[:checked]:ring-primary/40">
                        <RadioGroupItem value={r._id} id={r._id} className="mt-0.5" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium">{r.purpose}</span>
                            <Badge variant="outline" className="text-[10px] capitalize">{r.user.role.replace("_", " ")}</Badge>
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5">{r.user.name} · requested {new Date(r.createdAt).toLocaleDateString()}</p>
                        </div>
                      </Label>
                    ))}
                  </RadioGroup>
                </div>

                <div>
                  <Label htmlFor={`reason-${g.key}`} className="text-xs">Administrative Override Justification</Label>
                  <Textarea id={`reason-${g.key}`} placeholder="Document the rationale for this override — required by the backend, captured in the booking's override record."
                    value={reason} onChange={e => setReasons(p => ({ ...p, [g.key]: e.target.value }))} rows={3} className="mt-1.5 bg-input/40" />
                  <p className="text-[10px] text-muted-foreground mt-1">Min. 12 characters · {reason.length} entered</p>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => { setReasons(p => ({ ...p, [g.key]: "" })); setSelectedReq(p => ({ ...p, [g.key]: "" })); }}>Reset</Button>
                  <Button size="sm" disabled={!canExecute} onClick={() => execute(g)}>
                    {resolving === g.key ? "Executing…" : "Execute Override"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}
