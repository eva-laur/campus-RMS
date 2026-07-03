import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useState } from "react";
import { useRole, ROLES, ROLE_META, type Role } from "@/lib/role-context";
import { useUsers, useUpdateUserRole, useDeleteUser } from "@/lib/api/users";
import { AppHeader } from "@/components/AppHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Users, Trash2, Search, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/app/users")({
  head: () => ({ meta: [{ title: "User Management — CRMS" }] }),
  component: UsersPage,
});

function UsersPage() {
  const { can } = useRole();
  if (!can("action:manageUsers")) return <Navigate to="/app/dashboard" />;

  const { data: accounts = [], isLoading, isError } = useUsers();
  const updateRole = useUpdateUserRole();
  const deleteUser = useDeleteUser();

  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState<Role | "all">("all");

  const filtered = accounts.filter(a => {
    if (roleFilter !== "all" && a.role !== roleFilter) return false;
    if (!q.trim()) return true;
    const n = q.trim().toLowerCase();
    return `${a.name} ${a.email} ${a.matricule ?? ""}`.toLowerCase().includes(n);
  });

  const counts = ROLES.reduce<Record<Role, number>>((acc, r) => { acc[r] = accounts.filter(a => a.role === r).length; return acc; }, {} as Record<Role, number>);

  const changeRole = (id: string, role: Role) => {
    updateRole.mutate({ id, role }, {
      onSuccess: () => toast.success(`Role updated → ${ROLE_META[role].label}`),
      onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to update role"),
    });
  };
  const remove = (id: string) => {
    deleteUser.mutate(id, {
      onSuccess: () => toast.success("Account deleted"),
      onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to delete account"),
    });
  };

  return (
    <>
      <AppHeader title="User Management" subtitle="Assign roles, manage faculty & resource managers, decommission accounts" />
      <div className="px-3 sm:px-5 lg:px-8 py-6 space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
          {ROLES.map(r => (
            <Card key={r}>
              <CardContent className="p-3">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{ROLE_META[r].short}</p>
                <p className="text-xl font-semibold mt-1">{counts[r] ?? 0}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center gap-3 sm:justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2"><Users className="h-4 w-4 text-primary" /> Registered users</CardTitle>
              <p className="text-xs text-muted-foreground">All accounts on the platform · admin-only console</p>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input value={q} onChange={e => setQ(e.target.value)} className="pl-9" placeholder="Search name, email or matricule…" />
              </div>
              <Select value={roleFilter} onValueChange={v => setRoleFilter(v as Role | "all")}>
                <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All roles</SelectItem>
                  {ROLES.map(r => <SelectItem key={r} value={r}>{ROLE_META[r].label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            {isLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading users…
              </div>
            ) : isError ? (
              <p className="text-center text-sm text-destructive py-10">Couldn't load users. Is the backend running?</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Matricule</TableHead>
                    <TableHead>Role</TableHead><TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">No accounts match.</TableCell></TableRow>}
                  {filtered.map(a => (
                    <TableRow key={a._id}>
                      <TableCell className="font-medium">{a.name}</TableCell>
                      <TableCell className="text-xs font-mono">{a.email}</TableCell>
                      <TableCell className="text-xs font-mono text-muted-foreground">{a.matricule ?? "—"}</TableCell>
                      <TableCell>
                        <Select value={a.role} onValueChange={v => changeRole(a._id, v as Role)} disabled={updateRole.isPending}>
                          <SelectTrigger className="h-8 w-52 text-xs">
                            <Badge variant="outline" className="border-primary/40 text-primary">{ROLE_META[a.role].label}</Badge>
                          </SelectTrigger>
                          <SelectContent>
                            {ROLES.map(r => <SelectItem key={r} value={r}>{ROLE_META[r].label}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="icon" variant="ghost" className="text-destructive h-7 w-7" onClick={() => remove(a._id)} disabled={deleteUser.isPending}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
