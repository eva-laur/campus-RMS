import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useRole, ROLE_META } from "@/lib/role-context";
import { Bell, Search, ChevronDown, Moon, Sun, Menu, LogOut } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AppSidebar } from "@/components/AppSidebar";

const NOTIFS = [
  { t: "Lab L-204 booking confirmed", s: "3 min ago", tone: "success" as const },
  { t: "Conflict: Amphi A vs. Defense Jury", s: "12 min ago", tone: "warning" as const },
  { t: "Projector PR-018 returned", s: "1 hr ago", tone: "default" as const },
  { t: "Maintenance window — 3D Printer", s: "Today, 18:00", tone: "default" as const },
];

function useDarkMode(): [boolean, () => void] {
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("crms-theme") === "dark";
  });
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle("dark", dark);
    try { window.localStorage.setItem("crms-theme", dark ? "dark" : "light"); } catch {}
  }, [dark]);
  return [dark, () => setDark(d => !d)];
}

export function AppHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  const { user, logout } = useRole();
  const navigate = useNavigate();
  const [dark, toggleDark] = useDarkMode();
  const [sheetOpen, setSheetOpen] = useState(false);
  if (!user) return null;

  const onLogout = async () => {
    await logout();
    navigate({ to: "/" });
  };

  return (
    <header className="sticky top-[36px] z-40 border-b border-border bg-background/85 backdrop-blur no-print">
      <div className="flex items-center justify-between gap-3 px-3 sm:px-5 lg:px-8 py-3">
        <div className="flex items-center gap-2 min-w-0">
          {/* mobile sidebar trigger */}
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetTrigger asChild>
              <button className="lg:hidden h-9 w-9 rounded-lg border border-border bg-card flex items-center justify-center shrink-0" aria-label="Open navigation">
                <Menu className="h-4 w-4" />
              </button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-64">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <AppSidebar onNavigate={() => setSheetOpen(false)} />
            </SheetContent>
          </Sheet>

          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl md:text-2xl font-semibold tracking-tight truncate">{title}</h1>
            {subtitle && <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5 truncate">{subtitle}</p>}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden xl:flex items-center gap-2 px-3 h-9 rounded-lg bg-input border border-border w-60">
            <Search className="h-3.5 w-3.5 text-muted-foreground" />
            <input placeholder="Search…"
              className="bg-transparent outline-none text-xs flex-1 placeholder:text-muted-foreground" />
            <kbd className="text-[10px] text-muted-foreground border border-border rounded px-1">⌘K</kbd>
          </div>

          <button
            onClick={toggleDark}
            aria-label="Toggle dark mode"
            className="h-9 w-9 rounded-lg border border-border bg-card hover:bg-accent flex items-center justify-center">
            {dark ? <Sun className="h-4 w-4 text-warning" /> : <Moon className="h-4 w-4" />}
          </button>

          <Popover>
            <PopoverTrigger asChild>
              <button className="relative h-9 w-9 rounded-lg border border-border bg-card hover:bg-accent flex items-center justify-center">
                <Bell className="h-4 w-4" />
                <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-destructive text-[10px] font-semibold text-destructive-foreground flex items-center justify-center">4</span>
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 p-0">
              <div className="px-4 py-3 border-b border-border">
                <p className="text-sm font-medium">Notifications</p>
                <p className="text-[11px] text-muted-foreground">Across the campus operations grid</p>
              </div>
              <ul className="divide-y divide-border max-h-80 overflow-auto">
                {NOTIFS.map((n, i) => (
                  <li key={i} className="px-4 py-3 hover:bg-accent/50 flex items-start gap-3">
                    <span className={`h-2 w-2 mt-1.5 rounded-full ${
                      n.tone === "success" ? "bg-success" : n.tone === "warning" ? "bg-warning" : "bg-muted-foreground"
                    }`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm leading-snug">{n.t}</p>
                      <p className="text-[11px] text-muted-foreground">{n.s}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </PopoverContent>
          </Popover>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="hidden sm:flex items-center gap-2 pl-2 border-l border-border hover:bg-accent/50 rounded-r-lg">
                <div className="h-8 w-8 rounded-full bg-primary/20 ring-1 ring-primary/40 flex items-center justify-center text-xs font-semibold">
                  {user.name.split(" ").map(p => p[0]).slice(0, 2).join("")}
                </div>
                <div className="hidden md:block leading-tight text-left">
                  <p className="text-xs font-medium truncate max-w-[140px]">{user.name}</p>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-medium">{ROLE_META[user.role].short}</Badge>
                  </div>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onLogout} className="text-destructive focus:text-destructive">
                <LogOut className="h-3.5 w-3.5 mr-2" /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
