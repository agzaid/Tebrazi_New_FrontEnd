---
name: migrate
description: Add or apply an EF Core migration on one of the seven module DbContexts - pick the right context, check for drift, and apply it to the database that is actually configured. Use when a Persistence model changed, a migration needs applying, or the schema and the model have drifted.
argument-hint: "[the module or context, e.g. Visits | PrescriptionsDbContext | check every context for drift]"
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Bash(cd *), Bash(dotnet *), Bash(ls *), Bash(cat *)
---

# Migrating a module context

$ARGUMENTS

**Seven DbContexts, seven `__EFMigrationsHistory_<Module>` tables, one shared database, and nothing
applies a migration for you.** Every failure mode here is silent: the wrong context, the wrong
database, or a model that has drifted from a schema nobody updated.

---

## 1 · Which context, and does it even have one

| Context | Persistence project | History table | Migrations |
|---|---|---|---:|
| `IdentityDbContext` | `Modules/Identity/Tebrazi.Identity.Persistence` | `__EFMigrationsHistory_Identity` | 2 |
| `ClinicsDbContext` | `Modules/Clinics/Tebrazi.Clinics.Persistence` | `__EFMigrationsHistory_Clinics` | 2 |
| `PatientsDbContext` | `Modules/Patients/Tebrazi.Patients.Persistence` | `__EFMigrationsHistory_Patients` | 1 |
| `VisitsDbContext` | `Modules/Visits/Tebrazi.Visits.Persistence` | `__EFMigrationsHistory_Visits` | 1 |
| `AppointmentsDbContext` | `Modules/Appointments/Tebrazi.Appointments.Persistence` | `__EFMigrationsHistory_Appointments` | 1 |
| `PrescriptionsDbContext` | `Modules/Prescriptions/Tebrazi.Prescriptions.Persistence` | `__EFMigrationsHistory_Prescriptions` | 2 |
| `NotificationsDbContext` | `Modules/Notifications/Tebrazi.Notifications.Persistence` | `__EFMigrationsHistory_Notifications` | 1 |

Counted 2026-09-11. **`Documents` has no context and no Persistence project** — it is a disk-storage
adapter behind `IFileStorageService`. There is nothing to migrate there.

**⚠ Adding a migration to the wrong context succeeds.** EF will happily scaffold a `Visits` entity
change into the `Appointments` migration folder if you pass the wrong `--context`, write it to the
wrong history table, and report success. Name the context out loud before running anything.

---

## 2 · Which database you are about to touch

Two files, and the second one wins locally:

- `APIs/Tebrazi.Api/appsettings.json` → `Database=Tebrazi`
- `APIs/Tebrazi.Api/appsettings.Development.json` → `Database=Tebrazi_Dev`

**The dev database is `Tebrazi_Dev`.** `ASPNETCORE_ENVIRONMENT=Development` is set in both
`launchSettings.json` profiles, so a normal `dotnet ef` run against the startup project picks up the
override. **⚠ Run it with the environment unset and you migrate `Tebrazi` instead, with no error and
no warning** — the connection succeeds, the tables get created, and nothing you do afterwards uses
them.

The key is `ConnectionStrings:TebraziDb`. Every module's DI throws
`"Connection string 'TebraziDb' is not configured."` when it is missing, which is the one failure in
this area that is loud.

**This is SQL Server. Node is PostgreSQL.** They are two separate databases, not one shared store, and
the differences bite in schema work specifically:

- **NULLs are distinct in Postgres and equal in SQL Server.** A Prisma `@@unique` over a column that
  is always NULL — `PatientNote`'s `[physicianUserId, patientUserId, subprofileId]` is the live
  example, open decision #4 in `PORT-STATUS.md` — works there and collides here. It needs a filtered
  index, not a straight unique constraint.
- **`timestamptz` is not `datetime2`.** `UtcDateTimeConverter` is applied to every `DateTime` and
  `DateTime?` by `BaseDbContext.ConfigureConventions`. Do not hand-roll a per-property conversion.

---

## 3 · Check for drift before you scaffold anything

```bash
cd server-dotnet && dotnet ef migrations has-pending-model-changes \
  --context VisitsDbContext \
  --project Modules/Visits/Tebrazi.Visits.Persistence/Tebrazi.Visits.Persistence.csproj \
  --startup-project APIs/Tebrazi.Api/Tebrazi.Api.csproj
```

Swap the context and the project. **Run it for every context you touched, not just the one you
think you changed** — a shared kernel change, or an edit to `BaseDbContext`, moves all seven at once.

**Stop the API first.** A running `dotnet run` locks the output DLLs, and `dotnet ef` builds the
startup project before it does anything. The error reads like a corrupt `obj/` and is not.

---

## 4 · Add it

```bash
cd server-dotnet && dotnet ef migrations add <Name> \
  --context VisitsDbContext \
  --project Modules/Visits/Tebrazi.Visits.Persistence/Tebrazi.Visits.Persistence.csproj \
  --startup-project APIs/Tebrazi.Api/Tebrazi.Api.csproj
```

**Read the generated `Up` before applying it.** EF's diff is against the snapshot, not against the
database, so a migration generated on a drifted snapshot drops columns that are in use. A `DropColumn`
or a `DropTable` in a migration you did not expect to be destructive is the signal to stop.

**⚠ Every `AddDbContext` must route through `ApplyGlobalSettings`.** It lives in
`Kernel/Tebrazi.Infrastructure.Shared/Persistence/DbContextOptionsExtensions.cs` and sets
`EnableRetryOnFailure(5, 10s)`, `CommandTimeout(30)`, the per-module `MigrationsHistoryTable`, and
`QuerySplittingBehavior.SplitQuery`. Its own comment says it: a bare `UseSqlServer` "silently loses
retry-on-failure and the cartesian-explosion guard, and nothing in the build will say so." The
history table is set there — a context registered without it writes to `__EFMigrationsHistory`
instead, which is how two modules end up sharing one migration ledger.

---

## 5 · Apply it

```bash
cd server-dotnet && dotnet ef database update \
  --context VisitsDbContext \
  --project Modules/Visits/Tebrazi.Visits.Persistence/Tebrazi.Visits.Persistence.csproj \
  --startup-project APIs/Tebrazi.Api/Tebrazi.Api.csproj
```

**Seven invocations if seven contexts moved.** There is no command that does all of them.

**⚠ The app does not auto-migrate and this is deliberate.** Verified 2026-09-11: no `Migrate()`,
`MigrateAsync` or `EnsureCreated` anywhere in `APIs/`, `Modules/` or `Kernel/`. `Program.cs` builds
and runs and never touches the schema. So **a green build and a running API prove nothing about the
database** — an endpoint that 500s on a missing column looks exactly like a bad query.

**Say which database you applied it to, by name.** `Tebrazi_Dev`, or something else.

---

## What this is not

**Not a data migration.** Nothing here moves rows out of the Node Postgres database. That is a
separate, unsolved problem and no script for it exists.

**Not a schema design exercise.** The Prisma schema in `server/prisma/` is the source of truth for
what a table holds, the same way the Node route is the source of truth for what an endpoint returns.
If the EF model and the Prisma model disagree, the Prisma model is right until somebody decides
otherwise in writing.

**Not needed for a read-only change.** A new query, a new projection, a new response DTO — none of
those move the schema. Run the drift check, see nothing, and skip the rest.
