import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useRole, can } from "@/lib/role-context";
import { useResources } from "@/lib/api/resources";
import { useResourceAvailability, useCreateBooking } from "@/lib/api/bookings";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, CalendarRange, CheckCircle2, Lightbulb, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/app/schedule")({
  head: () => ({ meta: [{ title: "Master Schedule — CRMS" }] }),
  component: SchedulePage,
});

const HOURS = ["08:00","09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

/** Monday..Friday of the current week, as real Date objects at midnight. */
function getWeekDates(): Date[] {
  const now = new Date();
  const dow = now.getDay(); // 0 = Sun
  const offsetDays = dow === 0 ? -6 : 1 - dow;
  // Use UTC midnight so dates are consistent with slotRange() which also
  // builds instants in UTC. If we used local midnight here and UTC noon
  // there, comparisons would be off across DST boundaries.
  const mondayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays, 0, 0, 0, 0);
  return Array.from({ length: 5 }, (_, i) => {
    const d = new Date(mondayUtc);
    d.setUTCDate(d.getUTCDate() + i);
    return d;
  });
}

function slotRange(day: Date, hour: string): [Date, Date] {
  const [h] = hour.split(":").map(Number);
  // Build the date as a UTC instant so it round-trips correctly with the
  // server (which stores dates in UTC). Using setHours() would produce a
  // local-time date; passing explicit UTC parts here ensures the ISO string
  // sent to the server (and back) always represents the user's intended hour
  // regardless of which timezone the browser is in.
  const start = new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), h, 0, 0, 0));
  const end   = new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), h + 1, 0, 0, 0));
  return [start, end];
}

type Cell = "booked" | "maintenance" | "free";

function SchedulePage() {
  const { user } = useRole();

  // Bookable spaces only — books/equipment are checkout-based, not time-slot based.
  const { data: allResources = [], isLoading: loadingResources } = useResources();
  const bookable = useMemo(() => allResources.filter(r => r.type === "lab" || r.type === "general"), [allResources]);

  const [resourceId, setResourceId] = useState<string | undefined>(undefined);
  const activeResourceId = resourceId ?? bookable[0]?._id;
  const resource = bookable.find(r => r._id === activeResourceId);

  const weekDates = useMemo(() => getWeekDates(), []);
  const weekStart = weekDates[0].toISOString();
  const weekEnd = useMemo(() => { const d = new Date(weekDates[4]); d.setHours(23, 59, 59, 999); return d.toISOString(); }, [weekDates]);

  const { data: slots = [], isLoading: loadingSlots } = useResourceAvailability(activeResourceId, weekStart, weekEnd);
  const createBooking = useCreateBooking();

  const [day, setDay] = useState("Mon");
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("11:00");
  const [purpose, setPurpose] = useState("");
  const [submitted, setSubmitted] = useState<null | "ok">(null);

  useEffect(() => setSubmitted(null), [activeResourceId, day, start, end]);

  // Real grid built from real booking slots — "booked" = overlaps a
  // pending/approved/checked-out booking; "maintenance" = the resource
  // itself is flagged out of service (every cell that day).
  const grid: Cell[][] = useMemo(() => {
    return DAYS.map((_, di) => HOURS.map((h) => {
      if (resource?.status === "under_maintenance") return "maintenance";
      const [cellStart, cellEnd] = slotRange(weekDates[di], h);
      const clash = slots.some(s => new Date(s.startTime) < cellEnd && new Date(s.endTime) > cellStart);
      return clash ? "booked" : "free";
    }));
  }, [slots, weekDates, resource]);

  const dayIdx = DAYS.indexOf(day);

  const conflict = useMemo(() => {
    const sIdx = HOURS.indexOf(start);
    const eIdx = HOURS.indexOf(end);
    if (sIdx < 0 || eIdx <= sIdx) return null;
    const clashHours: string[] = [];
    for (let h = sIdx; h < eIdx; h++) if (grid[dayIdx][h] !== "free") clashHours.push(HOURS[h]);
    return clashHours.length ? { hours: clashHours } : null;
  }, [start, end, grid, dayIdx]);

  const suggestions = useMemo(() => {
    const len = HOURS.indexOf(end) - HOURS.indexOf(start);
    if (len <= 0) return [];
    const out: { day: string; start: string; end: string }[] = [];
    for (let di = 0; di < DAYS.length && out.length < 3; di++) {
      for (let h = 0; h + len <= HOURS.length && out.length < 3; h++) {
        const ok = Array.from({ length: len }).every((_, k) => grid[di][h + k] === "free");
        if (ok) out.push({ day: DAYS[di], start: HOURS[h], end: HOURS[h + len] });
      }
    }
    return out;
  }, [grid, start, end]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (conflict || !resource) return;
    if (!can(user?.role, "action:bookResource")) return;
    const [startTime] = slotRange(weekDates[dayIdx], start);
    const [, endTime] = slotRange(weekDates[dayIdx], end);
    createBooking.mutate(
      { resource: resource._id, startTime: startTime.toISOString(), endTime: endTime.toISOString(), purpose: purpose || `${resource.name} booking` },
      {
        onSuccess: () => { setSubmitted("ok"); toast.success("Booking request queued"); },
        onError: (err) => toast.error(err instanceof Error ? err.message : "Couldn't submit booking"),
      }
    );
  };

  return (
    <>
      <AppHeader title="Master Schedule" subtitle="Live availability across bookable campus spaces" />
      <div className="px-3 sm:px-5 lg:px-8 py-6 grid grid-cols-1 xl:grid-cols-[1.6fr_1fr] gap-5">
        <Card className="bg-card/60 backdrop-blur">
          <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2">
            <div>
              <CardTitle className="text-base flex items-center gap-2"><CalendarRange className="h-4 w-4 text-primary" /> Availability Matrix</CardTitle>
              <p className="text-xs text-muted-foreground">{resource?.name ?? "Select a space"} · week of {weekDates[0].toLocaleDateString(undefined, { month: "short", day: "numeric" })}</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-3 rounded-sm bg-primary/80"/>Booked</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-3 rounded-sm bg-background border border-border"/>Available</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-3 rounded-sm [background-image:repeating-linear-gradient(45deg,oklch(0.78_0.16_75)_0_3px,transparent_3px_6px)]"/>Maintenance</span>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {loadingResources ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading spaces…</div>
            ) : bookable.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">No bookable labs or halls yet.</p>
            ) : (
            <div className="min-w-[640px]">
              <div className="grid grid-cols-[60px_repeat(10,minmax(0,1fr))] gap-1 text-[10px] text-muted-foreground mb-1">
                <div></div>
                {HOURS.map(h => <div key={h} className="text-center">{h}</div>)}
              </div>
              {loadingSlots ? (
                <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading availability…</div>
              ) : DAYS.map((d, di) => (
                <div key={d} className="grid grid-cols-[60px_repeat(10,minmax(0,1fr))] gap-1 mb-1">
                  <div className="text-xs font-medium text-muted-foreground self-center">{d} {weekDates[di].getUTCDate()}</div>
                  {grid[di].map((cell, hi) => {
                    const inSel = di === dayIdx && hi >= HOURS.indexOf(start) && hi < HOURS.indexOf(end);
                    return (
                      <div key={hi}
                        className={cn("h-9 rounded-md border transition-all",
                          cell === "booked"      && "bg-primary/80 border-primary",
                          cell === "maintenance" && "border-warning/40 [background-image:repeating-linear-gradient(45deg,oklch(0.78_0.16_75_/_0.4)_0_4px,transparent_4px_8px)]",
                          cell === "free"        && "bg-background/30 border-border hover:bg-accent/40",
                          inSel && cell === "free" && "ring-2 ring-success/70 bg-success/10 border-success/60",
                          inSel && cell !== "free" && "ring-2 ring-destructive/80",
                        )}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
            )}
          </CardContent>
        </Card>

        <Card className="bg-card/60 backdrop-blur">
          <CardHeader>
            <CardTitle className="text-base">Request a resource</CardTitle>
            <p className="text-xs text-muted-foreground">Live conflict detection against real bookings</p>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={submit}>
              <div className="space-y-1.5">
                <Label>Space</Label>
                <Select value={activeResourceId} onValueChange={setResourceId}>
                  <SelectTrigger><SelectValue placeholder="Select a space" /></SelectTrigger>
                  <SelectContent>{bookable.map(r => <SelectItem key={r._id} value={r._id}>{r.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1.5"><Label>Day</Label>
                  <Select value={day} onValueChange={setDay}><SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{DAYS.map((d, i) => <SelectItem key={d} value={d}>{d} {weekDates[i].getUTCDate()}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5"><Label>Start</Label>
                  <Select value={start} onValueChange={setStart}><SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{HOURS.map(h => <SelectItem key={h} value={h}>{h}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5"><Label>End</Label>
                  <Select value={end} onValueChange={setEnd}><SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{HOURS.map(h => <SelectItem key={h} value={h}>{h}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Purpose</Label>
                <Input value={purpose} onChange={e => setPurpose(e.target.value)} placeholder="e.g. CS-401 lecture · 84 students" />
              </div>

              {conflict ? (
                <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 space-y-3">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 text-destructive mt-0.5" />
                    <div className="text-sm">
                      <p className="font-medium text-destructive">Scheduling conflict</p>
                      <p className="text-xs text-foreground/80">{resource?.name} is unavailable {day} at {conflict.hours.join(", ")} — overlaps an existing booking or maintenance window.</p>
                    </div>
                  </div>
                  {suggestions.length > 0 && (
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1.5 flex items-center gap-1.5"><Lightbulb className="h-3 w-3" /> Suggested alternative slots</p>
                      <div className="flex flex-wrap gap-1.5">
                        {suggestions.map((s, i) => (
                          <button type="button" key={i} onClick={() => { setDay(s.day); setStart(s.start); setEnd(s.end); }}
                            className="text-[11px] px-2.5 py-1 rounded-md bg-background/70 border border-border hover:border-primary hover:bg-primary/10">
                            {s.day} · {s.start}–{s.end}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-success/30 bg-success/10 p-3 flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-success mt-0.5" />
                  <p className="text-xs">Slot is clear. Submitting will create a real booking request.</p>
                </div>
              )}

              {!can(user?.role, "action:bookResource") && (
                <p className="text-[11px] text-muted-foreground italic">Students view the schedule in read-only mode.</p>
              )}

              <Button type="submit" className="w-full" disabled={!can(user?.role, "action:bookResource") || !!conflict || !resource || createBooking.isPending}>
                {createBooking.isPending ? "Submitting…" : "Submit booking request"}
              </Button>

              {submitted === "ok" && (
                <Badge variant="secondary" className="border-success/40 text-success">Booking queued · {resource?.name} {day} {start}–{end}</Badge>
              )}
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
