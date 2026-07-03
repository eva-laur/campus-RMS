import { useState } from "react";
import { useRole, ROLES, ROLE_META, type Role } from "@/lib/role-context";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SelectGroup, SelectLabel } from "@/components/ui/select";
import { Terminal, Loader2 } from "lucide-react";
import { toast } from "sonner";

export function RoleSimulator() {
  const { user, setRole } = useRole();
  const [switching, setSwitching] = useState(false);
  if (!user || !import.meta.env.DEV) return null;

  const onSwitch = async (r: Role) => {
    if (r === user.role) return;
    setSwitching(true);
    const res = await setRole(r);
    setSwitching(false);
    if (!res.ok) toast.error(res.error);
  };

  return (
    <div className="no-print sticky top-0 z-50 w-full border-b border-primary/40 bg-sidebar/95 backdrop-blur">
      <div className="mx-auto max-w-[1600px] flex items-center justify-between gap-3 px-4 sm:px-6 py-2 text-xs">
        <div className="flex items-center gap-2 text-foreground/90">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-primary/20 ring-1 ring-primary/50">
            <Terminal className="h-3 w-3 text-primary" />
          </span>
          <span className="font-semibold uppercase tracking-[0.18em] text-[10px] text-primary">CRMS DEV AUDIT PANEL</span>
          <span className="hidden md:inline text-foreground/60">— switch any role via a real demo-account login</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline text-foreground/60 text-[10px] uppercase tracking-wider">Active role</span>
          {switching && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />}
          <Select value={user.role} onValueChange={(v) => onSwitch(v as Role)} disabled={switching}>
            <SelectTrigger className="h-7 w-[230px] bg-background/70 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel className="text-[10px] uppercase tracking-wider">End users</SelectLabel>
                {(["student","faculty"] as Role[]).map(r => (
                  <SelectItem key={r} value={r}>{ROLE_META[r].emoji} {ROLE_META[r].label}</SelectItem>
                ))}
              </SelectGroup>
              <SelectGroup>
                <SelectLabel className="text-[10px] uppercase tracking-wider">Resource managers</SelectLabel>
                {(["library_manager","logistics_manager","it_manager","lab_manager"] as Role[]).map(r => (
                  <SelectItem key={r} value={r}>{ROLE_META[r].emoji} {ROLE_META[r].label}</SelectItem>
                ))}
              </SelectGroup>
              <SelectGroup>
                <SelectLabel className="text-[10px] uppercase tracking-wider">System</SelectLabel>
                <SelectItem value="admin">{ROLE_META.admin.emoji} {ROLE_META.admin.label}</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}
