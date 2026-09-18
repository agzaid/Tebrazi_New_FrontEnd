# Two backends, one client

`client/` is a React SPA. `server/` is Node + Express + Prisma + PostgreSQL and is **in production**.
`server-dotnet/` is a **port** of `server/` to .NET 10 + SQL Server — not a rewrite, not a redesign.

**The client cannot tell which one it is talking to, and that is the design.** `VITE_API_URL` is the
whole switch. Measured 2026-09-11: `client/.env` says `http://localhost:5008/api` (the .NET host),
`client/.env.example` says `http://localhost:3000/api` (Node), and `client/src/services/api.js:13`
falls back to Node.

## The authority chain

**`server/src/routes/*.js` > `docs/port-contracts/audit-*.json` > `docs/port-contracts/chunk-*.json`
> every document, including this one.**

Say which level you worked from. A claim sourced from a chunk file and a claim sourced from the Node
handler are not the same claim, and only one of them settles an argument.

## ⚠ CARRY FINDINGS ACROSS. THE OPPOSITE DISCIPLINE APPLIES HERE

On most projects, a finding about one system is not evidence about another. Here it is the point:
what `server/` does **is** the specification for `server-dotnet/`, down to key names and the order of
error checks.

So the failure mode inverts. **A behaviour you did not copy is a defect, and "that looks like a bug
so I fixed it" is the most expensive sentence available on this repository.** The same client calls
both. A field you renamed is a page that stopped rendering. `port-contract.md` carries the detail and
loads when you touch `server-dotnet/`.

## ⚠ `server-dotnet/` IS NOT IN GIT

Measured 2026-09-11: `git ls-files server-dotnet` returns **0**, and `git check-ignore server-dotnet`
returns nothing — it is not ignored, it has simply never been added. 251 `.cs` files. **There is no
diff, no stash, no revert and no blame for any of it.** A `git clean -fdx` at the repository root
deletes the whole port, and so does a careless `git checkout`. Check before anything destructive.

`.claude/` and `PROJECT_INFO.md` are untracked for the same reason, as is one Node route file —
`server/src/routes/intakeForm.js` (32 route files on disk, 31 tracked).

`server-dotnet/.gitignore` already exists and already covers `bin/`, `obj/`, `.vs/`, `logs/`,
`uploads/` and `appsettings.*.local.json`. Tracking the port would add **315 files** — measured with
`git status --porcelain --untracked-files=all server-dotnet`. That is a decision for the account
holder, not a step inside a task.

## Where the work stands

**100 of the 339 endpoints the client calls.** `server-dotnet/docs/client-endpoints.txt` is exactly
339 lines; `server-dotnet/docs/PORT-STATUS.md` is the scoreboard and is authoritative for the count.
Clinics 18, Patients 25, Visits 20, Appointments 19, Prescriptions 14; Identity 4 of 17; **22 modules
at zero**, the largest being Manager 52 and Connections 21.

**⚠ "Complete" means two different things in that table.** Clinics, Identity and 22 of Patients' 25
were verified live against SQL Server. The other **56 have never had a request sent to them** — the
53 Visits, Appointments and Prescriptions endpoints, plus Patients' three aggregates (`dashboard`,
`health-summary`, `medications/reconciled`). They are **built and contract-reviewed, not exercised
against a running database.** The doc says so in its own "What is NOT verified" section. Do not
repeat the 100 without that split.

⚠ **`PORT-STATUS.md` still says `97` in two places** (its line 15, and open decision #1) — leftovers
from an earlier count. Its table and its headline both say 100. Do not quote the 97.

⚠ **`server-dotnet/docs/ENDPOINT-INVENTORY.md` under-reports and says so itself** — the Clinics and
Patients rows were never flipped to DONE. It is useful for finding a Node route, never for a count.

## The two documents that own most of this

| File | Owns |
|---|---|
| `PROJECT_INFO.md` (root) | Orientation. §4 rules, §5 layout, §7 known gaps, §8 traps, §9 commands |
| `server-dotnet/docs/PORT-STATUS.md` | The scoreboard, the deliberate divergences, the 7 open decisions |

**Read them rather than re-deriving any of it.** These rules carry only what those two do not say, or
get wrong — and where a rule here and the repository disagree, the repository is right and this file
is stale. Say so rather than following it.
