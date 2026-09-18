# PROJECT_INFO — read this first

**Purpose of this file:** onboarding for an AI assistant (or a new developer) joining this
repository with no prior context. It says what the project is, what is done, what is left, and
the rules you must not break. Last updated **2026-09-11**.

---

## 1. What this project is

**Tebrazi by MicroMind** — a physician-first healthcare platform for private clinics in the MENA
region. Clinical documentation (voice/text → AI-generated SOAP notes), prescription management,
appointment booking, a patient health vault, and analytics.

```
TEBRAZI/
├── client/        React 18 + Vite PWA        ← the ONLY frontend. Talks to one backend at a time.
├── mobile/        mobile client
├── server/        Node + Express + Prisma + PostgreSQL   ← the ORIGINAL backend, in production
├── server-dotnet/ .NET 10 + EF Core + SQL Server         ← a PORT of server/, IN PROGRESS
└── scripts/
```

### The thing you most need to understand

`server-dotnet/` is **a port of `server/`, not a rewrite.** Both backends serve the same React
client. Switching between them is meant to be `VITE_API_URL` and nothing else.

**Therefore the JSON contract is fixed.** Every ported endpoint must return the same status code
and the same response body as the Node original — *including behaviour that looks like a bug.*
Several endpoints have quirks that ARE the contract because the client depends on them. JWTs are
interchangeable in both directions.

If you are asked to "improve" a ported endpoint's behaviour, stop and ask. Fidelity beats
correctness here.

---

## 2. Status at a glance

**128 of 339 endpoints done (~38%). 211 remaining** — of which 5 of Identity's are calls Node
itself 404s and cannot be ported without inventing behaviour (see `PORT-STATUS.md`, Tier-1
correction 2026-09-18).

The denominator is the **339 distinct endpoints the React client actually calls**, extracted into
`server-dotnet/docs/client-endpoints.txt`. The Node backend defines 386; the difference is routes
nothing in the client reaches. 339 is the number that decides whether the client can switch.

| Module | Client endpoints | Done | Status |
|---|---:|---:|---|
| Clinics — `/api/clinics` | 18 | **18** | ✅ complete |
| Visits — `/api/visits` | 20 | **20** | ✅ complete |
| Appointments — `/api/appointments` | 19 | **19** | ✅ complete |
| Prescriptions — `/api/prescriptions` | 14 | **14** | ✅ complete |
| Patients — `/api/patients` | 25 | **25** | ✅ complete — `dashboard.doctors[]` now unblocked but still unwired |
| Identity — `/api/auth` | 17 | **12** | 🟡 5 left, and those five (`change-password`, `profile`, 2FA ×3) do not exist in Node either — see Tier 1 |
| Manager | 52 | 0 | ⬜ not started |
| Connections — `/api/connections` | 21 | **21** | ✅ complete — 19 Node routes + 2 the client calls that Node never implemented |
| Womens health | 14 | 0 | ⬜ not started |
| CRM | 13 | 0 | ⬜ not started |
| Templates | 11 | 0 | ⬜ not started |
| Analytics | 11 | 0 | ⬜ not started |
| Telemedicine | 10 | 0 | ⬜ not started |
| Payments | 10 | 0 | ⬜ not started |
| Inventory | 10 | 0 | ⬜ not started |
| Organization | 9 | 0 | ⬜ not started |
| Newsfeed | 9 | 0 | ⬜ not started |
| Messages | 8 | 0 | ⬜ not started |
| Health vault | 8 | 0 | ⬜ not started |
| Reminders | 7 | 0 | ⬜ not started |
| Patient notes | 6 | 0 | ⬜ not started |
| Dashboards | 6 | 0 | ⬜ not started |
| Waiting room | 5 | 0 | ⬜ not started |
| Notifications | 4 | 0 | ⬜ not started |
| Clubs | 4 | 0 | ⬜ not started |
| AI | 4 | 0 | ⬜ not started |
| Clinical reference | 2 | 0 | ⬜ not started |
| Intake form | 1 | 0 | ⬜ not started |

Plus `/api/health`, the `/api` banner, and 4 non-client routes ported for file parity
(`POST /api/appointments/slots`, `GET|PUT /api/prescriptions/{id}`,
`GET /api/prescriptions/interaction-history`).

**`server-dotnet/docs/PORT-STATUS.md` is the authoritative scoreboard.** Update it when you land
work. This file is the orientation; that file is the record.

---

## 3. What is left, in the order worth doing it

### Tier 1 — finish what is half-done (13 endpoints)

**Patients is now complete.** The last three — `dashboard`, `health-summary`,
`medications/reconciled` — landed 2026-09-06 against the read ports Visits, Appointments and
Prescriptions publish, and have been smoke-tested live against SQL Server (all three answer 200
with real data). One known gap remains: `dashboard.doctors[]` and `stats.totalDoctors` project
`DoctorPatientConnection`, so both stay empty until **Connections** is ported.

**Identity landed 2026-09-18, with a correction.** Ten of the fifteen list entries are now
ported and live-verified: `GET /auth/invite/{token}`, `POST /auth/accept-invite`,
`POST /auth/check-phone`, `POST /auth/claim-account`, `POST /auth/request-otp`,
`POST /auth/forgot-password`, `GET /auth/reset-password/{token}`, `POST /auth/reset-password`,
`POST /auth/profile-picture`, `DELETE /auth/profile-picture` — plus the four the client never
calls (delete-account, the three sessions routes) and both export routes, all as parity extras
the Node router really has. Details and evidence: `PORT-STATUS.md`, "Identity landed
2026-09-18".

**The remaining five were a doc error in the other direction:** `PUT /auth/change-password`,
`PUT /auth/profile`, `POST /auth/enable-2fa`, `POST /auth/disable-2fa` and
`POST /auth/verify-2fa` have NO handler in `server/src/routes/auth.js` and NO schema support
(no two-factor columns in `schema.prisma`). Live production Node answers its global 404 for
all five, and this port's `MapFallback` answers the identical body. Porting them would mean
inventing behaviour the specification backend does not have — 2FA additionally needs schema
work, which is a product decision. They are not "5 endpoints left"; they are five client calls
Node never served.

`logout` and `me` are also routed but are NOT client-called, so they count as parity extras
rather than progress.

### Tier 2 — infrastructure that should come before more endpoints

1. **There is no test project anywhere in the solution.** For a port whose whole premise is
   byte-identical JSON, a contract-comparison suite that hits both backends and diffs the
   responses is the single highest-value thing missing. Writing 52 Manager endpoints without one
   is a bad trade.
2. ~~**DateTime wire format.**~~ **Done 2026-09-18.** `NodeDateTimeJsonConverter` in
   `APIs/Tebrazi.Common.Api/Serialization/`, registered at `Program.cs:55`, writes every
   `DateTime` as `.fffZ` the way `JSON.stringify` does; `HealthController` no longer hand-rolls
   `ToString("O")`. Verified against `node -e` output and live on `GET /api/health`. Detail and
   what was not checked: `PORT-STATUS.md`, open decisions, item 1.
3. **Most of the port has still never been exercised against a running database.** The three
   Patients overview endpoints have (see below), but the 53 Visits/Appointments/Prescriptions
   endpoints added on 2026-09-04 build and were contract-reviewed without a single request being
   sent to them.

**Running it locally.** `.claude/launch.json` defines both servers. The API is
`http://localhost:5008` (dev DB `Tebrazi_Dev` on local SQL Server, 35 tables, 7 migration
histories); the client is `http://localhost:5173` and reaches the .NET backend through
`client/.env` → `VITE_API_URL=http://localhost:5008/api`. Apply migrations per context with
`dotnet ef database update --context <X>DbContext --project Modules/<M>/Tebrazi.<M>.Persistence/... --startup-project APIs/Tebrazi.Api/...`
— there are seven, and the app does NOT auto-migrate on startup. Stop the API before rebuilding:
a running `dotnet run` locks the output DLLs.

**Screens that work end to end today:** Dashboard, Prescriptions, Health Profile, Family, Clinics,
Settings, Visit Inbox, Signup/Login — plus, since Connections landed on 2026-09-11, the ten screens
that were blocked on it (My Doctors, Connections, Waiting Room, Assistant Dashboard, Patient File,
Reminders, Telemedicine, Visits, Appointments, Physician Dashboard) no longer 404 on their
connections calls. Several still 404 on OTHER unported modules — `messages`, `notifications`,
`reminders`, `health-vault`, `templates`, `analytics` — so "unblocked" is not "finished".

**One loose end from Connections:** `IConnectionDirectory` is published, implemented and
registered, so `dashboard.doctors[]` and `stats.totalDoctors` CAN now be filled — but the Patients
dashboard handler has not been wired to it, so both are still empty. It is one handler change.
`stats.totalDoctors` must be `Distinct().Count()` over physician ids, not row count: a patient
connected to one doctor for self plus two children yields three rows.

### Tier 3 — the 226 not-started endpoints

Five of these modules already have **published ports with no-op implementations** — building them
wires up side effects the finished clinical endpoints currently skip:
**Waiting room, Payments, Patient notes, Reminders, Inventory.**

Largest first: Manager 52, Womens health 14, CRM 13, Templates 11, Analytics 11.

---

## 4. Rules you must not break

These were each learned the expensive way. Violating one silently breaks the client.

### 4.1 Read the Node handler before writing anything
Open `server/src/routes/<module>.js` at the exact lines and read the real handler end to end.
Match its status codes, its response keys, and **the ORDER of its error checks** — a 403 emitted
where Node emits 404 first is a real divergence.

### 4.2 The audits override the contracts
`server-dotnet/docs/port-contracts/` holds an extracted contract per endpoint
(`chunk-*.json`) plus corrections (`audit-*.json`). **The `audit-*.json` files override the
`chunk-*.json` files wherever they disagree.** audit-2 alone found 27 contract errors in
Appointments and judged the chunk files "not yet safe to port from" unaided. The Node source
outranks both.

### 4.3 Never put a blanket soft-delete query filter on Visits / Appointments / Prescriptions
The Patients module puts `HasQueryFilter(x => x.DeletedAt == null)` on its context. **Do not copy
that pattern to the three clinical modules.** Across all 4,146 lines of their Node route files,
`softDeleteFilter` is APPLIED exactly once — `GET /api/visits` (visits.js:89). (A grep
returns two hits in visits.js: the import at :15 and that one use.) `GET /api/visits/{id}`
is a bare `findUnique`, and appointments.js and prescriptions.js never filter on `deletedAt` at
all (the string does not occur in either file). A blanket filter would 404 records the Node
backend still serves and silently change the `_count` relation counts other modules read.
Filter per query, in the store method that needs it, with a comment saying why.
**This was built wrong once and corrected. Do not reintroduce it.**

### 4.4 `dotnet build` lies about warnings
`dotnet build Tebrazi.Backend.sln` reports **0 warnings**. That is an artifact — MSBuild skips
unchanged projects so their warnings are never re-emitted. The truth:

```bash
dotnet build Tebrazi.Backend.sln --no-incremental -v q --nologo
```

reports **216 warnings, 0 errors**. They are latent XML-doc warnings (CS1573 mostly) in files
written earlier. Always use `--no-incremental` before claiming a build is clean, and compare the
warning set before and after your change rather than assuming you caused it.

### 4.5 MVC binding traps that cost real client behaviour
- **`[FromBody] X?` does NOT make a body optional.** Nullability is not consulted and
  `AllowEmptyInputInBodyModelBinding` is not set, so a `Content-Length: 0` request answers
  `400 {"error":"Validation failed"}` where Express hands the handler `{}`. Use
  `[FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)]` wherever the handler has a body-less
  path.
- **Query parameters bind as `string?`, never `int?`/`DateTime?`.** The port reproduces
  JavaScript's coercion (`limit=0` → 20, `"50abc"` → 50, `?limit=0x10` hex). `int?` binding
  returns 400 for input Node accepts.
- **Multipart routes need a per-action `[RequestFormLimits(MultipartBodyLengthLimit = 30_000_000)]`.**
  The global 10 MB `FormOptions` limit otherwise refuses 10–25 MB audio inside `ReadFormAsync`,
  and the handler's own 25 MB gate becomes dead code.
- **`JsonElement` vs `JsonElement?` is load-bearing.** A nullable `JsonElement?` cannot tell an
  explicit `null` from an absent key (both bind to C# null). A non-nullable `JsonElement` gives
  `Undefined` vs `Null`. Handlers depend on the distinction; pick per field from what the Node
  handler actually distinguishes.
- **Declare literal routes before `{id}` routes**, and never introduce a `POST /{id}` or a
  `/{id}/{action}` catch-all — either swallows sibling literal routes.

### 4.6 No module injects another module's DbContext
Cross-module reads go through a published port in
`Kernel/Tebrazi.SharedKernel/Abstractions/`. That constraint is what keeps the module boundaries
real. Publish a new port rather than reaching across.

---

## 5. How `server-dotnet/` is laid out

.NET 10, C# `latest`, `Nullable` enabled. A modular monolith — one solution,
`Tebrazi.Backend.sln`.

```
server-dotnet/
├── APIs/
│   ├── Tebrazi.Api/           the host: Program.cs, Controllers/  (7 controllers, 103 routes)
│   └── Tebrazi.Common.Api/    BaseApiController, exception middleware, auth filters, Swagger
├── Kernel/
│   ├── Tebrazi.SharedKernel/       entities base, exceptions, mediation, pagination, PORTS
│   └── Tebrazi.Infrastructure.Shared/  BaseDbContext, Mediator, EF stores, Placeholders/
├── Modules/<Name>/            8 modules, four projects each:
│   ├── Tebrazi.<Name>.Domain          entities, enums, behaviour methods
│   ├── Tebrazi.<Name>.Application     UseCases/ (request records + handlers), ApiModels/Responses/
│   ├── Tebrazi.<Name>.Persistence     DbContext, EF configs, Stores/, Migrations/, Services/
│   └── Tebrazi.<Name>.Infrastructure  DI wiring (Add<Name>Module)
└── docs/                      see section 6
```

Existing modules: `Appointments`, `Clinics`, `Documents`, `Identity`, `Notifications`,
`Patients`, `Prescriptions`, `Visits`.

### The pattern to follow when adding an endpoint
1. One `public sealed record XCommand(...) : IRequest<XResponse>` and one
   `public sealed class XHandler(...) : IRequestHandler<XCommand, XResponse>` per endpoint, in
   the same file, record immediately above its handler.
2. **Every endpoint gets its OWN response DTO.** There is no shared `VisitDto`/`AppointmentDto`/
   `PrescriptionDto` — relation projections differ per endpoint, several append extra top-level
   keys to the row, and one branch *deletes* seven keys rather than nulling them.
3. READ handlers inject `ICurrentUser` and resolve the caller themselves. WRITE handlers take the
   caller id as an explicit parameter.
4. Errors are thrown as kernel exceptions from `Kernel/Tebrazi.SharedKernel/Exceptions/` and
   rendered by `APIs/Tebrazi.Common.Api/Middlewares/ExceptionHandlingMiddleware.cs`. Read that
   middleware to pick the exception whose rendered body matches Node's bytes.
5. Handlers are auto-registered by `AddHandlersFromAssembly` in the module's DI file. The mediator
   resolves by type: two handlers for one request, or none, fails at **runtime**, not build.
6. Controllers stay thin — build a request, send it, return the result. No business logic, no
   DbContext, and **no response envelope** (the client reads payloads at the top level).

---

## 6. Where the documentation is

| File | What it is |
|---|---|
| `server-dotnet/docs/PORT-STATUS.md` | **The authoritative scoreboard.** Counts, deliberate divergences, no-op ports, and 7 open cross-cutting decisions. Read first. |
| `server-dotnet/docs/client-endpoints.txt` | The 339 endpoints the client calls. The work list. |
| `server-dotnet/docs/port-contracts/` | Extracted contract per endpoint. `chunk-*.json` = endpoints, `audit-*.json` = corrections that **override** them, `surface-*.json` = shared helpers. |
| `server-dotnet/docs/ENDPOINT-INVENTORY.md` | All 386 Node routes with DONE/TODO. Under-reports — Clinics and Patients rows were never flipped. |
| `server-dotnet/docs/appointments-surface.md` | Verbatim signatures for every store method, entity member and port in Appointments, plus the exception→status table. Fastest way into that module. |
| `server-dotnet/docs/prescriptions-surface.md` | Same, for Prescriptions. |
| `server-dotnet/docs/MODULES-visits-appointments-prescriptions.md` | Completion record for the three clinical modules: the findings that shaped the design, and the defects found while porting. |
| `ARCHITECTURE.md` (repo root) | The Node/React system, not the port. |

**When you finish a module, write a surface inventory for it.** The two that exist made parallel
work possible and caught real errors; the format is worth copying.

---

## 7. Known gaps — do not mistake these for bugs to fix

These are deliberate, recorded decisions. Changing one is a product call, not a cleanup.

- **`cacheMiddleware` is not reproduced.** Node caches `GET /appointments` and
  `GET /prescriptions` for 15s, `/prescriptions/summary` and `/visits/follow-ups-due` for 30s,
  with **no invalidation anywhere**. The .NET side is strictly fresher, which cannot break the
  client.
- **`GET /api/visits/inbox`, `/follow-ups-due` and `/patient/{id}` work here and 404 in Node.**
  Deliberate improvement; the client already handles the correct shapes.
- **`POST /api/appointments/{id}/intake-note` always 500s.** Its 200 body *is* a stored
  `PatientNote` row and `IPatientNoteWriter` is a no-op, so there is no honest 200. Everything
  before the write is ported for real.
- **`aiUsageCheck` is not ported** — the 4 AI endpoints have no plan gates (no 403
  `Feature not available on your plan`, no 429 on quota).
- **The global XSS body sanitizer is not ported.** `server/src/index.js:55-81` strips `on\w+=`
  from every request string before Node's handlers see it, so `"onset = 3 days ago"` loses text.
  Stored prose differs byte-for-byte on every write endpoint. Reproducing it is a pipeline-level
  decision affecting all modules at once.
- **No rate limiting**, so no 429 anywhere. Node has 100 req/min/IP.
- **Five cross-module ports have no implementation** — `IWaitingQueueWriter`, `IPaymentWriter`,
  `IPatientNoteWriter`, `IMedicationReminderScheduler`, `IInventoryDeductionWriter`. Each is a
  no-op in `Kernel/Tebrazi.Infrastructure.Shared/Placeholders/` that logs what it skipped. Their
  owning modules are unbuilt.

The full list, with reasoning, is section "Open cross-cutting decisions" in `PORT-STATUS.md`.

---

## 8. Things that will bite you

- **`server-dotnet/` is untracked in git.** None of the port is under version control. Verify
  this before doing anything destructive.
- **Do not run concurrent `dotnet build`s** — parallel builds corrupt `obj/`. If you are
  orchestrating multiple agents, exactly one may build.
- **Times are STRINGS.** `Appointment.StartTime`/`EndTime` are `"09:00"`, not `TimeOnly`. The
  client sorts and compares them as strings; `TimeOnly` would serialize as `"09:00:00"` and break
  every comparison.
- **`DELETE /api/visits/{id}` does not delete** — it sets `status = 'ARCHIVED'`.
- **`DELETE /api/appointments/{id}` is a HARD delete**; `DELETE /api/appointments/slots/{id}` is
  soft (`isActive: false`).
- **`PUT /api/prescriptions/{id}/sign` writes `CONFIRMED`, not `SIGNED`**, and rows are created
  auto-signed, so `DRAFT` is unreachable through any ported endpoint.
- **`GET /api/prescriptions/{id}/pdf` returns HTML**, `Content-Type: text/html` — not a PDF.
- **Booking conflicts are exact start-time equality, not interval overlap.** An 09:00–10:00
  booking does NOT block a new 09:30–10:00 one. An overlap check would reject bookings Node
  accepts.
- **`Math.Round` is not `parseFloat(x.toFixed(n))`.** `43/400` gives 0.108 against Node's 0.107.
  The ECMA-262 algorithm is ported in the Appointments read use-cases; reuse it, do not
  re-derive.
- **The JSON encoder must stay `UnsafeRelaxedJsonEscaping`.** The default escapes non-ASCII plus
  `& + < > ' "` as `\uXXXX`, where Express emits UTF-8 verbatim. Arabic names, template emoji and
  a U+2014 em dash in one prescription message are all byte-load-bearing.

---

## 9. Quick commands

```bash
cd server-dotnet && dotnet build Tebrazi.Backend.sln --no-incremental -v q --nologo
```

```bash
cd server-dotnet && dotnet ef migrations has-pending-model-changes --context VisitsDbContext --project Modules/Visits/Tebrazi.Visits.Persistence/Tebrazi.Visits.Persistence.csproj --startup-project APIs/Tebrazi.Api/Tebrazi.Api.csproj
```

```bash
grep -nE "^router\.(get|post|put|patch|delete)\(" server/src/routes/visits.js
```
