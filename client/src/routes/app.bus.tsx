import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useRole } from "@/lib/role-context";
import {
  useBuses, useCreateBus, useUpdateBus, useDeleteBus,
  useRoutes, useCreateRoute, useUpdateRoute,
  useSeatAvailability, useCreateReservation,
  useMyReservations, useAllReservations, useCancelReservation, useConfirmReservation,
  useFuelLogs, useAddFuelLog, useVerifyFuelLog,
  useMyBusRequests, useAllBusRequests, useCreateBusRequest, useReviewBusRequest,
  type Bus as BusType, type BusRoute, type BusReservation, type FuelLog, type BusRequest,
} from "@/lib/api/bus";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  Bus, MapPin, Clock, Users, Fuel, Wrench, Plus, Trash2, Ticket,
  TrendingUp, AlertCircle, CheckCircle2, XCircle, Gauge, Loader2, User as UserIcon,
  FileText, Download, Send,
} from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  LineChart, Line, Legend,
} from "recharts";

export const Route = createFileRoute("/app/bus")({
  head: () => ({ meta: [{ title: "Bus & Transport — CRMS" }] }),
  component: BusPage,
});

type BusStatus = "active" | "under_maintenance" | "inactive";

const STATUS_TONE: Record<BusStatus, string> = {
  active: "bg-success/15 text-success border-success/30",
  under_maintenance: "bg-warning/15 text-warning border-warning/30",
  inactive: "bg-muted text-muted-foreground border-border",
};
const STATUS_LABEL: Record<BusStatus, string> = { active: "Active", under_maintenance: "Maintenance", inactive: "Inactive" };
const busLabel = (fleet: BusType[], id: string) => fleet.find(b => b._id === id)?.plateNumber ?? "—";
const routeName = (routes: BusRoute[], id: string) => routes.find(r => r._id === id)?.name ?? "—";

/* ================= Page ================= */

function BusPage() {
  const { user, can } = useRole();
  if (!can("nav:bus")) return <Navigate to="/app/dashboard" />;
  if (!user) return null;

  const canManage = can("action:manageBus");
  const canReserve = can("action:requestBus");

  const { data: fleet = [], isLoading: loadingFleet } = useBuses();
  const { data: routes = [] } = useRoutes();
  const { data: myReservations = [] } = useMyReservations();
  const { data: allReservations = [] } = useAllReservations(canManage);
  const reservations = canManage ? allReservations : myReservations;
  const { data: fuelLogs = [] } = useFuelLogs();
  const { data: myRequests = [] } = useMyBusRequests();
  const { data: allRequests = [] } = useAllBusRequests(canManage);

  const metrics = useMemo(() => {
    const activeBuses = fleet.filter(b => b.status === "active").length;
    const totalSeats = fleet.reduce((a, b) => a + b.capacity, 0);
    const todayConfirmed = reservations.filter(r => r.status === "confirmed").length;
    const occupancyPct = totalSeats ? Math.round((todayConfirmed / totalSeats) * 100) : 0;
    const totalKm = fuelLogs.reduce((a, m) => a + Math.max(0, m.endOdometer - m.startOdometer), 0);
    const totalFuel = fuelLogs.reduce((a, m) => a + m.fuelFilled, 0);
    return { activeBuses, totalSeats, todayConfirmed, occupancyPct, totalKm, totalFuel };
  }, [fleet, reservations, fuelLogs]);

  const defaultTab = canManage ? "fleet" : "availability";

  return (
    <>
      <AppHeader title="Bus & Transport Operations" subtitle={canManage ? "Fleet, routes, reservations & mileage telemetry" : "Browse routes and reserve your seat"} />
      <div className="p-3 sm:p-5 lg:p-8 space-y-6">
        <div className={`grid grid-cols-2 ${canManage ? "lg:grid-cols-4" : "lg:grid-cols-3"} gap-4`}>
          <MetricCard icon={Bus}   label="Active buses"    value={loadingFleet ? "…" : `${metrics.activeBuses} / ${fleet.length}`} />
          <MetricCard icon={Users} label="Seats deployed"  value={`${metrics.totalSeats}`} hint={`${metrics.occupancyPct}% confirmed`} />
          <MetricCard icon={Gauge} label="Fleet km logged" value={`${metrics.totalKm.toLocaleString()} km`} />
          {canManage && <MetricCard icon={Fuel} label="Fuel logged" value={`${metrics.totalFuel.toFixed(1)} L`} />}
        </div>

        <Tabs defaultValue={defaultTab} className="space-y-5">
          <TabsList className="bg-card/60 border border-border flex-wrap h-auto">
            {canManage && <TabsTrigger value="fleet">Fleet</TabsTrigger>}
            {canManage && <TabsTrigger value="routes">Routes</TabsTrigger>}
            <TabsTrigger value="availability">{canManage ? "Seat Availability" : "Timetable"}</TabsTrigger>
            <TabsTrigger value="reservations">{canManage ? "All Reservations" : "My Reservations"}</TabsTrigger>
            {(canReserve || canManage) && (
              <TabsTrigger value="requests">
                {canManage ? `Trip Requests${allRequests.filter(r => r.status === "pending").length ? " · " + allRequests.filter(r => r.status === "pending").length : ""}` : "Request a Bus"}
              </TabsTrigger>
            )}
            {canManage && <TabsTrigger value="mileage">Mileage & Fuel</TabsTrigger>}
            {canManage && <TabsTrigger value="maintenance">Maintenance</TabsTrigger>}
            {canManage && <TabsTrigger value="drivers">Drivers</TabsTrigger>}
            {canManage && <TabsTrigger value="analytics">Trip Analytics</TabsTrigger>}
          </TabsList>

          {canManage && <TabsContent value="fleet"><FleetPanel fleet={fleet} /></TabsContent>}
          {canManage && <TabsContent value="routes"><RoutesPanel routes={routes} fleet={fleet} /></TabsContent>}

          <TabsContent value="availability">
            <AvailabilityPanel routes={routes} canReserve={canReserve} />
          </TabsContent>

          <TabsContent value="reservations">
            <ReservationsPanel reservations={reservations} routes={routes} canManage={canManage} />
          </TabsContent>

          {(canReserve || canManage) && (
            <TabsContent value="requests">
              <BusRequestPanel
                myRequests={myRequests}
                allRequests={allRequests}
                canManage={canManage}
                canRequest={canReserve}
              />
            </TabsContent>
          )}

          {canManage && <TabsContent value="mileage"><MileagePanel fuelLogs={fuelLogs} fleet={fleet} routes={routes} /></TabsContent>}
          {canManage && <TabsContent value="maintenance"><MaintenancePanel fleet={fleet} /></TabsContent>}
          {canManage && <TabsContent value="drivers"><DriversPanel fuelLogs={fuelLogs} fleet={fleet} /></TabsContent>}
          {canManage && <TabsContent value="analytics"><AnalyticsPanel fuelLogs={fuelLogs} reservations={allReservations} routes={routes} /></TabsContent>}
        </Tabs>
      </div>
    </>
  );
}

function MetricCard({ icon: Icon, label, value, hint }: { icon: typeof Bus; label: string; value: string; hint?: string }) {
  return (
    <Card><CardContent className="p-4">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-lg bg-primary/15 ring-1 ring-primary/30 flex items-center justify-center"><Icon className="h-4.5 w-4.5 text-primary" /></div>
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
          <p className="text-lg font-semibold leading-tight">{value}</p>
          {hint && <p className="text-[10px] text-muted-foreground">{hint}</p>}
        </div>
      </div>
    </CardContent></Card>
  );
}

/* ================= Fleet ================= */

function FleetPanel({ fleet }: { fleet: BusType[] }) {
  const createBus = useCreateBus();
  const updateBus = useUpdateBus();
  const deleteBus = useDeleteBus();
  const [open, setOpen] = useState(false);
  const empty = { plateNumber: "", model: "", capacity: 30, status: "active" as BusStatus };
  const [form, setForm] = useState(empty);

  const submit = () => {
    if (!form.plateNumber || !form.model) return toast.error("Plate number and model are required");
    createBus.mutate(form, {
      onSuccess: () => { toast.success(`Bus ${form.plateNumber} added to fleet`); setOpen(false); setForm(empty); },
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't add bus"),
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div><CardTitle className="text-base">Fleet Registry</CardTitle><p className="text-xs text-muted-foreground">All buses tracked by plate, capacity and operating status</p></div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm" className="gap-1.5"><Plus className="h-3.5 w-3.5" /> Add bus</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Register a new bus</DialogTitle></DialogHeader>
            <div className="grid gap-3 py-2">
              <div className="grid gap-1.5"><Label>Plate number</Label><Input value={form.plateNumber} onChange={(e) => setForm({ ...form, plateNumber: e.target.value.toUpperCase() })} placeholder="LT-1234-AB" /></div>
              <div className="grid gap-1.5"><Label>Model</Label><Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder="Toyota Coaster" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label>Capacity</Label><Input type="number" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })} /></div>
                <div className="grid gap-1.5"><Label>Status</Label>
                  <Select value={form.status} onValueChange={(v: BusStatus) => setForm({ ...form, status: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="under_maintenance">Under maintenance</SelectItem><SelectItem value="inactive">Inactive</SelectItem></SelectContent>
                  </Select>
                </div>
              </div>
            </div>
            <DialogFooter><Button onClick={submit} disabled={createBus.isPending}>Register bus</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader><TableRow><TableHead>Plate</TableHead><TableHead>Model</TableHead><TableHead className="text-right">Capacity</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
          <TableBody>
            {fleet.map(b => (
              <TableRow key={b._id}>
                <TableCell className="font-medium">{b.plateNumber}</TableCell>
                <TableCell>{b.model}</TableCell>
                <TableCell className="text-right">{b.capacity}</TableCell>
                <TableCell>
                  <Select value={b.status} onValueChange={(v: BusStatus) => updateBus.mutate({ id: b._id, status: v }, {
                    onSuccess: () => toast.success(`${b.plateNumber} → ${STATUS_LABEL[v]}`),
                    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't update status"),
                  })}>
                    <SelectTrigger className={`h-7 w-[160px] text-xs ${STATUS_TONE[b.status]}`}><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="under_maintenance">Under maintenance</SelectItem><SelectItem value="inactive">Inactive</SelectItem></SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive"
                    onClick={() => deleteBus.mutate(b._id, {
                      onSuccess: () => toast.success(`${b.plateNumber} removed`),
                      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't remove bus"),
                    })}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {fleet.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">No buses registered.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/* ================= Routes ================= */

function RoutesPanel({ routes, fleet }: { routes: BusRoute[]; fleet: BusType[] }) {
  const createRoute = useCreateRoute();
  const updateRoute = useUpdateRoute();
  const [open, setOpen] = useState(false);
  const empty = { name: "", origin: "", destination: "", departureTime: "07:00", estimatedArrival: "07:40", distanceKm: 10, bus: fleet[0]?._id ?? "" };
  const [form, setForm] = useState(empty);

  const submit = () => {
    if (!form.name || !form.bus) return toast.error("Name and bus assignment required");
    createRoute.mutate({ ...form, daysOfOperation: ["Mon","Tue","Wed","Thu","Fri"], isActive: true }, {
      onSuccess: () => { toast.success(`Route "${form.name}" created`); setOpen(false); setForm(empty); },
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't create route"),
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div><CardTitle className="text-base">Active Routes</CardTitle><p className="text-xs text-muted-foreground">Departure schedules and assigned vehicles</p></div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm" className="gap-1.5"><Plus className="h-3.5 w-3.5" /> Add route</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Create a route</DialogTitle></DialogHeader>
            <div className="grid gap-3 py-2">
              <div className="grid gap-1.5"><Label>Route name</Label><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Campus ↔ Downtown" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label>Origin</Label><Input value={form.origin} onChange={e => setForm({ ...form, origin: e.target.value })} /></div>
                <div className="grid gap-1.5"><Label>Destination</Label><Input value={form.destination} onChange={e => setForm({ ...form, destination: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label>Departure</Label><Input type="time" value={form.departureTime} onChange={e => setForm({ ...form, departureTime: e.target.value })} /></div>
                <div className="grid gap-1.5"><Label>ETA</Label><Input type="time" value={form.estimatedArrival} onChange={e => setForm({ ...form, estimatedArrival: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label>Distance (km)</Label><Input type="number" value={form.distanceKm} onChange={e => setForm({ ...form, distanceKm: Number(e.target.value) })} /></div>
                <div className="grid gap-1.5"><Label>Bus</Label>
                  <Select value={form.bus} onValueChange={v => setForm({ ...form, bus: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{fleet.map(b => <SelectItem key={b._id} value={b._id}>{b.plateNumber}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
            </div>
            <DialogFooter><Button onClick={submit} disabled={createRoute.isPending}>Create route</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader><TableRow><TableHead>Route</TableHead><TableHead>Origin → Destination</TableHead><TableHead>Depart</TableHead><TableHead>ETA</TableHead><TableHead className="text-right">Km</TableHead><TableHead>Bus</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
          <TableBody>
            {routes.map(r => {
              const bus = typeof r.bus === "string" ? fleet.find(b => b._id === r.bus) : r.bus;
              return (
                <TableRow key={r._id}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="text-muted-foreground"><span className="inline-flex items-center gap-1.5"><MapPin className="h-3 w-3" />{r.origin}</span> → {r.destination}</TableCell>
                  <TableCell className="font-mono text-xs"><Clock className="inline h-3 w-3 mr-1" />{r.departureTime}</TableCell>
                  <TableCell className="font-mono text-xs">{r.estimatedArrival}</TableCell>
                  <TableCell className="text-right">{r.distanceKm ?? "—"}</TableCell>
                  <TableCell className="font-mono text-xs">{bus?.plateNumber ?? "—"}</TableCell>
                  <TableCell>
                    <button onClick={() => updateRoute.mutate({ id: r._id, isActive: !r.isActive }, {
                      onSuccess: () => toast.success(`${r.name} ${r.isActive ? "deactivated" : "activated"}`),
                    })}>
                      <Badge variant="outline" className={r.isActive ? "border-success/40 text-success" : "border-border text-muted-foreground"}>{r.isActive ? "Operating" : "Paused"}</Badge>
                    </button>
                  </TableCell>
                </TableRow>
              );
            })}
            {routes.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-6">No routes yet.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/* ================= Availability ================= */

function AvailabilityPanel({ routes, canReserve }: { routes: BusRoute[]; canReserve: boolean }) {
  const [routeId, setRouteId] = useState<string | undefined>(routes[0]?._id);
  const activeRouteId = routeId ?? routes[0]?._id;
  const [travelDate, setTravelDate] = useState(new Date().toISOString().slice(0, 10));
  const { data: avail, isLoading } = useSeatAvailability(activeRouteId, travelDate);
  const createReservation = useCreateReservation();
  const route = routes.find(r => r._id === activeRouteId);
  const bus = route && typeof route.bus !== "string" ? route.bus : undefined;

  const reserve = (seat: number) => {
    if (!canReserve || !activeRouteId) return;
    createReservation.mutate({ routeId: activeRouteId, travelDate, seatNumber: seat }, {
      onSuccess: () => toast.success(`Seat ${seat} reserved on ${route?.name} · ${travelDate}`),
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't reserve that seat"),
    });
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[320px,1fr]">
      <Card>
        <CardHeader><CardTitle className="text-base">Trip selector</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-1.5">
            <Label>Route</Label>
            <Select value={activeRouteId} onValueChange={setRouteId}>
              <SelectTrigger><SelectValue placeholder="Select a route" /></SelectTrigger>
              <SelectContent>{routes.map(r => <SelectItem key={r._id} value={r._id}>{r.name} — {r.departureTime}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5"><Label>Travel date</Label><Input type="date" value={travelDate} onChange={(e) => setTravelDate(e.target.value)} /></div>
          {avail && bus && (
            <div className="rounded-lg border border-border bg-card/40 p-3 text-xs space-y-1.5">
              <p className="flex items-center justify-between"><span className="text-muted-foreground">Bus</span><span className="font-mono">{bus.plateNumber}</span></p>
              <p className="flex items-center justify-between"><span className="text-muted-foreground">Capacity</span><span>{avail.totalSeats} seats</span></p>
              <p className="flex items-center justify-between"><span className="text-muted-foreground">Available</span><span className="text-success font-medium">{avail.availableCount} free</span></p>
              <p className="flex items-center justify-between"><span className="text-muted-foreground">Confirmed</span><span>{avail.bookedSeats.length}</span></p>
            </div>
          )}
          {!canReserve && (
            <div className="rounded-lg border border-border bg-muted/30 p-2.5 text-[11px] text-muted-foreground flex items-start gap-2">
              <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> Read-only view. Reservation requires a passenger account.
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div><CardTitle className="text-base">Seat map</CardTitle><p className="text-xs text-muted-foreground">{route?.name} · {travelDate}</p></div>
          <div className="flex items-center gap-3 text-[10px]">
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-success/30 border border-success/50" />Free</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-rose-500/30 border border-rose-500/50" />Booked</span>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading seat map…</div>
          ) : !avail ? (
            <p className="text-sm text-muted-foreground">Select a route to view its seat map.</p>
          ) : (
            <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 gap-2">
              {Array.from({ length: avail.totalSeats }, (_, i) => i + 1).map(seat => {
                const isTaken = avail.bookedSeats.includes(seat);
                return (
                  <button key={seat} disabled={isTaken || !canReserve || createReservation.isPending} onClick={() => reserve(seat)}
                    className={`aspect-square rounded-md border text-[11px] font-medium transition-colors ${
                      isTaken ? "bg-rose-500/15 border-rose-500/40 text-rose-300 cursor-not-allowed"
                        : canReserve ? "bg-success/10 border-success/30 text-success hover:bg-success/20"
                        : "bg-success/5 border-success/20 text-success/70 cursor-default"
                    }`}>{seat}</button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/* ================= Reservations ================= */

function ReservationsPanel({ reservations, routes, canManage }: { reservations: BusReservation[]; routes: BusRoute[]; canManage: boolean }) {
  const cancelReservation = useCancelReservation();
  const confirmReservation = useConfirmReservation();
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{canManage ? "All reservations" : "My reservations"}</CardTitle><p className="text-xs text-muted-foreground">{reservations.length} record(s)</p></CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Route</TableHead>
              {canManage && <TableHead>Passenger</TableHead>}
              <TableHead>Travel date</TableHead><TableHead className="text-right">Seat</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {reservations.length === 0 && <TableRow><TableCell colSpan={canManage ? 6 : 5} className="text-center text-muted-foreground py-6">No reservations yet.</TableCell></TableRow>}
            {reservations.map(r => {
              const route = typeof r.route === "string" ? routes.find(x => x._id === r.route) : r.route;
              const passenger = typeof r.passenger === "string" ? null : r.passenger;
              return (
                <TableRow key={r._id}>
                  <TableCell><Ticket className="inline h-3 w-3 mr-1 text-muted-foreground" />{route?.name ?? "—"}</TableCell>
                  {canManage && <TableCell>{passenger ? <><p className="text-sm">{passenger.name}</p><p className="text-[10px] text-muted-foreground">{passenger.email}</p></> : "—"}</TableCell>}
                  <TableCell className="font-mono text-xs">{new Date(r.travelDate).toLocaleDateString()}</TableCell>
                  <TableCell className="text-right">{r.seatNumber}</TableCell>
                  <TableCell>
                    {r.status === "confirmed" ? <Badge className="bg-success/15 text-success border-success/30">Confirmed</Badge>
                      : r.status === "pending" ? <Badge variant="outline" className="border-warning/40 text-warning">Pending</Badge>
                      : <Badge variant="outline" className="text-muted-foreground">Cancelled</Badge>}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex gap-1">
                      {canManage && r.status === "pending" && (
                        <Button size="sm" variant="outline" className="text-success hover:text-success" disabled={confirmReservation.isPending}
                          onClick={() => confirmReservation.mutate(r._id, {
                            onSuccess: () => toast.success("Reservation confirmed"),
                            onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't confirm"),
                          })}>
                          Confirm
                        </Button>
                      )}
                    {(r.status === "confirmed" || r.status === "pending") && (
                      <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" disabled={cancelReservation.isPending}
                        onClick={() => cancelReservation.mutate(r._id, {
                          onSuccess: () => toast.success("Reservation cancelled"),
                          onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't cancel"),
                        })}>
                        <XCircle className="h-3.5 w-3.5 mr-1" />Cancel
                      </Button>
                    )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/* ================= Mileage ================= */

function MileagePanel({ fuelLogs, fleet, routes }: { fuelLogs: FuelLog[]; fleet: BusType[]; routes: BusRoute[] }) {
  const addFuelLog = useAddFuelLog();
  const verifyFuelLog = useVerifyFuelLog();
  const [open, setOpen] = useState(false);
  const empty = { busId: fleet[0]?._id ?? "", routeId: routes[0]?._id ?? "", driver: "", date: new Date().toISOString().slice(0, 10), startOdometer: 0, endOdometer: 0, fuelFilled: 0, pricePerLitre: 760 };
  const [form, setForm] = useState(empty);

  const submit = () => {
    if (form.endOdometer <= form.startOdometer) return toast.error("End odometer must exceed start");
    if (!form.driver) return toast.error("Driver name required");
    addFuelLog.mutate(form, {
      onSuccess: () => { toast.success("Fuel log submitted for verification"); setOpen(false); setForm(empty); },
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't submit fuel log"),
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div><CardTitle className="text-base flex items-center gap-2"><Fuel className="h-4 w-4 text-primary" /> Mileage & Fuel Ledger</CardTitle><p className="text-xs text-muted-foreground">Auto-computed distance · cost · consumption per trip</p></div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm" className="gap-1.5"><Plus className="h-3.5 w-3.5" /> New fuel log</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Record fuel & odometer</DialogTitle></DialogHeader>
            <div className="grid gap-3 py-2">
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label>Bus</Label><Select value={form.busId} onValueChange={v => setForm({ ...form, busId: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{fleet.map(b => <SelectItem key={b._id} value={b._id}>{b.plateNumber}</SelectItem>)}</SelectContent></Select></div>
                <div className="grid gap-1.5"><Label>Route</Label><Select value={form.routeId} onValueChange={v => setForm({ ...form, routeId: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{routes.map(r => <SelectItem key={r._id} value={r._id}>{r.name}</SelectItem>)}</SelectContent></Select></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label>Driver</Label><Input value={form.driver} onChange={(e) => setForm({ ...form, driver: e.target.value })} /></div>
                <div className="grid gap-1.5"><Label>Date</Label><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label>Start odo (km)</Label><Input type="number" value={form.startOdometer} onChange={(e) => setForm({ ...form, startOdometer: Number(e.target.value) })} /></div>
                <div className="grid gap-1.5"><Label>End odo (km)</Label><Input type="number" value={form.endOdometer} onChange={(e) => setForm({ ...form, endOdometer: Number(e.target.value) })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label>Fuel (litres)</Label><Input type="number" step="0.1" value={form.fuelFilled} onChange={(e) => setForm({ ...form, fuelFilled: Number(e.target.value) })} /></div>
                <div className="grid gap-1.5"><Label>Price / litre (XAF)</Label><Input type="number" value={form.pricePerLitre} onChange={(e) => setForm({ ...form, pricePerLitre: Number(e.target.value) })} /></div>
              </div>
            </div>
            <DialogFooter><Button onClick={submit} disabled={addFuelLog.isPending}>Submit log</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Bus</TableHead><TableHead>Route</TableHead><TableHead>Driver</TableHead><TableHead className="text-right">Distance</TableHead><TableHead className="text-right">L / 100km</TableHead><TableHead className="text-right">Cost</TableHead><TableHead>Verification</TableHead></TableRow></TableHeader>
          <TableBody>
            {fuelLogs.map(m => {
              const dist = m.endOdometer - m.startOdometer;
              const cons = dist > 0 ? (m.fuelFilled / dist) * 100 : 0;
              const cost = m.fuelFilled * m.pricePerLitre;
              const bus = typeof m.bus === "string" ? fleet.find(b => b._id === m.bus) : m.bus;
              const route = typeof m.route === "string" ? routes.find(r => r._id === m.route) : m.route;
              return (
                <TableRow key={m._id}>
                  <TableCell className="font-mono text-xs">{new Date(m.date).toLocaleDateString()}</TableCell>
                  <TableCell className="font-mono text-xs">{bus?.plateNumber ?? "—"}</TableCell>
                  <TableCell className="text-xs">{route?.name ?? "—"}</TableCell>
                  <TableCell className="text-xs">{m.driver}</TableCell>
                  <TableCell className="text-right">{dist.toFixed(1)} km</TableCell>
                  <TableCell className="text-right">{cons.toFixed(1)}</TableCell>
                  <TableCell className="text-right">{Math.round(cost).toLocaleString()}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" className={m.verification.status === "verified" ? "border-success/40 text-success" : m.verification.status === "rejected" ? "border-destructive/40 text-destructive" : "border-warning/40 text-warning"}>{m.verification.status}</Badge>
                      {m.verification.status === "pending" && (
                        <>
                          <Button size="icon" variant="ghost" className="h-6 w-6 text-success" disabled={verifyFuelLog.isPending} onClick={() => verifyFuelLog.mutate({ id: m._id, status: "verified" }, { onSuccess: () => toast.success("Log verified") })}><CheckCircle2 className="h-3.5 w-3.5" /></Button>
                          <Button size="icon" variant="ghost" className="h-6 w-6 text-destructive" disabled={verifyFuelLog.isPending} onClick={() => verifyFuelLog.mutate({ id: m._id, status: "rejected" }, { onSuccess: () => toast.success("Log rejected") })}><XCircle className="h-3.5 w-3.5" /></Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {fuelLogs.length === 0 && <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-6">No fuel logs yet.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/* ================= Maintenance (simplified — no separate log model on the backend) ================= */

function MaintenancePanel({ fleet }: { fleet: BusType[] }) {
  const updateBus = useUpdateBus();
  const onBench = fleet.filter(b => b.status === "under_maintenance");

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <MetricCard icon={Wrench} label="Buses on bench" value={`${onBench.length}`} />
        <MetricCard icon={Bus}    label="Fleet size"     value={`${fleet.length}`} />
        <MetricCard icon={CheckCircle2} label="Active"    value={`${fleet.filter(b => b.status === "active").length}`} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><Wrench className="h-4 w-4 text-primary" /> Maintenance status</CardTitle>
          <p className="text-xs text-muted-foreground">
            The backend tracks a single status + note per bus (no itemized cost/history log) — set the status and a short note when a bus goes in or out of service.
          </p>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Bus</TableHead><TableHead>Status</TableHead><TableHead>Note</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader>
            <TableBody>
              {fleet.map(b => (
                <FleetMaintenanceRow key={b._id} bus={b} updateBus={updateBus} />
              ))}
              {fleet.length === 0 && <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-6">No buses registered.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function FleetMaintenanceRow({ bus, updateBus }: { bus: BusType; updateBus: ReturnType<typeof useUpdateBus> }) {
  const [note, setNote] = useState(bus.maintenanceNote ?? "");
  return (
    <TableRow>
      <TableCell className="font-medium">{bus.plateNumber} <span className="text-muted-foreground text-xs">· {bus.model}</span></TableCell>
      <TableCell><Badge variant="outline" className={STATUS_TONE[bus.status]}>{STATUS_LABEL[bus.status]}</Badge></TableCell>
      <TableCell><Input value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Clutch overhaul, back by Friday" className="h-8 text-xs" /></TableCell>
      <TableCell className="text-right">
        <Button size="sm" variant="outline" disabled={updateBus.isPending}
          onClick={() => updateBus.mutate({
            id: bus._id,
            status: bus.status === "under_maintenance" ? "active" : "under_maintenance",
            maintenanceNote: note || null,
          }, { onSuccess: () => toast.success(`${bus.plateNumber} updated`) })}>
          {bus.status === "under_maintenance" ? "Mark active" : "Send to maintenance"}
        </Button>
      </TableCell>
    </TableRow>
  );
}

/* ================= Drivers (derived from real fuel logs — no separate entity exists) ================= */

function DriversPanel({ fuelLogs, fleet }: { fuelLogs: FuelLog[]; fleet: BusType[] }) {
  const byDriver = useMemo(() => {
    const acc: Record<string, { trips: number; km: number; litres: number; buses: Set<string> }> = {};
    for (const m of fuelLogs) {
      acc[m.driver] ??= { trips: 0, km: 0, litres: 0, buses: new Set() };
      acc[m.driver].trips += 1;
      acc[m.driver].km += Math.max(0, m.endOdometer - m.startOdometer);
      acc[m.driver].litres += m.fuelFilled;
      const bus = typeof m.bus === "string" ? fleet.find(b => b._id === m.bus) : m.bus;
      if (bus) acc[m.driver].buses.add(bus.plateNumber);
    }
    return Object.entries(acc).map(([driver, d]) => ({ driver, ...d, buses: Array.from(d.buses) }));
  }, [fuelLogs, fleet]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2"><UserIcon className="h-4 w-4 text-primary" /> Drivers</CardTitle>
        <p className="text-xs text-muted-foreground">Derived from submitted fuel logs — there's no separate driver roster on the backend, drivers are recorded per-trip.</p>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader><TableRow><TableHead>Driver</TableHead><TableHead>Buses driven</TableHead><TableHead className="text-right">Trips logged</TableHead><TableHead className="text-right">Total km</TableHead><TableHead className="text-right">Total fuel</TableHead></TableRow></TableHeader>
          <TableBody>
            {byDriver.map(d => (
              <TableRow key={d.driver}>
                <TableCell className="font-medium">{d.driver}</TableCell>
                <TableCell className="text-xs font-mono">{d.buses.join(", ") || "—"}</TableCell>
                <TableCell className="text-right">{d.trips}</TableCell>
                <TableCell className="text-right">{d.km.toLocaleString()} km</TableCell>
                <TableCell className="text-right">{d.litres.toFixed(1)} L</TableCell>
              </TableRow>
            ))}
            {byDriver.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">No fuel logs yet — drivers appear once trips are logged.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

/* ================= Analytics ================= */

function AnalyticsPanel({ fuelLogs, reservations, routes }: {
  fuelLogs: FuelLog[];
  reservations: BusReservation[];
  routes: BusRoute[];
}) {
  const occupancyByRoute = routes.map(r => ({
    route: r.name.replace("Campus ↔ ", ""),
    reservations: reservations.filter(x => (typeof x.route === "string" ? x.route : x.route._id) === r._id && x.status === "confirmed").length,
  }));

  const consumptionTrend = useMemo(() => {
    const byDate: Record<string, { litres: number; cost: number; km: number }> = {};
    for (const m of fuelLogs) {
      const key = new Date(m.date).toLocaleDateString(undefined, { month: "short", day: "numeric" });
      byDate[key] ??= { litres: 0, cost: 0, km: 0 };
      byDate[key].litres += m.fuelFilled;
      byDate[key].cost += m.fuelFilled * m.pricePerLitre;
      byDate[key].km += Math.max(0, m.endOdometer - m.startOdometer);
    }
    return Object.entries(byDate)
      .map(([day, v]) => ({ day, consumption: v.km > 0 ? +((v.litres / v.km) * 100).toFixed(1) : 0, cost: Math.round(v.cost) }))
      .slice(-7);
  }, [fuelLogs]);

  const pendingCount = fuelLogs.filter(m => m.verification.status === "pending").length;

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><TrendingUp className="h-4 w-4 text-primary" /> Route utilization</CardTitle></CardHeader>
        <CardContent style={{ height: 280 }}>
          {occupancyByRoute.length === 0 ? <p className="text-sm text-muted-foreground">No routes yet.</p> : (
          <ResponsiveContainer>
            <BarChart data={occupancyByRoute}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.12} />
              <XAxis dataKey="route" stroke="oklch(0.7 0 0)" fontSize={11} />
              <YAxis stroke="oklch(0.7 0 0)" fontSize={11} allowDecimals={false} />
              <Tooltip contentStyle={{ background: "#0F172A", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
              <Bar dataKey="reservations" fill="#6366F1" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Wrench className="h-4 w-4 text-primary" /> Fuel consumption trend</CardTitle></CardHeader>
        <CardContent style={{ height: 280 }}>
          {consumptionTrend.length === 0 ? <p className="text-sm text-muted-foreground">No fuel logs yet.</p> : (
          <ResponsiveContainer>
            <LineChart data={consumptionTrend}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.12} />
              <XAxis dataKey="day" stroke="oklch(0.7 0 0)" fontSize={11} />
              <YAxis stroke="oklch(0.7 0 0)" fontSize={11} />
              <Tooltip contentStyle={{ background: "#0F172A", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Line type="monotone" dataKey="consumption" stroke="#10B981" strokeWidth={2} dot={{ r: 3 }} name="L / 100km" />
              <Line type="monotone" dataKey="cost"        stroke="#F59E0B" strokeWidth={2} dot={{ r: 3 }} name="XAF cost" />
            </LineChart>
          </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle className="text-base">Pending verifications</CardTitle></CardHeader>
        <CardContent><p className="text-xs text-muted-foreground">{pendingCount} fuel log(s) awaiting manager review.</p></CardContent>
      </Card>
    </div>
  );
}

/* ================= Bus Request Panel ================= */
function BusRequestPanel({
  myRequests, allRequests, canManage, canRequest,
}: {
  myRequests: BusRequest[];
  allRequests: BusRequest[];
  canManage: boolean;
  canRequest: boolean;
}) {
  const createRequest = useCreateBusRequest();
  const reviewRequest = useReviewBusRequest();

  const empty = { reason: "", travelDate: new Date().toISOString().slice(0, 10), departureTime: "08:00", destination: "", numberOfBuses: 1, estimatedRiders: "", notes: "" };
  const [form, setForm] = useState(empty);
  const [submitted, setSubmitted] = useState<BusRequest | null>(null);
  const [managerNote, setManagerNote] = useState<Record<string, string>>({});

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.reason || !form.destination) return toast.error("Reason and destination required");
    createRequest.mutate(
      { ...form, estimatedRiders: form.estimatedRiders ? Number(form.estimatedRiders) : undefined },
      {
        onSuccess: (r) => { toast.success("Trip request submitted — awaiting manager review"); setSubmitted(r); setForm(empty); },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't submit request"),
      }
    );
  };

  const review = (id: string, status: "approved" | "rejected") => {
    reviewRequest.mutate({ id, status, managerNote: managerNote[id] }, {
      onSuccess: () => toast.success(`Request ${status}`),
      onError: (e) => toast.error(e instanceof Error ? e.message : "Review failed"),
    });
  };

  /** PDF export: prints a formatted request slip the requester can download.
   *  Uses the browser print dialog — "Save as PDF" produces the file. */
  const printRequest = (req: BusRequest) => {
    const html = `
      <html><head><title>Bus Trip Request — ${req._id}</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 40px; color: #111; }
        h1 { font-size: 20px; border-bottom: 2px solid #111; padding-bottom: 8px; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        td { padding: 10px 8px; border-bottom: 1px solid #ddd; vertical-align: top; }
        td:first-child { width: 200px; font-weight: bold; color: #444; }
        .status { display: inline-block; padding: 4px 10px; border-radius: 4px; font-size: 13px; font-weight: bold;
          background: ${req.status === "approved" ? "#d1fae5" : req.status === "rejected" ? "#fee2e2" : "#fef3c7"};
          color: ${req.status === "approved" ? "#065f46" : req.status === "rejected" ? "#991b1b" : "#92400e"}; }
        .footer { margin-top: 40px; font-size: 12px; color: #666; }
        .sig { margin-top: 60px; display: flex; justify-content: space-between; }
        .sig div { border-top: 1px solid #333; padding-top: 6px; width: 200px; font-size: 12px; text-align: center; }
      </style></head>
      <body>
        <h1>🚌 Campus Bus Trip Request Form</h1>
        <p style="color:#666;font-size:13px">Ref: ${req._id} · Submitted ${new Date(req.createdAt).toLocaleString()}</p>
        <table>
          <tr><td>Requester</td><td>${req.requester.name} (${req.requester.role.replace("_", " ")}) · ${req.requester.matricule ?? req.requester.email}</td></tr>
          <tr><td>Reason / Purpose</td><td>${req.reason}</td></tr>
          <tr><td>Travel Date</td><td>${new Date(req.travelDate).toLocaleDateString("en-GB", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</td></tr>
          <tr><td>Departure Time</td><td>${req.departureTime}</td></tr>
          <tr><td>Destination</td><td>${req.destination}</td></tr>
          <tr><td>Number of Buses</td><td>${req.numberOfBuses}</td></tr>
          ${req.estimatedRiders ? `<tr><td>Estimated Riders</td><td>${req.estimatedRiders}</td></tr>` : ""}
          ${req.notes ? `<tr><td>Additional Notes</td><td>${req.notes}</td></tr>` : ""}
          <tr><td>Status</td><td><span class="status">${req.status.toUpperCase()}</span></td></tr>
          ${req.managerNote ? `<tr><td>Manager Note</td><td>${req.managerNote}</td></tr>` : ""}
        </table>
        <div class="sig">
          <div>Requester Signature</div>
          <div>Logistics Manager</div>
          <div>Authorised By</div>
        </div>
        <div class="footer">Campus Management & Resource System (CRMS) · IUC · Generated ${new Date().toLocaleString()}</div>
      </body></html>`;
    const w = window.open("", "_blank");
    if (!w) return toast.error("Allow popups to print the form");
    w.document.write(html);
    w.document.close();
    w.focus();
    w.print();
  };

  const queue = canManage ? allRequests : myRequests;
  const pending = queue.filter(r => r.status === "pending");

  return (
    <div className="grid gap-5 xl:grid-cols-[1.1fr_1.4fr]">
      {canRequest && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2"><Send className="h-4 w-4 text-primary" /> Bus Trip Request Form</CardTitle>
            <p className="text-xs text-muted-foreground">Fill in the details — the logistics manager will review and confirm. You can export a PDF copy once submitted.</p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid gap-1.5">
                <Label>Reason / Purpose of trip</Label>
                <Textarea rows={3} value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} placeholder="e.g. Engineering faculty field trip to IRGM — 45 students, academic requirement for GEO-401" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label>Travel date</Label><Input type="date" value={form.travelDate} onChange={e => setForm({ ...form, travelDate: e.target.value })} /></div>
                <div className="grid gap-1.5"><Label>Departure time</Label><Input type="time" value={form.departureTime} onChange={e => setForm({ ...form, departureTime: e.target.value })} /></div>
              </div>
              <div className="grid gap-1.5">
                <Label>Destination</Label>
                <Input value={form.destination} onChange={e => setForm({ ...form, destination: e.target.value })} placeholder="e.g. IRGM Research Centre, Obili, Yaoundé" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label>Number of buses needed</Label><Input type="number" min={1} max={10} value={form.numberOfBuses} onChange={e => setForm({ ...form, numberOfBuses: Number(e.target.value) })} /></div>
                <div className="grid gap-1.5"><Label>Estimated riders (optional)</Label><Input type="number" min={1} value={form.estimatedRiders} onChange={e => setForm({ ...form, estimatedRiders: e.target.value })} /></div>
              </div>
              <div className="grid gap-1.5">
                <Label>Additional notes (optional)</Label>
                <Input value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Special equipment, wheelchair access, etc." />
              </div>
              <Button type="submit" className="w-full gap-1.5" disabled={createRequest.isPending}>
                {createRequest.isPending ? <><Loader2 className="h-4 w-4 animate-spin" /> Submitting…</> : <><Send className="h-4 w-4" /> Submit trip request</>}
              </Button>
              {submitted && (
                <Button type="button" variant="outline" className="w-full gap-1.5" onClick={() => printRequest(submitted)}>
                  <Download className="h-4 w-4" /> Export as PDF / Print
                </Button>
              )}
            </form>
          </CardContent>
        </Card>
      )}

      <Card className={!canRequest ? "xl:col-span-2" : ""}>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            {canManage ? `Trip Request Queue${pending.length ? ` · ${pending.length} pending` : ""}` : "My requests"}
          </CardTitle>
          <p className="text-xs text-muted-foreground">{queue.length} total request(s)</p>
        </CardHeader>
        <CardContent className="p-0">
          {queue.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-8">No requests yet.</p>
          ) : (
          <ul className="divide-y divide-border">
            {queue.map(r => (
              <li key={r._id} className="px-5 py-4 space-y-2">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div>
                    <p className="text-sm font-semibold">{r.destination}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(r.travelDate).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} · {r.departureTime} · {r.numberOfBuses} bus{r.numberOfBuses > 1 ? "es" : ""}
                      {r.estimatedRiders ? ` · ~${r.estimatedRiders} riders` : ""}
                    </p>
                    {canManage && <p className="text-xs text-muted-foreground mt-0.5">{r.requester.name} · {r.requester.role.replace("_", " ")}</p>}
                    <p className="text-sm mt-1 text-muted-foreground italic">"{r.reason}"</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className={
                      r.status === "approved" ? "border-success/40 text-success" :
                      r.status === "rejected" ? "border-destructive/40 text-destructive" :
                      "border-warning/40 text-warning"
                    }>{r.status}</Badge>
                    <Button size="sm" variant="ghost" onClick={() => printRequest(r)} title="Export as PDF">
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                {canManage && r.status === "pending" && (
                  <div className="flex items-center gap-2">
                    <Input className="h-8 text-xs flex-1" placeholder="Manager note (optional)"
                      value={managerNote[r._id] ?? ""} onChange={e => setManagerNote(p => ({ ...p, [r._id]: e.target.value }))} />
                    <Button size="sm" className="gap-1 text-success bg-success/15 hover:bg-success/25 border border-success/30" disabled={reviewRequest.isPending} onClick={() => review(r._id, "approved")}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                    </Button>
                    <Button size="sm" variant="outline" className="gap-1 text-destructive hover:text-destructive" disabled={reviewRequest.isPending} onClick={() => review(r._id, "rejected")}>
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </Button>
                  </div>
                )}
                {r.managerNote && (
                  <p className="text-xs text-muted-foreground border-l-2 border-border pl-2">Manager: "{r.managerNote}"</p>
                )}
              </li>
            ))}
          </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
