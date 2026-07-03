import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useRole, can } from "@/lib/role-context";
import { useBookings, useCancelBooking, type Booking } from "@/lib/api/bookings";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ClipboardList, Loader2, X } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/app/bookings")({
  head: () => ({ meta: [{ title: "My Bookings — CRMS" }] }),
  component: BookingsPage,
});

const STATUS_TONE: Record<Booking["status"], "success" | "warning" | "default" | "destructive"> = {
  pending: "warning",
  approved: "success",
  checked_out: "success",
  returned: "default",
  overdue: "destructive",
  rejected: "destructive",
  cancelled: "default",
};

const STATUS_LABEL: Record<Booking["status"], string> = {
  pending: "Pending", approved: "Confirmed", checked_out: "Checked out",
  returned: "Completed", overdue: "Overdue", rejected: "Rejected", cancelled: "Cancelled",
};

function formatWhen(b: Booking) {
  if (b.startTime) {
    const start = new Date(b.startTime);
    const end = b.endTime ? new Date(b.endTime) : null;
    const day = start.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    const time = start.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    const endTime = end ? end.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : null;
    return `${day} · ${time}${endTime ? `–${endTime}` : ""}`;
  }
  if (b.dueDate) return `Due ${new Date(b.dueDate).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
  return new Date(b.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function BookingsPage() {
  const { user } = useRole();
  if (!can(user?.role, "nav:bookings")) return <Navigate to="/app/dashboard" />;

  const { data: bookings = [], isLoading, isError } = useBookings();
  const cancel = useCancelBooking();

  const onCancel = (id: string) => {
    cancel.mutate(id, {
      onSuccess: () => toast.success("Booking cancelled"),
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't cancel booking"),
    });
  };

  return (
    <>
      <AppHeader title="My Bookings" subtitle="Resource reservations linked to your account" />
      <div className="px-5 lg:px-8 py-6">
        <Card className="bg-card/60 backdrop-blur">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2"><ClipboardList className="h-4 w-4 text-primary"/> Personal booking log</CardTitle>
            <p className="text-xs text-muted-foreground">
              {isLoading ? "Loading…" : `${bookings.length} ${bookings.length === 1 ? "entry" : "entries"}`}
            </p>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {isLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading bookings…
              </div>
            ) : isError ? (
              <p className="text-center text-sm text-destructive py-10">Couldn't load bookings. Is the backend running?</p>
            ) : bookings.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground py-10">No bookings yet.</p>
            ) : (
              <table className="w-full text-sm min-w-[640px]">
                <thead className="text-[11px] uppercase tracking-wider text-muted-foreground bg-background/40 border-y border-border">
                  <tr>
                    <th className="text-left px-5 py-2.5 font-medium">Resource</th>
                    <th className="text-left px-3 py-2.5 font-medium">Purpose</th>
                    <th className="text-left px-3 py-2.5 font-medium">When</th>
                    <th className="text-right px-3 py-2.5 font-medium">Status</th>
                    <th className="text-right px-5 py-2.5 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((b) => (
                    <tr key={b._id} className="border-b border-border/60">
                      <td className="px-5 py-3 font-medium">{b.resource?.name ?? "—"}</td>
                      <td className="px-3 py-3 text-muted-foreground">{b.purpose}</td>
                      <td className="px-3 py-3">{formatWhen(b)}</td>
                      <td className="px-3 py-3 text-right">
                        <Badge variant="outline" className={
                          STATUS_TONE[b.status] === "success" ? "border-success/40 text-success" :
                          STATUS_TONE[b.status] === "warning" ? "border-warning/40 text-warning" :
                          STATUS_TONE[b.status] === "destructive" ? "border-destructive/40 text-destructive" : ""
                        }>{STATUS_LABEL[b.status]}</Badge>
                      </td>
                      <td className="px-5 py-3 text-right">
                        {(b.status === "pending" || b.status === "approved") && (
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            disabled={cancel.isPending} onClick={() => onCancel(b._id)} aria-label="Cancel booking">
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
