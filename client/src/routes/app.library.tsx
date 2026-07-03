import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useRole, can } from "@/lib/role-context";
import { useResources, useCreateResource, useDeleteResource, type Resource } from "@/lib/api/resources";
import { useBookings, useCreateBooking, useApproveBooking, useCheckOutBooking, useReturnBooking } from "@/lib/api/bookings";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { BookOpen, Search, Plus, Trash2, BookMarked, Library as LibraryIcon, Hash, Layers, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/app/library")({
  head: () => ({ meta: [{ title: "Library Catalog — CRMS" }] }),
  component: LibraryPage,
});

const CATEGORIES = ["Academic Report", "Textbook", "Novel", "Reference"];
const LEVELS = ["L1", "L2", "L3", "M1", "M2", "PhD", "General"];

function dueDateISO(days: number) {
  const d = new Date(); d.setDate(d.getDate() + days);
  return d.toISOString();
}

function LibraryPage() {
  const { user } = useRole();
  if (!can(user?.role, "nav:library")) return <Navigate to="/app/dashboard" />;
  if (!user) return null;

  const canManage = can(user.role, "action:manageLibrary");
  const canBorrow = can(user.role, "action:borrowBook");
  // canManage roles (library_manager) hold real backend approve + checkout
  // permissions on the bookings module too, so when *they* borrow, we can
  // run create → approve → checkout in one go for a true one-click "issue".
  // Students/faculty only hold create + (self-)checkout — their request
  // lands as "pending" until a manager approves it, matching the real
  // approval workflow. Admin can view this page but holds neither
  // action:manageLibrary nor action:borrowBook by design (read-only across
  // manager domains) — see the comment above ROLE_PERMISSIONS.
  const canSelfIssue = canManage;

  const { data: books = [], isLoading: loadingBooks, isError: booksError } = useResources({ type: "book" });
  const { data: bookings = [], isLoading: loadingLoans } = useBookings(canManage ? { resourceType: "book" } : {});
  const loans = canManage ? bookings : bookings.filter(b => b.resource?.type === "book");

  const createResource = useCreateResource();
  const deleteResource = useDeleteResource();
  const createBooking = useCreateBooking();
  const approveBooking = useApproveBooking();
  const checkOutBooking = useCheckOutBooking();
  const returnBooking = useReturnBooking();

  // Filters
  const [q, setQ] = useState("");
  const [field, setField] = useState<"all" | "title" | "author" | "isbn" | "speciality" | "level">("all");
  const [category, setCategory] = useState<string>("all");
  const [level, setLevel] = useState<string>("all");

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return books.filter(b => {
      if (category !== "all" && b.category !== category) return false;
      if (level !== "all" && b.level !== level) return false;
      if (!needle) return true;
      const haystacks: Record<typeof field, string> = {
        all: `${b.name} ${b.author ?? ""} ${b.isbn ?? ""} ${b.speciality ?? ""} ${b.level ?? ""} ${b.category ?? ""}`,
        title: b.name, author: b.author ?? "", isbn: b.isbn ?? "",
        speciality: b.speciality ?? "", level: b.level ?? "",
      };
      return haystacks[field].toLowerCase().includes(needle);
    });
  }, [books, q, field, category, level]);

  const metrics = useMemo(() => {
    const total = books.reduce((a, b) => a + b.totalCopies, 0);
    const available = books.reduce((a, b) => a + b.availableCopies, 0);
    const onLoan = total - available;
    const reports = books.filter(b => b.category === "Academic Report").length;
    return { total, available, onLoan, reports, titles: books.length };
  }, [books]);

  // Add book
  const [open, setOpen] = useState(false);
  const empty = { name: "", author: "", isbn: "", category: "Textbook", speciality: "", level: "L1", totalCopies: 1 };
  const [form, setForm] = useState(empty);

  const addBook = () => {
    if (!form.name || !form.author || !form.isbn) return toast.error("Title, author and ISBN are required");
    createResource.mutate(
      { ...form, type: "book", location: "Central Library", quantity: form.totalCopies },
      {
        onSuccess: () => { toast.success(`"${form.name}" added to catalog`); setForm(empty); setOpen(false); },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't add book"),
      }
    );
  };

  const borrow = (b: Resource) => {
    if (b.availableCopies < 1) return toast.error("No copies available");
    createBooking.mutate(
      { resource: b._id, dueDate: dueDateISO(14), purpose: `Library checkout — ${b.name}` },
      {
        onSuccess: (booking) => {
          if (canSelfIssue) {
            approveBooking.mutate({ id: booking._id, status: "approved" }, {
              onSuccess: () => checkOutBooking.mutate({ id: booking._id }, {
                onSuccess: () => toast.success(`Issued "${b.name}" · due ${new Date(booking.dueDate!).toLocaleDateString()}`),
                onError: (e) => toast.error(e instanceof Error ? e.message : "Checkout failed"),
              }),
            });
          } else {
            toast.success(`Request submitted for "${b.name}"`, { description: "Awaiting library manager approval." });
          }
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't borrow this book"),
      }
    );
  };

  const approve = (id: string) => approveBooking.mutate({ id, status: "approved" }, {
    onSuccess: () => toast.success("Request approved"),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't approve"),
  });
  const issue = (id: string) => checkOutBooking.mutate({ id }, {
    onSuccess: () => toast.success("Checked out to borrower"),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Checkout failed"),
  });
  const checkin = (id: string) => returnBooking.mutate({ id }, {
    onSuccess: () => toast.success("Check-in recorded"),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't check in"),
  });

  return (
    <>
      <AppHeader title="Library Catalog" subtitle={canManage ? "Books · academic reports · novels — circulation & inventory" : "Search books, reports and novels — borrow with one click"} />
      <div className="px-5 lg:px-8 py-6 space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Metric icon={LibraryIcon} label="Titles in catalog"   value={`${metrics.titles}`} />
          <Metric icon={BookOpen}    label="Copies available"    value={`${metrics.available} / ${metrics.total}`} />
          <Metric icon={BookMarked}  label="Copies on loan"      value={`${metrics.onLoan}`} />
          <Metric icon={Hash}        label="Academic reports"    value={`${metrics.reports}`} />
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2"><Search className="h-4 w-4 text-primary" /> Catalog search</CardTitle>
              <p className="text-xs text-muted-foreground">Filter by title, author, ISBN, speciality or class level</p>
            </div>
            {canManage && (
              <Dialog open={open} onOpenChange={setOpen}>
                <DialogTrigger asChild><Button size="sm"><Plus className="h-3.5 w-3.5 mr-1" /> Add title</Button></DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Add catalog entry</DialogTitle></DialogHeader>
                  <div className="grid grid-cols-2 gap-3 py-2">
                    <Field label="Title" wide><Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></Field>
                    <Field label="Author"><Input value={form.author} onChange={e => setForm(f => ({ ...f, author: e.target.value }))} /></Field>
                    <Field label="ISBN / Ref"><Input value={form.isbn} onChange={e => setForm(f => ({ ...f, isbn: e.target.value }))} /></Field>
                    <Field label="Category">
                      <Select value={form.category} onValueChange={v => setForm(f => ({ ...f, category: v }))}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                      </Select>
                    </Field>
                    <Field label="Level">
                      <Select value={form.level} onValueChange={v => setForm(f => ({ ...f, level: v }))}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{LEVELS.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
                      </Select>
                    </Field>
                    <Field label="Speciality"><Input value={form.speciality} onChange={e => setForm(f => ({ ...f, speciality: e.target.value }))} /></Field>
                    <Field label="Total copies"><Input type="number" min={1} value={form.totalCopies} onChange={e => setForm(f => ({ ...f, totalCopies: Number(e.target.value) }))} /></Field>
                  </div>
                  <DialogFooter><Button onClick={addBook} disabled={createResource.isPending}>Add to catalog</Button></DialogFooter>
                </DialogContent>
              </Dialog>
            )}
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 mb-4">
              <div className="relative sm:col-span-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input value={q} onChange={e => setQ(e.target.value)} className="pl-9" placeholder="Search…" />
              </div>
              <Select value={field} onValueChange={(v) => setField(v as typeof field)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All fields</SelectItem>
                  <SelectItem value="title">Title</SelectItem>
                  <SelectItem value="author">Author</SelectItem>
                  <SelectItem value="isbn">ISBN / Ref</SelectItem>
                  <SelectItem value="speciality">Speciality</SelectItem>
                  <SelectItem value="level">Class / Level</SelectItem>
                </SelectContent>
              </Select>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={level} onValueChange={setLevel}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All levels</SelectItem>
                  {LEVELS.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {loadingBooks ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading catalog…</div>
            ) : booksError ? (
              <p className="text-center text-sm text-destructive py-10">Couldn't load the catalog.</p>
            ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead><TableHead>Author</TableHead>
                  <TableHead>ISBN / Ref</TableHead><TableHead>Category</TableHead>
                  <TableHead>Speciality · Level</TableHead><TableHead className="text-right">Avail</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 && (
                  <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-6">No catalog entries match.</TableCell></TableRow>
                )}
                {filtered.map(b => (
                  <TableRow key={b._id}>
                    <TableCell className="font-medium max-w-[260px] truncate" title={b.name}>{b.name}</TableCell>
                    <TableCell className="text-xs">{b.author}</TableCell>
                    <TableCell className="font-mono text-[11px]">{b.isbn}</TableCell>
                    <TableCell><Badge variant="outline" className="text-[10px]">{b.category}</Badge></TableCell>
                    <TableCell className="text-xs"><Layers className="inline h-3 w-3 mr-1 text-muted-foreground" />{b.speciality} · <span className="font-mono">{b.level}</span></TableCell>
                    <TableCell className="text-right tabular-nums">
                      <span className={b.availableCopies === 0 ? "text-destructive" : b.availableCopies < 2 ? "text-warning" : "text-success"}>{b.availableCopies}</span> / {b.totalCopies}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex gap-1">
                        <Button size="sm" variant="outline" disabled={!canBorrow || b.availableCopies < 1 || createBooking.isPending} onClick={() => borrow(b)}>Borrow</Button>
                        {canManage && (
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive"
                            onClick={() => deleteResource.mutate(b._id, {
                              onSuccess: () => toast.success("Entry removed"),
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
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{canManage ? "Checkout list · borrowed articles" : "My checkouts"}</CardTitle>
            <p className="text-xs text-muted-foreground">{canManage ? "Every book, report or novel currently out flows through this list" : "Books currently issued to your account"}</p>
          </CardHeader>
          <CardContent>
            {loadingLoans ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
            ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  {canManage && <TableHead>Borrower</TableHead>}
                  <TableHead>Status</TableHead><TableHead>Due</TableHead><TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loans.map(l => {
                  const overdue = l.status === "overdue" || (l.status === "checked_out" && l.dueDate && new Date(l.dueDate) < new Date());
                  return (
                    <TableRow key={l._id}>
                      <TableCell className="font-medium">{l.resource?.name ?? "—"}</TableCell>
                      {canManage && <TableCell><p className="text-sm">{l.user?.name}</p><p className="text-[10px] text-muted-foreground">{l.user?.email}</p></TableCell>}
                      <TableCell>
                        <Badge variant="outline" className={
                          overdue ? "border-destructive/40 text-destructive" :
                          l.status === "pending" ? "border-warning/40 text-warning" :
                          ["approved","checked_out"].includes(l.status) ? "border-success/40 text-success" : ""
                        }>{overdue ? "Overdue" : l.status.replace("_", " ")}</Badge>
                      </TableCell>
                      <TableCell className="text-xs">{l.dueDate ? new Date(l.dueDate).toLocaleDateString() : "—"}</TableCell>
                      <TableCell className="text-right">
                        {canManage && l.status === "pending" && (
                          <Button size="sm" variant="outline" onClick={() => approve(l._id)} disabled={approveBooking.isPending}>Approve</Button>
                        )}
                        {canManage && l.status === "approved" && (
                          <Button size="sm" variant="outline" onClick={() => issue(l._id)} disabled={checkOutBooking.isPending}>Issue</Button>
                        )}
                        {(l.status === "checked_out" || l.status === "overdue") && (
                          <Button size="sm" variant="outline" onClick={() => checkin(l._id)} disabled={returnBooking.isPending}>Check in</Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {loans.length === 0 && <TableRow><TableCell colSpan={canManage ? 5 : 4} className="text-center text-muted-foreground py-6">No active loans.</TableCell></TableRow>}
              </TableBody>
            </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Metric({ icon: Icon, label, value }: { icon: typeof BookOpen; label: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-4 flex items-center gap-3">
        <div className="h-10 w-10 rounded-lg bg-primary/15 ring-1 ring-primary/30 flex items-center justify-center"><Icon className="h-4.5 w-4.5 text-primary" /></div>
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
          <p className="text-lg font-semibold leading-tight">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={`grid gap-1.5 ${wide ? "col-span-2" : ""}`}>
      <Label>{label}</Label>{children}
    </div>
  );
}
