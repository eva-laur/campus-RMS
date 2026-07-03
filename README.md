# Campus MRS — merged app

This combines two previously separate projects into one working app:

- **`server/`** — the Express 5 + Mongoose (MongoDB) backend (`Campus_MRS`). JWT auth, a
  plugin-style module system, 12 feature modules (users, resources, bookings, courses,
  course-progress, attendance, results, reports, logbooks, notifications, bus, audit).
- **`client/`** — the React 19 + TanStack Start frontend (`campus-harmony-60`), originally a
  Lovable-built prototype running entirely on fake `localStorage` data with no backend at all.

They're now wired together: the frontend calls the real backend over a REST API instead of
faking everything client-side.

## ⚠️ Do this first: rotate your credentials

`server/.env` (inside the zip you uploaded) had a **live MongoDB Atlas password and a weak
JWT secret committed in plain text**, with no `.gitignore` protecting it. I added a
`.gitignore` and a sanitized `.env.example` going forward, but the *original* credentials were
already exposed in the file you uploaded — rotate the Atlas password and generate a new
`JWT_SECRET` before this touches anything you care about. Never commit `server/.env`.

## Quick start

```bash
npm run install:all          # installs both server/ and client/
cp server/.env.example server/.env   # then fill in your real MONGO_URI + a fresh JWT_SECRET
cp client/.env.example client/.env   # default already points at http://localhost:5000/api

npm run seed:permissions     # seeds the role→permission matrix (run once)
npm run seed:demo            # seeds one demo account per role, password "demo" (run once)
npm run seed:data            # seeds realistic books/equipment/labs/buses + booking history
                              # for the demo accounts ONLY — any account you register fresh
                              # starts with zero bookings/loans/reservations (run once)

npm run dev                  # runs server (:5000) and client together
```

Then open the client (TanStack Start's dev server prints its own URL — usually
`http://localhost:3000`) and log in with any of the seeded demo emails (see
`server/scripts/seedDemoUsers.js`) and password `demo`, or register a new (student) account.

## What I reconciled between the two codebases

The two projects were built somewhat independently and didn't quite line up:

1. **Role mismatch (the big one).** The backend only had 4 roles, with one generic
   `resource_manager`. The frontend has 7, with 4 *distinct* manager roles
   (`library_manager`, `logistics_manager`, `it_manager`, `lab_manager`). I extended the
   backend's `User`/`Permission` models and every `resource_manager` check
   (`server/shared/constants/roles.js`, `seedPermissions.js`, `bookings.controller.js`,
   `bus.controller.js`, `resources.service.js`) to match the frontend's real roles, and added
   server-side scoping so e.g. a `library_manager` can only create/edit `book`-type resources,
   not equipment or labs (`resources.controller.js`).
2. **Public registration trusted a client-supplied `role`** — meaning anyone could have
   registered as `"admin"` by just adding `role: "admin"` to the request body. Fixed: public
   registration is hardcoded to `student` server-side; promoting someone to staff now only
   happens via the admin-only `PUT /api/users/:id` route (wired into `app.users.tsx`).
3. **Missing `matricule` field.** The frontend's UI (login/register page, admin user table)
   expects a student-ID-style `matricule` field that didn't exist on the backend `User` model.
   Added it, with the same auto-generation format the frontend used to fake.
4. **CORS was hardcoded** to `http://localhost:5173`. Made it configurable via
   `CORS_ORIGINS` in `.env`, defaulting to both `5173` and `3000` for dev.
5. **Three real access-control / privacy bugs**, found while wiring pages — each one is the
   same class of mistake: a list endpoint that didn't filter by the caller, so any role with
   `:view` on that module could see *everyone's* data, not just their own:
   - `GET /api/bookings` only scoped **students**, so faculty saw every booking platform-wide.
   - `GET /api/results` had no scoping at all — any student could see every other student's
     grades.
   - `GET /api/attendance` — same issue, full present/absent rosters for every course visible
     to any student.
   All three are fixed the same way: student → only their own; faculty → only their own
   courses/bookings; admin/managers → unrestricted (see `bookings.controller.js`,
   `results.controller.js`, `attendance.controller.js`).
6. **Faculty couldn't actually post the announcements the frontend was designed for** —
   `notifications:send` was admin-only, and even then the bulk-send endpoint trusted a raw
   client-supplied list of recipient IDs (meaning anyone with that permission could message
   arbitrary users, not just their own class). Fixed: faculty now have `notifications:send`,
   and `POST /api/notifications/bulk` accepts a `courseId` instead of `recipientIds` for the
   course-announcement case — recipients are derived server-side from that course's real
   enrollment, and a non-admin caller is rejected unless they're actually that course's
   lecturer (`notifications.controller.js`).
7. **No way to see a shared resource's busy slots without seeing everyone's bookings.**
   `GET /api/bookings` is correctly scoped to "my own" for student/faculty (see #5) — but the
   Schedule page's availability calendar legitimately needs *everyone* to see when a room/lab
   is busy. Added a narrow, privacy-preserving endpoint,
   `GET /bookings/resource/:id/availability`, that returns only start/end times + status,
   never who booked it or why.
8. **No way for a manager to check an item out *to* someone else.** `createBookingService`
   always booked for the authenticated caller — there was no checkout-desk path. Added an
   `onBehalfOf` field to `POST /bookings` (staff-only, validated server-side) and a narrow
   `GET /api/users/lookup/:matricule` endpoint (its own `users:lookup` permission — library/
   IT/lab managers get it, not the broader admin-only `users:view`).

## What's fully wired (real backend, no mock data)

Every page in the app now runs on real data except `app.config.tsx` (no matching backend
module — it's client-only settings). In rough order of when each was wired:

- **Auth** — login, registration (always creates a `student`), session restore from a stored
  JWT on reload, sign-out (new menu in the header — there wasn't one before).
- **Dev role switcher** (top bar, dev builds only) — now does a *real* login against a seeded
  demo account per role, instead of mutating fake local state.
- **`app.users.tsx`** — admin console: lists real accounts, role changes and deletes hit the
  real `/api/users/:id` endpoints.
- **`app.bookings.tsx`** — "My Bookings" reads real bookings, cancel button hits the real
  cancel endpoint.
- **`app.assets.tsx`** — "My Borrowed Assets" derives active loans / return history from the
  same real bookings data, filtered to book/equipment resources.
- **`app.library.tsx`** / **`app.it-equipment.tsx`** — full catalogs, real borrow/request →
  approve → issue → check-in flows. A manager borrowing for themselves gets a true one-click
  issue (they hold approve + checkout rights); a student/faculty self-service request lands
  as pending, awaiting manager approval — that's the real permission model, not a shortcut.
- **`app.announcements.tsx`** — faculty post real announcements to a course's real enrolled
  students; the inbox reads real notifications.
- **`app.course-progress.tsx`** — real syllabus per course, toggle covered/not-covered and add
  lessons hit the real API.
- **`app.results.tsx`** — real, properly-scoped grades with their actual per-assessment
  breakdown (the real schema doesn't split into a fixed "CA + Exam" shape, so this shows the
  real assessment list instead of forcing data into a structure it doesn't have).
- **`app.logbook.tsx`** — the faculty half turned out to actually be a live attendance-marking
  tool, wired to the real `Attendance` module (real roster from course enrollment, real
  present/absent/late records). The student half shows real attendance % and real grades.
- **`app.reports.tsx`** — manager-only dashboards built from a real date-bucketed aggregation
  over real bookings or bus reservations, not a random-number generator. Sparse on a fresh
  install — that's real data, not a bug.
- **`app.bus.tsx`** — full fleet/route/reservation/fuel-log CRUD, real seat maps from a real
  seat-availability endpoint, real reservation booking & cancellation. Two simplifications
  worth knowing: "Maintenance" only has a single status+note field on the backend (no
  itemized cost/history log, so that tab is simpler than the original mock); "Drivers" has no
  separate roster entity, that tab is derived from real fuel-log submissions grouped by
  driver name instead.
- **`app.schedule.tsx`** — the availability matrix is now built from real bookings on real
  lab/hall resources for the actual current week, with real conflict detection and a real
  booking request on submit (see reconciliation #7 above for how this works without leaking
  other people's booking details).
- **`app.checkout.tsx`** — real matricule lookup, real on-behalf-of booking → approve →
  checkout in one motion (see reconciliation #8).
- **`app.conflicts.tsx`** — scans real pending bookings for genuinely overlapping requests on
  the same resource (the backend already blocks new bookings from overlapping an *approved*
  one, so a real conflict is always 2+ still-pending requests for the same slot) and resolves
  them with the real `override` endpoint, rejecting the losing requests alongside it.
- **`app.cancellations.tsx`** — turned out not to need a new "class session" entity at all: a
  cancellation is just a course announcement with a distinct notification type, reusing the
  exact same enrollment-derived broadcast as Announcements.
- **`app.audit.tsx`** — admin/manager-only audit trail viewer, reading real `AuditLog`
  entries from `GET /api/audit` (every mutating request gets logged automatically by
  `auditLogger` middleware — this was already wired up, just never surfaced anywhere). One
  scoping caveat: `AuditLog.module` records the API module touched ("resources", "bookings"),
  not a resource *type*, so library/IT/lab managers can't be scoped any finer than
  "resources + bookings" together — `logistics_manager` is the clean case since `bus` is its
  own module (see `MANAGER_AUDIT_SCOPE` in `role-context.tsx`).

New shared pieces these all sit on:
- `client/src/lib/api/client.ts` — fetch wrapper (+ `apiFetchForm` for the one multipart
  endpoint, fuel-log attachments), token storage, error shape.
- `client/src/lib/api/`: `auth.ts`, `users.ts`, `bookings.ts`, `resources.ts`, `courses.ts`,
  `results.ts`, `courseProgress.ts`, `logbooks.ts`, `attendance.ts`, `notifications.ts`,
  `bus.ts`, `audit.ts` — one module per backend module, each with React Query hooks.
- `server/scripts/seedDemoData.js` (`npm run seed:data`) — seeds realistic books, IT
  equipment, labs/halls, a bus fleet + routes + reservations + fuel log, a course with real
  enrollment, attendance, a result, course progress, and a logbook. **All of it is attached
  only to the 7 demo accounts.** A freshly registered account always starts with zero
  bookings, zero loans, zero grades, zero history of any kind.

## What's still not wired

- **`app.config.tsx`** — no matching backend module; this is presumably client-only settings,
  nothing to wire it to.
- The real `Logbook` module (course outline, session log, assignments with submissions,
  deadlines — distinct from the `Attendance` module that now powers the Logbook *page*) is
  fully built on the backend and has a ready frontend module
  (`client/src/lib/api/logbooks.ts`), but there's no page surfacing it yet — the existing
  "Logbook" page turned out to be attendance-marking, not this. Building a page for it would
  be new UI, not a data-wiring task.

A couple of backend-only loose ends worth knowing about, not blocking anything:
- `server/shared/constants/resourceTypes.js` defines a `RESOURCE_TYPES` enum including
  `"classroom"` that the `Resource` model's actual `type` enum doesn't include — looks like
  leftover scaffolding from before the model settled on `equipment/lab/book/general`.
- `server/modules/academic-records/` has a model but no routes — it's not registered in
  `PluginRegistry`, so it's currently dead code, not a live endpoint.
- `server/config/modules.js` lists per-module on/off flags that `core/App.js` doesn't actually
  read (it mounts every plugin in `PluginRegistry` unconditionally) — harmless, just unused.
