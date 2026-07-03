import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { loginRequest, registerRequest, logoutRequest, fetchProfile } from "./api/auth";
import { getToken, setToken, ApiError } from "./api/client";

/* =========================================================================
   Single source of truth — Roles & Permissions
   ========================================================================= */

export const ROLES = [
  "student",
  "faculty",
  "library_manager",
  "logistics_manager",
  "it_manager",
  "lab_manager",
  "admin",
] as const;
export type Role = (typeof ROLES)[number];

export const MANAGER_ROLES: Role[] = ["library_manager", "logistics_manager", "it_manager", "lab_manager"];
export const isManager = (r: Role | undefined | null) => !!r && MANAGER_ROLES.includes(r);

export const ROLE_META: Record<Role, { label: string; emoji: string; tagline: string; short: string }> = {
  student:           { label: "Student",                  short: "Student",    emoji: "🎓",  tagline: "Bookings, results & logbook" },
  faculty:           { label: "Faculty",                  short: "Faculty",    emoji: "🧑‍🏫", tagline: "Teaching schedule & gradebook" },
  library_manager:   { label: "Library Manager",          short: "Library",    emoji: "📚",  tagline: "Catalog, checkout & circulation" },
  logistics_manager: { label: "Logistics / Bus Manager",  short: "Logistics",  emoji: "🚌",  tagline: "Fleet, drivers, fuel & mileage" },
  it_manager:        { label: "IT Equipment Manager",     short: "IT Equip",   emoji: "💻",  tagline: "Hardware inventory & checkouts" },
  lab_manager:       { label: "Lab Halls Manager",        short: "Labs",       emoji: "🧪",  tagline: "Lab occupancy & layouts" },
  admin:             { label: "Administrator",            short: "Admin",      emoji: "🛡️", tagline: "Users, roles & system control" },
};

/** Map each manager role to the audit module they own. */
// Real backend AuditLog.module values are the API module name ("resources",
// "bookings", "bus", ...), not a resource sub-type — so library/IT/lab
// managers can't be scoped any finer than "resources" + "bookings" together
// (the audit entry doesn't record which resource *type* was touched).
// logistics_manager is the one clean case, since bus is its own module.
// Mirrors server/shared/constants/roles.js ROLE_RESOURCE_TYPE — which
// `resources.type` each checkout-capable manager role is scoped to. Used by
// the Checkout Desk so a library_manager sees books/reports/novels, not IT
// equipment, and vice versa.
export const CHECKOUT_RESOURCE_TYPE: Partial<Record<Role, "book" | "equipment">> = {
  library_manager: "book",
  it_manager: "equipment",
};

export const MANAGER_AUDIT_SCOPE: Partial<Record<Role, string[]>> = {
  library_manager:   ["resources", "bookings"],
  logistics_manager: ["bus"],
  it_manager:        ["resources", "bookings"],
  lab_manager:       ["resources", "bookings"],
};

export const PERMISSIONS = [
  // Navigation surfaces
  "nav:dashboard",
  "nav:schedule",
  "nav:bookings",
  "nav:assets",
  "nav:results",
  "nav:logbook",
  "nav:checkout",
  "nav:conflicts",
  "nav:maintenance",
  "nav:reports",
  "nav:bus",
  "nav:library",
  "nav:itequipment",
  "nav:users",
  "nav:audit",
  "nav:config",
  "nav:courseProgress",
  "nav:announcements",
  "nav:cancellations",
  // Actions
  "action:bookResource",
  "action:editResource",
  "action:logAttendance",
  "action:editMarks",
  "action:resolveConflict",
  "action:overrideConflict",
  "action:checkoutAsset",
  "action:manageUsers",
  "action:editConfig",
  "action:viewAuditFeed",
  "action:exportReport",
  "action:manageBus",
  "action:requestBus",
  "action:manageLibrary",
  "action:borrowBook",
  "action:manageIT",
  "action:requestIT",
  "action:postAnnouncement",
  "action:cancelClass",
  "action:editSyllabus",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/* Domain-strict permission map. Admin is **view-only** across manager
   domains: gets `nav:*` (so it can read every dashboard) but no `action:*`
   for resources another manager owns. Admin's mutating powers are limited
   to users, roles, config and audit. */

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  student: [
    "nav:dashboard", "nav:schedule", "nav:bookings", "nav:assets",
    "nav:results", "nav:logbook",
    "nav:bus", "nav:library", "nav:itequipment",
    "nav:courseProgress", "nav:announcements",
    "action:borrowBook", "action:requestIT",
  ],
  faculty: [
    "nav:dashboard", "nav:schedule", "nav:bookings", "nav:logbook",
    "nav:bus", "nav:library", "nav:itequipment",
    "nav:courseProgress", "nav:announcements", "nav:cancellations",
    "action:bookResource", "action:logAttendance", "action:editMarks",
    "action:requestBus", "action:borrowBook", "action:requestIT",
    "action:postAnnouncement", "action:cancelClass", "action:editSyllabus",
  ],
  library_manager: [
    "nav:dashboard", "nav:library", "nav:checkout", "nav:reports", "nav:audit",
    "action:manageLibrary", "action:borrowBook", "action:checkoutAsset", "action:exportReport",
  ],
  logistics_manager: [
    "nav:dashboard", "nav:bus", "nav:reports", "nav:audit",
    "action:manageBus", "action:exportReport",
  ],
  it_manager: [
    "nav:dashboard", "nav:itequipment", "nav:checkout", "nav:reports", "nav:audit",
    "action:manageIT", "action:checkoutAsset", "action:exportReport",
  ],
  lab_manager: [
    "nav:dashboard", "nav:schedule", "nav:conflicts", "nav:reports", "nav:audit",
    "action:bookResource", "action:editResource",
    "action:resolveConflict", "action:exportReport",
  ],
  admin: [
    // Read across every domain
    "nav:dashboard", "nav:schedule", "nav:bookings",
    "nav:conflicts", "nav:maintenance", "nav:reports",
    "nav:bus", "nav:library", "nav:itequipment",
    "nav:courseProgress", "nav:announcements", "nav:cancellations",
    // System control
    "nav:users", "nav:audit", "nav:config",
    "action:manageUsers", "action:editConfig", "action:viewAuditFeed", "action:exportReport",
  ],
};

export function can(role: Role | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function canAny(role: Role | undefined | null, perms: Permission[]): boolean {
  return perms.some(p => can(role, p));
}

/* =========================================================================
   Session — real auth backed by the Express/Mongo backend.
   (Previously this whole section was mock auth backed by localStorage —
   `readAccounts`/`writeAccounts`/a hardcoded DEFAULT_USERS map. It's now
   replaced with real calls to /api/users/* — see src/lib/api/auth.ts —
   while keeping the exact same Ctx shape so every consuming page below
   (AppHeader, AppSidebar, all `app.*.tsx` routes) needed zero changes.)
   ========================================================================= */

export interface SessionUser {
  id: string;
  name: string;
  matricule: string | null;
  email: string;
  role: Role;
}

/** One seeded demo account per role, password "demo" — created on the
 *  backend by `npm run seed:demo` (server/scripts/seedDemoUsers.js). Used by
 *  the dev-only RoleSimulator to do a *real* login as each role, and
 *  referenced in the login page's "Demo:" hint. */
export const DEMO_EMAILS: Record<Role, string> = {
  student:           "amira.kone@iuc.edu",
  faculty:           "s.etoa@iuc.edu",
  library_manager:   "m.owono@iuc.edu",
  logistics_manager: "p.diallo@iuc.edu",
  it_manager:        "e.nkomo@iuc.edu",
  lab_manager:       "s.mballa@iuc.edu",
  admin:             "j.mbarga@iuc.edu",
};
export const DEMO_PASSWORD = "demo";

interface Ctx {
  user: SessionUser | null;
  /** True while the session is being restored from a stored token on first load. */
  loading: boolean;
  /** Dev-only convenience: real login as the seeded demo account for a role. */
  setRole: (r: Role) => Promise<{ ok: true } | { ok: false; error: string }>;
  loginWithCredentials: (email: string, password: string) => Promise<{ ok: true; role: Role } | { ok: false; error: string }>;
  /** Public registration: always creates a `student` account (enforced server-side too). */
  register: (input: { name: string; email: string; password: string; matricule?: string }) => Promise<{ ok: true } | { ok: false; error: string }>;
  logout: () => Promise<void>;
  can: (p: Permission) => boolean;
}

const RoleContext = createContext<Ctx | null>(null);

function toSessionUser(res: { _id: string; name: string; email: string; role: Role; matricule: string | null }): SessionUser {
  return { id: res._id, name: res.name, email: res.email, role: res.role, matricule: res.matricule };
}

export function RoleProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  // On first mount, if a token is already stored (from a previous session),
  // validate it against the backend and restore the user — rather than
  // trusting a locally-cached user object, which could be stale or tampered.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = getToken();
      if (!token) { setLoading(false); return; }
      try {
        const profile = await fetchProfile();
        if (!cancelled) setUser(toSessionUser(profile));
      } catch {
        setToken(null); // token expired/invalid — clear it
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const loginWithCredentials: Ctx["loginWithCredentials"] = async (email, password) => {
    try {
      const res = await loginRequest(email.trim().toLowerCase(), password);
      setToken(res.token);
      setUser(toSessionUser(res));
      return { ok: true, role: res.role };
    } catch (err) {
      return { ok: false, error: err instanceof ApiError ? err.message : "Invalid email or password." };
    }
  };

  const register: Ctx["register"] = async (input) => {
    const email = input.email.trim().toLowerCase();
    if (!email || !/\S+@\S+\.\S+/.test(email)) return { ok: false, error: "Enter a valid email." };
    if (!input.password || input.password.length < 6) return { ok: false, error: "Password must be at least 6 characters." };
    if (!input.name.trim()) return { ok: false, error: "Full name required." };
    try {
      const res = await registerRequest({ ...input, email, name: input.name.trim() });
      setToken(res.token);
      setUser(toSessionUser(res));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof ApiError ? err.message : "Registration failed." };
    }
  };

  /** Dev-only role switcher (see RoleSimulator) — a *real* login as the
   *  seeded demo account for that role, not a client-side state mutation. */
  const setRole: Ctx["setRole"] = async (r) => {
    const result = await loginWithCredentials(DEMO_EMAILS[r], DEMO_PASSWORD);
    return result.ok ? { ok: true } : { ok: false, error: result.error };
  };

  const logout: Ctx["logout"] = async () => {
    try { await logoutRequest(); } catch { /* best-effort — clear locally regardless */ }
    setToken(null);
    setUser(null);
  };

  return (
    <RoleContext.Provider
      value={{
        user,
        loading,
        setRole,
        loginWithCredentials,
        register,
        logout,
        can: (p) => can(user?.role, p),
      }}
    >
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error("useRole must be used inside RoleProvider");
  return ctx;
}
