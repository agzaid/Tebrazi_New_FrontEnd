---
name: port
description: Port one Node route or endpoint group into server-dotnet - read the Node handler, take the contract from the audits, build the module, verify the JSON against Node. Use when picking up the next module or the next endpoints in the .NET port.
argument-hint: "[a module, an endpoint, or a route file, e.g. messages | POST /api/crm/leads | server/src/routes/inventory.js]"
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Write, Edit, Bash(cd *), Bash(git *), Bash(dotnet *), Bash(grep *), Bash(ls *), Bash(cat *), Bash(wc *), Bash(sort *)
---

# Porting an endpoint group

$ARGUMENTS

Six beats: **authority, scope, pattern, build, verify, record.**

**This is the repeating job on this project.** 100 of 339 client-called endpoints are done, 239 are
not, and 22 modules have not been started. The sequence below is what the finished ones were built
with.

**Size the beats to the job.** One endpoint added to a finished module is beats 1, 4 and 5. A whole
module is all six. **Nobody writes a plan to port a `GET /health`.**

**⚠ This is a port, not a rewrite. If the .NET version is better than the Node version, it is
wrong.** The same React client calls both backends and switching between them is `VITE_API_URL` and
nothing else, so a field you renamed, a status code you tidied, or a bug you fixed is a broken
client. Quirks that look like defects **are the contract**.

---

## 1 · Establish the authority chain before reading anything else

**Node source > `audit-*.json` > `chunk-*.json` > every document, including this one.**

Find the route file and the exact lines:

```bash
grep -nE "^router\.(get|post|put|patch|delete)\(" server/src/routes/<module>.js
```

**Read the handler end to end at those lines.** Not the contract instead of it. Match its status
codes, its response keys, and **the ORDER of its error checks** — a 403 emitted where Node emits 404
first is a real divergence that the client sees.

Then the extracted contract. `server-dotnet/docs/port-contracts/` holds `chunk-1..8.json` (one entry
per endpoint: `method`, `path`, `nodeLines`, `summary`, `auth`, `successStatus`, `responseShape`,
`requestBody`, `dbWrites`) and `audit-1..3.json` (`missedRoutes`, `contractErrors`,
`routeOrderHazards`).

**⚠ The audits override the chunks wherever they disagree, and the chunks are not safe to port from
unaided.** `audit-2.json` alone found 27 contract errors in Appointments and says so in those words.
Read the audit for the module *first*, then the chunk, then reconcile both against the Node lines.

**Say which files you are working from**, by name, before you write anything.

**These four are shared surfaces, not endpoints**: `surface-helpers.json`, `surface-cross-module.json`,
`surface-ai-pdf.json`, `surface-specialty-templates.json`. Read the ones your module touches.

---

## 2 · Scope it from the client, not from the router

**`server-dotnet/docs/client-endpoints.txt` is the work list — exactly 339 lines.** The Node backend
defines 386 routes. The 47 difference is routes nothing in the client reaches, and porting one is
unpaid work.

```bash
grep -i "/<module>" server-dotnet/docs/client-endpoints.txt | wc -l
```

Cross-check that count against the module's row in `server-dotnet/docs/PORT-STATUS.md` and **say the
number out loud before starting**. If the two disagree, PORT-STATUS is the scoreboard and
`client-endpoints.txt` is the denominator — reconcile them rather than picking one.

**⚠ `ENDPOINT-INVENTORY.md` under-reports and says so in its own header.** It claims 59 of 386 done;
the Clinics and Patients rows were never flipped. Do not use it to decide what is left.

Name what is out of scope in the same breath: routes the client never calls, routes that depend on a
module that does not exist, and anything behind one of the five no-op ports.

---

## 3 · Read the nearest finished module before inventing a pattern

Eight modules exist on disk. **Five are complete** — Clinics 18/18, Patients 25/25, Visits 20/20,
Appointments 19/19, Prescriptions 14/14. Follow the nearest one rather than the README.

**Prescriptions is the reference module.** It is the newest and it uses the current conventions:

- `Tebrazi.<Name>.Application/UseCases/<Group>UseCases.cs` — request record, response record and
  handler in **one file per route group**. `PrescriptionRefillUseCases.cs` is the model.
- `Tebrazi.<Name>.Application/ApiModels/Responses/` — one response file per route group, plus a
  `Common<Name>Responses.cs` for the shapes several groups share.
- **Errors are thrown, never returned. There is no `Result` type.** Two forms, both live: a kernel
  exception straight from `Tebrazi.SharedKernel.Exceptions` (`throw new NotFoundException(...)`,
  14 `ForbiddenException` throws in Visits alone), or a small per-route-group static factory
  declared beside the use cases — `RxErrors` in `Prescriptions/.../Services/RxJsSemantics.cs:184`,
  `ApptReadErrors` at `AppointmentReadUseCases.cs:78`, `SlotErrors`, `BookingErrors`,
  `VisitWriteErrors`. **It is per route group, not per module**, so do not go looking for one
  `<Module>Errors`.

**⚠ `server-dotnet/README.md` §5 describes a layout only Identity uses.** It prescribes
`UseCases/{Commands|Queries}/<Name>/<Name>Command.cs` + `<Name>Handler.cs`. Identity is the oldest
module and the only one that follows it; Clinics groups commands into one file; Patients, Visits,
Appointments and Prescriptions use the flat `<Group>UseCases.cs` form. **Follow the flat form.** The
README is stale here — §7's `VITE_API_URL=http://localhost:5185/api` is stale too (the port is 5008)
and §8 still says 44 of 339.

If the module you are porting is Appointments or Prescriptions, read its surface inventory first —
`docs/appointments-surface.md` (60 KB) and `docs/prescriptions-surface.md` (81 KB) carry verbatim
store, entity and port signatures plus the exception→status table. They are the fastest way in.

---

## 4 · Build it

Four projects: `Domain` (entities, enums), `Application` (use cases, response DTOs),
`Persistence` (DbContext, EF configs, `Stores/`, `Migrations/`), `Infrastructure` (one
`Add<Name>Module` DI file). Dependencies point inward only. Then a thin controller in
`APIs/Tebrazi.Api/Controllers/` over `BaseApiController`.

**⚠ There is no response envelope, deliberately.** `BaseApiController` says so in its own doc
comment: the client reads `res.json(patients)` payloads at the top level, so a `{ success, data }`
wrapper breaks every call site. Use `Payload(...)`, `CreatedPayload(...)`, `Acknowledge(message)`.

**Every endpoint gets its own response DTO, and often more than one per endpoint.** There is no
shared `VisitDto` or `PrescriptionDto`: relation projections differ per endpoint, and a caller's role
can change which keys exist at all rather than their values. `VisitReadUseCases.cs:113` is the
worked example — *"the non-physician key set: seven keys absent, and no `patientUser` at all."*
**Absent is not null on the wire**, and the client tells them apart.

**`port-contract.md` in `.claude/rules/` loads whenever you are in `server-dotnet/` and carries the
paid-for MVC traps in full, with the counts and the live client call behind each.** Work down them
before you write a controller action — `[FromBody] X?` is not optional; query parameters bind as
`string?` and get coerced by hand the way `parseInt` does; multipart needs a per-action
`[RequestFormLimits]`; `JsonElement` and `JsonElement?` are not interchangeable; literal routes are
declared before `{id}` routes; and **no blanket soft-delete query filter goes on Visits, Appointments
or Prescriptions.** That last one was built wrong once and corrected.

Two more that the rule does not carry, because they only come up while building a module:

- **No module injects another module's DbContext.** Cross-module reads go through a port in
  `Kernel/Tebrazi.SharedKernel/Abstractions/Directory/`. Publish a new port rather than reaching
  across.
- **Do not add a MediatR package reference.** `IMediator.cs` says why: `using MediatR;` would compile
  and resolve a *different* `IMediator`, which reads as correct and is not. The mediator here is
  in-house, and handlers are registered by reflection in `AddHandlersFromAssembly` — **two handlers
  for one request, or none, fails at runtime, not at build.**

A new module means a new DbContext, a new `__EFMigrationsHistory_<Module>` table and a migration that
**nothing applies automatically**. Use `/migrate` for that beat.

---

## 5 · Verify against Node, not against the build

**Stop the API first.** A running `dotnet run` holds a lock on the output DLLs and the build fails
with a file-in-use error that reads like a corrupt `obj/`.

**⚠ And do not run two builds at once** — parallel `dotnet build`s corrupt `obj/`, and with
`server-dotnet/` untracked there is no clean recovery through source control.

```bash
cd server-dotnet && dotnet build Tebrazi.Backend.sln --no-incremental -v q --nologo
```

**⚠ Plain `dotnet build` reports 0 warnings and that number is an artifact.** 216 warnings, 0 errors
across 34 projects is the standing baseline — `dotnet-backend.md` has the measurements and the
double-printed-log trap. **Compare the warning set before and after your change**, through `sort -u`,
rather than assuming you caused what you see.

Then the part that actually matters:

- **Run both backends and compare the JSON per endpoint.** Node on 3000, the port on 5008.
  Same token, same request, diff the bodies. That is the only evidence this project accepts.
- **⚠ There is no test project anywhere in the solution**, so "the tests pass" can be true of the
  thing you are porting **from** — `server/tests/` has 8 Jest files — and is never available for the
  thing you are porting **to**. Never let the sentence cross the wall.
- **Say which of the three you are claiming:** it compiled, it started, or it returned the same JSON
  as Node. They are different and only the third one is worth much.

Two wire-level differences to expect while diffing:

- **Milliseconds on every timestamp.** Node emits `"2026-09-10T00:00:00.000Z"`, `System.Text.Json`
  writes `"2026-09-10T00:00:00Z"`. Every endpoint. It is open decision #1 in `PORT-STATUS.md` and
  the fix is one `JsonConverter<DateTime>` in the host, not a workaround per endpoint.
- **Rounding**, if the endpoint returns a rate or an average. Already solved, not open:
  `JsToFixed` at `AppointmentReadUseCases.cs:1333` implements `parseFloat(x.toFixed(n))` properly.
  It is `private static` in one handler class, so **copy it — you cannot reference it, and
  `Math.Round` gives a different answer** (`43/400` → 0.108 against Node's 0.107).

---

## 6 · Record what you did and what you did not

**Update `server-dotnet/docs/PORT-STATUS.md`**: the module's row, the headline count, and the
"What is NOT verified" section. That document already distinguishes **verified live against SQL
Server** from **built and contract-reviewed but not yet exercised against a running database**, and
that distinction is the entire point. Use its vocabulary; do not invent a third state.

**A deliberate difference from Node goes in the divergences table with its reason**, not in a code
comment where nobody finds it. A difference you cannot justify is a defect, not a divergence.

**When you finish a module, write a surface inventory for it** — `docs/<module>-surface.md`, in the
shape of `appointments-surface.md`. The two that exist made parallel work possible.

**⚠ None of this is in git**, so the record you just wrote into `PORT-STATUS.md` is the record.
There is no diff and no revert for the module you built. Say so when you hand back.

---

## What this is not

**Not `/work`.** That one is for changing something that already exists. This one is for reproducing
something that exists somewhere else.

**Not a design exercise.** If you find yourself deciding what an endpoint *should* return, you have
lost the thread — the answer is in `server/src/routes/`, at a line number.

**Not a bug fix.** "That looks like a bug so I fixed it" is the most expensive sentence available on
this repository. Record the Node bug in the divergences table, reproduce it, and move on.
