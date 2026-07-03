import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useState } from "react";
import { useRole, can, CHECKOUT_RESOURCE_TYPE } from "@/lib/role-context";
import { useResources } from "@/lib/api/resources";
import { useBookings, useCreateBooking, useApproveBooking, useCheckOutBooking } from "@/lib/api/bookings";
import { useLookupBorrower, type BorrowerLookup } from "@/lib/api/users";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, PackageCheck, UserCheck, Search, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/app/checkout")({
  head: () => ({ meta: [{ title: "Asset Checkout Desk — CRMS" }] }),
  component: CheckoutPage,
});

const CONDITIONS = ["Excellent Condition", "Minor Wear", "Damaged / Faulty"] as const;

function CheckoutPage() {
  const { user } = useRole();
  if (!can(user?.role, "action:checkoutAsset")) return <Navigate to="/app/dashboard" />;
  if (!user) return null;

  // library_manager checks out books/reports/novels/references (type "book"
  // covers all of those — see CATEGORIES in app.library.tsx); it_manager
  // checks out type "equipment". Previously this was hardcoded to
  // "equipment" regardless of who was logged in, so a library manager's
  // checkout desk showed IT hardware instead of library stock.
  const resourceType = CHECKOUT_RESOURCE_TYPE[user.role] ?? "equipment";
  const isLibrary = resourceType === "book";

  const { data: assets = [], isLoading: loadingAssets } = useResources({ type: resourceType });
  const { data: bookings = [] } = useBookings({ resourceType });
  const activeCheckouts = bookings.filter(b => b.status === "checked_out" || b.status === "overdue");

  const lookup = useLookupBorrower();
  const createBooking = useCreateBooking();
  const approveBooking = useApproveBooking();
  const checkOutBooking = useCheckOutBooking();

  const [matricule, setMatricule] = useState("");
  const [verified, setVerified] = useState<BorrowerLookup | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [assetId, setAssetId] = useState("");
  const [due, setDue] = useState("");
  const [condition, setCondition] = useState<typeof CONDITIONS[number] | "">("");
  const [submitting, setSubmitting] = useState(false);

  const runLookup = () => {
    const m = matricule.trim();
    if (!m) return;
    setVerified(null); setNotFound(false);
    lookup.mutate(m, {
      onSuccess: (res) => setVerified(res),
      onError: () => setNotFound(true),
    });
  };

  const canSubmit = !!verified && !!assetId && !!due && !!condition && !submitting;
  const selectedAsset = assets.find(a => a._id === assetId);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !verified || !selectedAsset) return;
    setSubmitting(true);
    createBooking.mutate(
      { resource: selectedAsset._id, dueDate: new Date(due).toISOString(), purpose: "Checkout desk handoff", onBehalfOf: verified._id },
      {
        onSuccess: (booking) => {
          approveBooking.mutate({ id: booking._id, status: "approved" }, {
            onSuccess: () => checkOutBooking.mutate({ id: booking._id, condition }, {
              onSuccess: () => {
                toast.success(`Checked out · ${selectedAsset.name}`, { description: `${verified.name} · due ${due}` });
                setMatricule(""); setVerified(null); setNotFound(false); setAssetId(""); setDue(""); setCondition("");
                setSubmitting(false);
              },
              onError: (e) => { toast.error(e instanceof Error ? e.message : "Checkout failed"); setSubmitting(false); },
            }),
            onError: (e) => { toast.error(e instanceof Error ? e.message : "Approval failed"); setSubmitting(false); },
          });
        },
        onError: (e) => { toast.error(e instanceof Error ? e.message : "Couldn't start checkout"); setSubmitting(false); },
      }
    );
  };

  return (
    <>
      <AppHeader title={isLibrary ? "Library Checkout Desk" : "Asset Checkout Desk"} subtitle={isLibrary ? "Check out books, reports, novels & references with a verified borrower record" : "Manage real-world item handoffs with verified borrower records"} />
      <div className="px-3 sm:px-5 lg:px-8 py-6 grid grid-cols-1 xl:grid-cols-[1.2fr_1fr] gap-5">
        <Card className="bg-card/60 backdrop-blur">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2"><PackageCheck className="h-4 w-4 text-primary"/> New checkout</CardTitle>
            <p className="text-xs text-muted-foreground">Verify borrower → select asset → log condition</p>
          </CardHeader>
          <CardContent>
            <form className="space-y-5" onSubmit={submit}>
              <div className="space-y-1.5">
                <Label htmlFor="mat">Borrower matricule</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input id="mat" value={matricule}
                    onChange={e => { setMatricule(e.target.value); setVerified(null); setNotFound(false); }}
                    onBlur={runLookup}
                    onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); runLookup(); } }}
                    placeholder="IUC-2024-STU-0421" className="pl-9 font-mono text-sm bg-input/40" />
                </div>
                <p className="text-[11px] text-muted-foreground">Type a real matricule and press Enter or tab away to look it up.</p>
              </div>

              {lookup.isPending ? (
                <div className="rounded-xl border border-border bg-background/40 p-4 flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Looking up borrower…
                </div>
              ) : verified ? (
                <div className="rounded-xl border border-success/40 bg-success/10 p-4 flex items-center gap-3">
                  <div className="h-11 w-11 rounded-full bg-primary/20 ring-1 ring-primary/40 flex items-center justify-center text-sm font-semibold">
                    {verified.name.split(" ").map(p => p[0]).slice(0, 2).join("")}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium truncate">{verified.name}</p>
                      <Badge variant="outline" className="border-success/40 text-success text-[10px] gap-1"><UserCheck className="h-3 w-3"/> Record Verified</Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate">{verified.email} · {verified.matricule} · {verified.role}</p>
                  </div>
                </div>
              ) : notFound && (
                <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs">
                  No record found for "{matricule}" — verify the matricule or escalate to registry.
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Asset</Label>
                  <Select value={assetId} onValueChange={setAssetId}>
                    <SelectTrigger><SelectValue placeholder={loadingAssets ? "Loading…" : isLibrary ? "Select title" : "Select item"} /></SelectTrigger>
                    <SelectContent>{assets.map(a => <SelectItem key={a._id} value={a._id}>{a.assetTag ? `${a.assetTag} · ${a.name}` : isLibrary ? `${a.name}${a.author ? ` — ${a.author}` : ""}` : a.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="due">Expected return</Label>
                  <Input id="due" type="date" value={due} onChange={e => setDue(e.target.value)} className="bg-input/40" />
                </div>
              </div>

              <div>
                <Label className="mb-2 block">Initial item state</Label>
                <div className="grid grid-cols-3 gap-2">
                  {CONDITIONS.map(c => {
                    const active = condition === c;
                    const tone = c === "Excellent Condition" ? "success" : c === "Minor Wear" ? "warning" : "destructive";
                    return (
                      <button type="button" key={c} onClick={() => setCondition(c)}
                        className={cn("text-xs text-left p-3 rounded-xl border transition-all",
                          active
                            ? tone === "success" ? "border-success/60 bg-success/15 ring-1 ring-success/40"
                              : tone === "warning" ? "border-warning/60 bg-warning/15 ring-1 ring-warning/40"
                              : "border-destructive/60 bg-destructive/15 ring-1 ring-destructive/40"
                            : "border-border bg-background/40 hover:bg-accent/40")}>
                        <div className="flex items-center gap-1.5 font-medium">{active && <CheckCircle2 className="h-3.5 w-3.5" />}{c}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={!canSubmit}>
                {submitting ? "Processing…" : "Confirm checkout"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="bg-card/60 backdrop-blur">
          <CardHeader>
            <CardTitle className="text-base">Active checkouts</CardTitle>
            <p className="text-xs text-muted-foreground">{activeCheckouts.length} asset(s) currently in circulation</p>
          </CardHeader>
          <CardContent className="pt-0">
            <ul className="divide-y divide-border">
              {activeCheckouts.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">Nothing checked out right now.</li>}
              {activeCheckouts.map(b => {
                const overdue = b.status === "overdue";
                return (
                  <li key={b._id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{b.resource?.name ?? "—"}</p>
                      <p className="text-[11px] text-muted-foreground">{b.user?.name} · {b.checkoutCondition ?? "—"}</p>
                    </div>
                    <Badge variant={overdue ? "destructive" : "secondary"} className={!overdue ? "border-success/30 text-success" : ""}>
                      {overdue ? "Overdue" : b.dueDate ? `Due ${new Date(b.dueDate).toLocaleDateString()}` : "—"}
                    </Badge>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
