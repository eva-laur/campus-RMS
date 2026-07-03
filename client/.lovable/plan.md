This is a large multi-area change. I'll deliver it in one pass, grouped by area. Items in **bold** are new files; the rest are edits.

## 1. RBAC & Auth changes
- `src/lib/role-context.tsx`
  - Registration only creates `student` accounts. Remove faculty/manager/admin from the public register form.
  - Admin (seeded) can assign roles via User Management (new screen).
  - Login routes each user to their role-specific dashboard.
  - Admin permissions become **view-only** across manager domains (no mutating actions). Keep `nav:*` flags, drop `action:*` flags for non-admin domains.
  - Add permissions: `nav:courseProgress`, `nav:announcements`, `nav:cancellations`, `nav:drivers`, `action:assignRole`, `action:manageUsers`, `action:editConfig`, `nav:libCheckout`, `nav:itCheckout`.
  - Each manager's audit log is scoped to their domain (filter by module).

## 2. Layout / global
- `src/components/AppSidebar.tsx` — make sidebar **fixed** (always visible) with mobile drawer (Sheet) trigger in header so it's reachable on small screens. Use `position: fixed` desktop, `Sheet` mobile.
- `src/components/AppHeader.tsx` — add a **dark-mode toggle** (writes `class="dark"` on `<html>`, persists in `localStorage`).
- `src/styles.css` — ensure `.dark` token block exists (it already does in shadcn defaults; confirm/extend).

## 3. Faculty
- **`src/lib/academic-data.ts`** — shared roster fixture keyed by `{course, classGroup}` so logbook, course-progress, cancellations, announcements all use the same source.
- `src/routes/app.logbook.tsx`
  - Class + Course selector → roster derived from the pair.
  - Attendance toggle drives an **attendance score per student** starting at 20, −2 absent, −1 late. Show column next to CA marks.
- **`src/routes/app.course-progress.tsx`** — Faculty creates syllabus items; checks off "covered" per session. Students (enrolled) and Admin see read-only progress.
- **`src/routes/app.announcements.tsx`** — Faculty composes announcement targeted to (course, class). Students in that class see it; Admin sees all.
- **`src/routes/app.cancellations.tsx`** — Faculty cancels a class for a date + time slot. Cancellation propagates to schedule (visible to concerned students + admin notifications).
- Persistence: `localStorage`-backed stores (no backend changes).

## 4. Library Manager
- `src/routes/app.library.tsx` — add a **Checkout** tab listing currently borrowed items (book, borrower, due date, return action). All borrows flow through this list.

## 5. Bus Manager
- `src/routes/app.bus.tsx`
  - Add **Drivers** tab: list of drivers, today's assigned bus, fuel consumption, departure/arrival times, odometer-before / odometer-after.
  - Remove all monetary fields (fuel **price**, costs) from Faculty/Student-facing bus views.

## 6. IT Equipment Manager
- `src/routes/app.it-equipment.tsx`
  - Inventory rows show **Product ID** and **Quantity** columns.
  - Add a **Checkout** tab (mirrors Library) for borrowed equipment.
  - Dashboard tile / chart: **Recharts Pie** of equipment usage by category.

## 7. Admin
- Remove `Checkout Desk` from admin sidebar; route remains but only Library/IT managers see it.
- **`src/routes/app.users.tsx`** — User Management: list all registered users, change role (student / faculty / library_manager / logistics_manager / it_equipment_manager / lab_halls_manager / administrator), delete, create.
- **`src/routes/app.config.tsx`** — System Configuration: max booking durations per resource type, notification templates (text inputs), persisted to `localStorage`.
- Admin's existing dashboard tiles stay but action buttons inside other managers' views are hidden by `can()`.

## 8. Reports
- `src/routes/app.reports.tsx` — wire the **Download Report** dropdown: CSV (Blob download), JSON, and a print-to-PDF route through `window.print()`. Excel = CSV with `.xls` (documented).

## 9. Audit log
- `src/routes/app.audit.tsx` — when active role is a resource manager, filter the stream to that manager's module only. Admin sees everything.

## Out of scope (call out if you want them)
- Real-time push notifications (we'll surface alerts via toasts + an in-app inbox panel).
- Server persistence — everything stays client-side `localStorage` to match current architecture.
- Email/SMS for cancellation alerts.

Confirm and I'll build it.