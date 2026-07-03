import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useRole, can } from "@/lib/role-context";
import { useResources, useCreateResource, useDeleteResource, type Resource } from "@/lib/api/resources";
import { useBookings, useCreateBooking, useApproveBooking, useCheckOutBooking, useReturnBooking, type Booking } from "@/lib/api/bookings";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Laptop, Search, Plus, Trash2, Camera, Mic, Wrench, PackageCheck, Loader2, Cable,
} from "lucide-react";
import { toast } from "sonner";
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from "recharts";

export const Route = createFileRoute("/app/it-equipment")({
  head: () => ({ meta: [{ title: "IT Equipment — CRMS" }] }),
  component: ITPage,
});

const CATEGORIES = ["Projector", "Camera", "Laptop", "Microphone", "Display", "Tablet", "Headset", "Cabling"];
const CONDITIONS = ["Excellent", "Good", "Worn", "Faulty"] as const;
const CAT_COLOR: Record<string, string> = {
  Projector: "oklch(0.62 0.16 155)", Camera: "oklch(0.82 0.16 88)", Laptop: "oklch(0.55 0.14 200)",
  Microphone: "oklch(0.68 0.18 30)", Display: "oklch(0.62 0.17 280)", Tablet: "oklch(0.72 0.14 160)",
  Headset: "oklch(0.55 0.10 100)", Cabling: "oklch(0.50 0.05 240)",
};

function dueDateISO(days: number) { const d = new Date(); d.setDate(d.getDate() + days); return d.toISOString(); }

// Equipment doesn't track per-unit availability counts on the backend (only
// books do, via totalCopies/availableCopies) — so, same as the original
// design, a resource's display status is a single derived flag: maintenance
// > checked out (if any active booking exists) > available.
function deriveStatus(resource: Resource, bookings: Booking[]): "available" | "checked_out" | "maintenance" {
  if (resource.status === "under_maintenance") return "maintenance";
  const active = bookings.some(b => b.resource?._id === resource._id && ["checked_out", "overdue"].includes(b.status));
  return active ? "checked_out" : "available";
}

function ITPage() {
  const { user } = useRole();
  if (!can(user?.role, "nav:itequipment")) return <Navigate to="/app/dashboard" />;
  if (!user) return null;

  const canManage = can(user.role, "action:manageIT");
  const canRequest = can(user.role, "action:requestIT");

  const { data: items = [], isLoading: loadingItems } = useResources({ type: "equipment" });
  const { data: allBookings = [], isLoading: loadingBookings } = useBookings(canManage ? { resourceType: "equipment" } : {});
  const bookings = canManage ? allBookings : allBookings.filter(b => b.resource?.type === "equipment");

  const createResource = useCreateResource();
  const deleteResource = useDeleteResource();
  const createBooking = useCreateBooking();
  const approveBooking = useApproveBooking();
  const checkOutBooking = useCheckOutBooking();
  const returnBooking = useReturnBooking();

  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");

  const withStatus = useMemo(() => items.map(it => ({ it, status: deriveStatus(it, bookings) })), [items, bookings]);

  const filtered = useMemo(() => withStatus.filter(({ it, status: s }) => {
    if (cat !== "all" && it.category !== cat) return false;
    if (status !== "all" && s !== status) return false;
    const needle = q.trim().toLowerCase();
    if (!needle) return true;
    return `${it.assetTag} ${it.name} ${it.brand} ${it.category} ${it.location}`.toLowerCase().includes(needle);
  }), [withStatus, q, cat, status]);

  const requests = bookings.filter(b => b.status === "pending");
  const checkouts = bookings.filter(b => ["approved", "checked_out", "overdue"].includes(b.status));
  const myRequests = requests.filter(r => r.user._id === user.id);
  const myCheckouts = checkouts.filter(c => c.user._id === user.id);

  const metrics = useMemo(() => ({
    total: items.reduce((a, i) => a + i.quantity, 0),
    available: withStatus.filter(({ status: s }) => s === "available").length,
    out: checkouts.length,
    mx: withStatus.filter(({ status: s }) => s === "maintenance").length,
    pending: requests.length,
  }), [items, withStatus, checkouts, requests]);

  const usageData = useMemo(() => {
    const acc: Record<string, number> = {};
    for (const c of checkouts) {
      const it = items.find(i => i._id === c.resource?._id);
      if (!it) continue;
      acc[it.category ?? "Other"] = (acc[it.category ?? "Other"] ?? 0) + 1;
    }
    if (Object.keys(acc).length === 0) {
      for (const it of items) acc[it.category ?? "Other"] = (acc[it.category ?? "Other"] ?? 0) + 1;
    }
    return Object.entries(acc).map(([name, value]) => ({ name, value }));
  }, [items, checkouts]);

  const empty = { name: "", assetTag: "", category: "Projector", brand: "", condition: "Excellent" as typeof CONDITIONS[number], location: "", quantity: 1 };
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const addItem = () => {
    if (!form.assetTag || !form.name) return toast.error("Asset tag and name required");
    createResource.mutate({ ...form, type: "equipment" }, {
      onSuccess: () => { toast.success(`${form.assetTag} added (${form.quantity} unit${form.quantity > 1 ? "s" : ""})`); setForm(empty); setOpen(false); },
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't add item"),
    });
  };

  const requestItem = (it: Resource) => {
    createBooking.mutate({ resource: it._id, dueDate: dueDateISO(7), purpose: "Equipment request" }, {
      onSuccess: () => toast.success(`Request submitted for ${it.assetTag ?? it.name}`),
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't submit request"),
    });
  };

  const decide = (r: Booking, decision: "approved" | "rejected") => {
    approveBooking.mutate({ id: r._id, status: decision }, {
      onSuccess: () => {
        if (decision === "approved") checkOutBooking.mutate({ id: r._id }, {
          onSuccess: () => toast.success(`Request approved & issued`),
          onError: (e) => toast.error(e instanceof Error ? e.message : "Issue failed"),
        });
        else toast.success(`Request rejected`);
      },
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't update request"),
    });
  };

  const checkin = (c: Booking) => returnBooking.mutate({ id: c._id }, {
    onSuccess: () => toast.success(`Returned · ${c.resource?.name}`),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't check in"),
  });

  return (
    <>
      <AppHeader title="IT Equipment Inventory" subtitle={canManage ? "Projectors · cameras · laptops · mics · displays — issue & track" : "Browse available equipment and submit a request"} />
      <div className="px-3 sm:px-5 lg:px-8 py-6 space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <Metric icon={Laptop}  label="Units tracked"    value={`${metrics.total}`} />
          <Metric icon={Cable}   label="Available"        value={`${metrics.available}`} tone="success" />
          <Metric icon={Camera}  label="Active checkouts" value={`${metrics.out}`}    tone="primary" />
          <Metric icon={Wrench}  label="In maintenance"   value={`${metrics.mx}`}     tone="warning" />
          <Metric icon={Mic}     label="Pending requests" value={`${metrics.pending}`} tone="warning" />
        </div>

        {canManage && usageData.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Equipment usage by category</CardTitle>
              <p className="text-xs text-muted-foreground">Share of current checkouts / utilization across hardware types</p>
            </CardHeader>
            <CardContent>
              <div className="h-72">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={usageData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={95} paddingAngle={3}>
                      {usageData.map(d => <Cell key={d.name} fill={CAT_COLOR[d.name] ?? "oklch(0.55 0.05 160)"} stroke="none" />)}
                    </Pie>
                    <Tooltip />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        )}

        <Tabs defaultValue="inventory">
          <TabsList>
            <TabsTrigger value="inventory">Inventory</TabsTrigger>
            <TabsTrigger value="checkout">{canManage ? "Checkout desk" : "My checkouts"}</TabsTrigger>
            <TabsTrigger value="requests">{canManage ? "Requests" : "My requests"}</TabsTrigger>
          </TabsList>

          <TabsContent value="inventory" className="space-y-3">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-3">
                <div>
                  <CardTitle className="text-base flex items-center gap-2"><Search className="h-4 w-4 text-primary" /> Inventory</CardTitle>
                  <p className="text-xs text-muted-foreground">Search across asset tag, name, brand, category and storage location</p>
                </div>
                {canManage && (
                  <Dialog open={open} onOpenChange={setOpen}>
                    <DialogTrigger asChild><Button size="sm" className="gap-1.5"><Plus className="h-3.5 w-3.5" /> Add item</Button></DialogTrigger>
                    <DialogContent className="sm:max-w-lg">
                      <DialogHeader><DialogTitle>Add an inventory item</DialogTitle></DialogHeader>
                      <div className="grid grid-cols-2 gap-3 py-2">
                        <Field label="Asset tag"><Input value={form.assetTag} onChange={e => setForm({ ...form, assetTag: e.target.value.toUpperCase() })} placeholder="PRJ-024" /></Field>
                        <Field label="Name"><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></Field>
                        <Field label="Brand"><Input value={form.brand} onChange={e => setForm({ ...form, brand: e.target.value })} /></Field>
                        <Field label="Category">
                          <Select value={form.category} onValueChange={v => setForm({ ...form, category: v })}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                          </Select>
                        </Field>
                        <Field label="Condition">
                          <Select value={form.condition} onValueChange={(v: typeof CONDITIONS[number]) => setForm({ ...form, condition: v })}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>{CONDITIONS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                          </Select>
                        </Field>
                        <Field label="Location"><Input value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} placeholder="AV Cage · A" /></Field>
                        <Field label="Quantity"><Input type="number" min={1} value={form.quantity} onChange={e => setForm({ ...form, quantity: Number(e.target.value) })} /></Field>
                      </div>
                      <DialogFooter><Button onClick={addItem} disabled={createResource.isPending}>Add to inventory</Button></DialogFooter>
                    </DialogContent>
                  </Dialog>
                )}
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-4">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input value={q} onChange={e => setQ(e.target.value)} className="pl-9" placeholder="Search…" />
                  </div>
                  <Select value={cat} onValueChange={setCat}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="all">All categories</SelectItem>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                  </Select>
                  <Select value={status} onValueChange={setStatus}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All statuses</SelectItem>
                      <SelectItem value="available">Available</SelectItem>
                      <SelectItem value="checked_out">Checked out</SelectItem>
                      <SelectItem value="maintenance">Maintenance</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="overflow-x-auto">
                  {loadingItems ? (
                    <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading inventory…</div>
                  ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Asset tag</TableHead><TableHead>Name</TableHead><TableHead>Brand</TableHead>
                        <TableHead>Category</TableHead><TableHead>Condition</TableHead><TableHead>Location</TableHead>
                        <TableHead className="text-right">Qty</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.length === 0 && <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground py-6">No items match.</TableCell></TableRow>}
                      {filtered.map(({ it, status: s }) => (
                        <TableRow key={it._id}>
                          <TableCell className="font-mono text-[11px]">{it.assetTag}</TableCell>
                          <TableCell className="font-medium">{it.name}</TableCell>
                          <TableCell className="text-xs">{it.brand}</TableCell>
                          <TableCell><Badge variant="outline" className="text-[10px]">{it.category}</Badge></TableCell>
                          <TableCell className="text-xs">{it.condition}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{it.location}</TableCell>
                          <TableCell className="text-right font-mono">{it.quantity}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className={
                              s === "available" ? "border-success/40 text-success" :
                              s === "maintenance" ? "border-warning/40 text-warning" : "border-primary/40 text-primary"
                            }>{s.replace("_", " ")}</Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex gap-1">
                              {canRequest && (
                                <Button size="sm" variant="outline" disabled={s !== "available" || createBooking.isPending} onClick={() => requestItem(it)}>Request</Button>
                              )}
                              {canManage && (
                                <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive"
                                  onClick={() => deleteResource.mutate(it._id, {
                                    onSuccess: () => toast.success("Item removed"),
                                    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't remove"),
                                  })}>
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="checkout">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2"><PackageCheck className="h-4 w-4 text-primary" /> {canManage ? "Active equipment checkouts" : "My equipment checkouts"}</CardTitle>
                <p className="text-xs text-muted-foreground">All borrowed IT assets flow through this desk.</p>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                {loadingBookings ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
                ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      {canManage && <TableHead>Borrower</TableHead>}
                      <TableHead>Status</TableHead><TableHead>Due</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(canManage ? checkouts : myCheckouts).map(c => {
                      const overdue = c.status === "overdue" || (c.dueDate && new Date(c.dueDate) < new Date());
                      return (
                        <TableRow key={c._id}>
                          <TableCell>{c.resource?.name ?? "—"}</TableCell>
                          {canManage && <TableCell><p className="text-sm">{c.user?.name}</p><p className="text-[10px] text-muted-foreground">{c.user?.email}</p></TableCell>}
                          <TableCell>
                            <Badge variant="outline" className={overdue ? "border-destructive/40 text-destructive" : "border-success/40 text-success"}>
                              {overdue ? "Overdue" : c.status.replace("_", " ")}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">{c.dueDate ? new Date(c.dueDate).toLocaleDateString() : "—"}</TableCell>
                          <TableCell className="text-right">
                            {canManage && c.status === "approved" && (
                              <Button size="sm" variant="outline" onClick={() => checkOutBooking.mutate({ id: c._id }, {
                                onSuccess: () => toast.success("Issued to borrower"),
                                onError: (e) => toast.error(e instanceof Error ? e.message : "Issue failed"),
                              })}>Issue</Button>
                            )}
                            {["checked_out", "overdue"].includes(c.status) && (
                              <Button size="sm" variant="outline" onClick={() => checkin(c)} disabled={returnBooking.isPending}>Check in</Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {(canManage ? checkouts : myCheckouts).length === 0 && <TableRow><TableCell colSpan={canManage ? 5 : 4} className="text-center text-muted-foreground py-6">No active checkouts.</TableCell></TableRow>}
                  </TableBody>
                </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="requests">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{canManage ? "Equipment requests" : "My requests"}</CardTitle>
                <p className="text-xs text-muted-foreground">{canManage ? "Approve or reject borrower requests; approval issues a checkout" : "Track the status of your submitted requests"}</p>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      {canManage && <TableHead>Requester</TableHead>}
                      <TableHead>Need by</TableHead><TableHead>Purpose</TableHead>
                      <TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(canManage ? requests : myRequests).map(r => (
                      <TableRow key={r._id}>
                        <TableCell>{r.resource?.name ?? "—"}</TableCell>
                        {canManage && <TableCell><p className="text-sm">{r.user?.name}</p><p className="text-[10px] text-muted-foreground">{r.user?.email}</p></TableCell>}
                        <TableCell className="font-mono text-xs">{r.dueDate ? new Date(r.dueDate).toLocaleDateString() : "—"}</TableCell>
                        <TableCell className="text-xs max-w-[260px] truncate" title={r.purpose}>{r.purpose}</TableCell>
                        <TableCell><Badge variant="outline" className="border-warning/40 text-warning">pending</Badge></TableCell>
                        <TableCell className="text-right">
                          {canManage && (
                            <div className="inline-flex gap-1">
                              <Button size="sm" disabled={approveBooking.isPending} onClick={() => decide(r, "approved")}>Approve</Button>
                              <Button size="sm" variant="outline" disabled={approveBooking.isPending} onClick={() => decide(r, "rejected")}>Reject</Button>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                    {(canManage ? requests : myRequests).length === 0 && <TableRow><TableCell colSpan={canManage ? 6 : 5} className="text-center text-muted-foreground py-6">No requests.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}

function Metric({ icon: Icon, label, value, tone }: { icon: typeof Laptop; label: string; value: string; tone?: "success" | "warning" | "primary" }) {
  return (
    <Card>
      <CardContent className="p-4 flex items-center gap-3">
        <div className="h-10 w-10 rounded-lg bg-primary/15 ring-1 ring-primary/30 flex items-center justify-center"><Icon className="h-4.5 w-4.5 text-primary" /></div>
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground truncate">{label}</p>
          <p className={`text-lg font-semibold leading-tight ${tone === "warning" ? "text-warning" : tone === "success" ? "text-success" : tone === "primary" ? "text-primary" : ""}`}>{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="grid gap-1.5"><Label>{label}</Label>{children}</div>;
}
