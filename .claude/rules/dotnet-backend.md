---
paths:
  - "**/server-dotnet/**"
---

# The .NET backend

.NET 10 modular monolith, one solution, `Tebrazi.Backend.sln`. **`PROJECT_INFO.md` §5 and
`server-dotnet/README.md` describe the layout and both are worth reading.** This file carries what
they do not say, or get wrong.

## Where code goes

Four projects per module, `Modules/<Name>/Tebrazi.<Name>.{Domain,Application,Persistence,Infrastructure}`.

- **Business logic** is a request record plus its handler in `*.Application/UseCases/`.
- **Persistence** is the DbContext, EF configurations and `Stores/` in `*.Persistence`.
- **Wiring** is `Add<Name>Module` in `*.Infrastructure/DependencyInjection/`.
- **Controllers stay thin**: build a request, `Send` it, return it. No logic, no DbContext.

**Two modules break the pattern, measured 2026-09-11.** `Documents` has only `Application` and
`Infrastructure` — no Domain, no Persistence, no DbContext; it is a disk adapter behind
`IFileStorageService`. `Identity` registers its DbContext from
`Persistence/DependencyInjection/IdentityPersistenceModule.cs` while every other module registers
everything from `Infrastructure/DependencyInjection/<Name>Module.cs`. Identity is the oldest module.
Neither is a pattern to copy.

## ⚠ README §5 describes a layout one module follows

It prescribes `*.Application/UseCases/{Commands|Queries}/<Name>/`. Measured 2026-09-11:

| Layout | Modules |
|---|---|
| `UseCases/Commands/<Name>/<Name>Command.cs` + `<Name>Handler.cs` | **Identity only** |
| `UseCases/<Group>Commands.cs`, grouped, no per-use-case folder | Clinics |
| `UseCases/<Group>UseCases.cs`, flat, one file per route group | Patients, Visits, Appointments, **Prescriptions** |

**Follow the flat form.** Prescriptions is the newest module and the one to read first; request record,
response record and handler live in one file, record immediately above its handler.

## ⚠ The mediator is in-house. Never reference MediatR

`IRequest<T>`, `IRequestHandler<TRequest, TResult>` and `IMediator` come from
**`Tebrazi.SharedKernel.Mediation`**. `IMediator.cs` says why, in the source:

> *"Do not add a MediatR package reference — `using MediatR;` would compile and resolve a different
> `IMediator`, which reads as correct and is not."*

Handlers are registered by an assembly scan, `AddHandlersFromAssembly`, called once per module. **Two
handlers for one request, or none, fails at runtime — not at build.** The build will be clean and the
endpoint will 500.

## ⚠ There is no response envelope, and that is deliberate

`BaseApiController` is 31 lines and states it:

> *"The React client reads the payload directly (`res.json(patients)` in the Node original), so
> wrapping responses in a `{ success, data }` object would break every call site in the frontend."*

`Payload(x)` is 200 with `x` at the top level, `CreatedPayload(x)` is 201, `Acknowledge(msg)` is the
`{ message }` shape several Node endpoints return. **Errors are thrown, never returned** — kernel
exceptions from `Kernel/Tebrazi.SharedKernel/Exceptions/`, rendered by
`APIs/Tebrazi.Common.Api/Middlewares/ExceptionHandlingMiddleware.cs`. There is no `Result<T>` here.
Read that middleware to pick the exception whose rendered body matches Node's bytes.

## Building

```bash
cd server-dotnet && dotnet build Tebrazi.Backend.sln --no-incremental -v q --nologo
```

**Verified 2026-09-11: 0 errors, 216 warnings, 34 projects, 12 to 22 seconds across three runs.**

- **⚠ PLAIN `dotnet build` REPORTS 0 WARNINGS AND IT IS NOT TRUE.** Measured immediately after the
  run above: **0 warnings, 3.4 seconds.** MSBuild skips unchanged projects and never re-emits their
  warnings. `--no-incremental` before any claim about the warning count, every time.
- **⚠ THE BUILD LOG PRINTS EVERY WARNING LINE TWICE.** 432 lines, 216 unique. So any per-file or
  per-code count taken by grepping the log is double unless you pipe through `sort -u`.
  `PORT-STATUS.md` says `VisitReadResponses.cs` "alone accounts for 158" — **it is 79**, measured
  with `sort -u` today, and 158 is that number doubled. The same paragraph says "2× CS1574 and 2×
  CS9124"; there is **one of each**. The 216 headline is right because it is MSBuild's own
  deduplicated summary.
- **The 216 are 214 × CS1573** (a record parameter with no `<param>` tag), plus one CS1574 in
  `Kernel/Tebrazi.SharedKernel/Exceptions/AppException.cs` and one CS9124 in
  `APIs/Tebrazi.Common.Api/Authorization/RequireClinicPermissionAttribute.cs`. The cause is
  `Directory.Build.props`: `GenerateDocumentationFile` is on and `NoWarn` suppresses 1591 but not
  1573. `PORT-STATUS.md` open decision #6 has it and it has not been actioned.
- **`TreatWarningsAsErrors` is `false` and nothing gates the count.** Do not propose turning it on:
  216 latent warnings would block every endpoint until somebody writes 214 XML doc tags, on a
  codebase with no tests to justify the trade.
- **⚠ There is no `global.json` anywhere.** Measured 2026-09-11: three SDKs installed on this
  machine — 9.0.315, 10.0.100, 10.0.301 — and `dotnet --version` resolves to **10.0.301**. Nothing
  pins it. Everything targets `net10.0`, so a machine with only the 9.x SDK cannot build this at all,
  and installing a newer 10.x silently changes the compiler under the port.

## There are no tests

**Not "few" — none.** 34 `.csproj` and not one matches `*Test*`. Zero xunit, NUnit, MSTest or
FluentAssertions references across every `.csproj` and `Directory.Packages.props` (17 package
versions, none of them a test framework). Measured 2026-09-11.

**"The tests pass" is never available as evidence for `server-dotnet/`.** It *is* available for
`server/`, which has 8 Jest files in `server/tests/` — so the sentence can be true of the thing you
are porting from and false-by-construction for the thing you are porting to. Say which you ran.

`APIs/Tebrazi.Api/Program.cs` ends with `public partial class Program;` and a comment offering the
entry point to an integration-test host. The door is open; nothing has walked through it.

## Database

**7 DbContexts, one shared SQL Server database, one `__EFMigrationsHistory_<Module>` table each** —
that per-module history table is what lets modules migrate independently. Migration counts measured
2026-09-11: Clinics 2, Identity 2, Prescriptions 2, Appointments 1, Notifications 1, Patients 1,
Visits 1. `Documents` has no context.

- **⚠ THE APP DOES NOT MIGRATE ITSELF.** `Migrate()`, `MigrateAsync` and `EnsureCreated` appear
  nowhere in `APIs/`, `Modules/` or `Kernel/`. `Program.cs` never touches the schema. Apply each
  context by hand, seven invocations, swapping `--project` and `--context`:

  ```bash
  dotnet ef database update --project Modules/Visits/Tebrazi.Visits.Persistence \
    --startup-project APIs/Tebrazi.Api --context VisitsDbContext
  ```

- **⚠ THE DEV DATABASE IS `Tebrazi_Dev`, AND `appsettings.json` DOES NOT SAY SO.** `appsettings.json`
  holds `Server=localhost;Database=Tebrazi`; `appsettings.Development.json` overrides it to
  `Server=.;Database=Tebrazi_Dev`. Different database **and** a different spelling of the server. A
  migration applied against the wrong one succeeds and reports success. Name the database out loud
  before running `database update`.
- **Every `AddDbContext` routes through `ApplyGlobalSettings`.** A bare `UseSqlServer` "silently
  loses retry-on-failure and the cartesian-explosion guard, and nothing in the build will say so" —
  its own comment. It sets retry 5 × 10s, a 30s command timeout, the history table, split queries,
  and promotes `MultipleCollectionIncludeWarning` to a thrown exception.
- **⚠ BECAUSE RETRY IS ON, A HAND-ROLLED `BeginTransaction` THROWS** — "the configured execution
  strategy does not support user-initiated transactions". Use `BaseDbContext.ExecuteInTransactionAsync`,
  and note **its delegate may run more than once**: anything with a side effect outside the database
  goes outside the block.
- **`BaseDbContext.SaveChangesAsync` applies auditing first.** Override it without calling base and
  auditing stops with no error. It stamps `UpdatedAt` on INSERT as well as UPDATE, because Prisma's
  `@updatedAt` is non-nullable and set on create.

## Running it

Launch profile `http` binds **port 5008** (`https` binds 7264 and 5008). `.claude/launch.json` and
`client/.env` both already say 5008.

- **⚠ README §7 says `VITE_API_URL=http://localhost:5185/api`. 5185 is wrong** and appears nowhere
  else in the repository. README §8 is stale the same way: "44 of the 339 endpoints … as of
  2026-09-02", against 100 in `PORT-STATUS.md`.
- **⚠ Stop the API before rebuilding.** A running `dotnet run` holds the output DLLs and the build
  fails on a file lock that reads like a permissions problem.
- **One build at a time.** Concurrent builds corrupt `obj/`, and the port is untracked, so git will
  not get you back.
