import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useRole } from "@/lib/role-context";
import { useBookings } from "@/lib/api/bookings";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Boxes, Calendar, ShieldCheck, Loader2 } from "lucide-react";

export const Route = createFileRoute("/app/assets")({
  head: () => ({ meta: [{ title: "My Borrowed Assets — CRMS" }] }),
  component: AssetsPage,
});

// "Borrowed assets" means books/equipment in your custody — lab bookings are
// time-slots, not items you physically hold, so they're excluded here (they
// live on the Schedule page instead).
const isAsset = (type?: string) => type === "book" || type === "equipment";

function daysUntil(dateStr: string | null) {
  if (!dateStr) return null;
  const ms = new Date(dateStr).getTime() - Date.now();
  return Math.ceil(ms / (1000 * 60 * 60 * 24));
}

function AssetsPage() {
  const { user } = useRole();
  if (user?.role !== "student") return <Navigate to="/app/dashboard" />;

  const { data: bookings = [], isLoading, isError } = useBookings();
  const assetBookings = bookings.filter(b => isAsset(b.resource?.type));

  const active = assetBookings.filter(b => ["approved", "checked_out", "overdue"].includes(b.status));
  const history = assetBookings
    .filter(b => b.status === "returned")
    .sort((a, b) => new Date(b.returnDate ?? b.createdAt).getTime() - new Date(a.returnDate ?? a.createdAt).getTime())
    .slice(0, 10);
  const dueSoonCount = active.filter(b => {
    const d = daysUntil(b.dueDate);
    return d !== null && d <= 3;
  }).length;

  return (
    <>
      <AppHeader title="My Borrowed Assets" subtitle="Items currently in your custody" />
      <div className="px-5 lg:px-8 py-6 space-y-5">
        <div className="grid sm:grid-cols-3 gap-4">
          <Card className="bg-card/60"><CardContent className="p-5">
            <Boxes className="h-4 w-4 text-primary"/>
            <p className="mt-3 text-2xl font-semibold">{active.length}</p>
            <p className="text-[11px] text-muted-foreground">Currently borrowed</p>
          </CardContent></Card>
          <Card className={`bg-card/60 ${dueSoonCount > 0 ? "ring-1 ring-warning/30" : ""}`}><CardContent className="p-5">
            <Calendar className={`h-4 w-4 ${dueSoonCount > 0 ? "text-warning" : "text-muted-foreground"}`}/>
            <p className="mt-3 text-2xl font-semibold">{dueSoonCount}</p>
            <p className={`text-[11px] ${dueSoonCount > 0 ? "text-warning" : "text-muted-foreground"}`}>Due within 3 days</p>
          </CardContent></Card>
          <Card className="bg-card/60"><CardContent className="p-5">
            <ShieldCheck className="h-4 w-4 text-success"/>
            <p className="mt-3 text-2xl font-semibold">0</p>
            <p className="text-[11px] text-muted-foreground">Outstanding fines</p>
          </CardContent></Card>
        </div>

        <Card className="bg-card/60 backdrop-blur">
          <CardHeader><CardTitle className="text-base">Active loans</CardTitle></CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading…
              </div>
            ) : isError ? (
              <p className="text-center text-sm text-destructive py-10">Couldn't load your loans.</p>
            ) : active.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground py-8">Nothing borrowed right now.</p>
            ) : (
              <ul className="divide-y divide-border">
                {active.map(b => {
                  const d = daysUntil(b.dueDate);
                  const overdue = b.status === "overdue" || (d !== null && d < 0);
                  const dueSoon = d !== null && d >= 0 && d <= 3;
                  return (
                    <li key={b._id} className="px-5 py-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{b.resource?.name ?? "—"}</p>
                        <p className="text-[11px] text-muted-foreground font-mono">
                          {b.checkOutDate ? `checked out ${new Date(b.checkOutDate).toLocaleDateString()}` : "awaiting checkout"}
                        </p>
                      </div>
                      <div className="text-right">
                        <Badge variant="outline" className={overdue ? "border-destructive/40 text-destructive" : dueSoon ? "border-warning/40 text-warning" : ""}>
                          {overdue ? "Overdue" : d !== null ? `Due in ${d} day${d === 1 ? "" : "s"}` : "No due date"}
                        </Badge>
                        <p className="text-[11px] text-muted-foreground mt-1">Condition: {b.checkoutCondition ?? "—"}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="bg-card/60 backdrop-blur">
          <CardHeader><CardTitle className="text-base">Recent returns</CardTitle></CardHeader>
          <CardContent className="p-0">
            {history.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground py-8">No return history yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {history.map(b => (
                  <li key={b._id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{b.resource?.name ?? "—"}</p>
                    </div>
                    <div className="text-right">
                      <Badge variant="secondary" className="border-success/30 text-success">
                        Returned {b.returnDate ? new Date(b.returnDate).toLocaleDateString() : ""}
                      </Badge>
                      <p className="text-[11px] text-muted-foreground mt-1">Condition: {b.returnCondition ?? "—"}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
