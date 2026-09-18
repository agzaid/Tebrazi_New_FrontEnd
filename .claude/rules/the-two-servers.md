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

## `server-dotnet/` is now its OWN repository

**Supersedes the 2026-09-11 note.** On 2026-09-18 the port moved out of the monorepo: it was
committed here as `afbf19c`, then split with `git subtree split --prefix=server-dotnet` and
pushed to its own remote. The folder is now a standalone git repository
(`D:\Programming\Tebrazi\TEBRAZI\TEBRAZI\server-dotnet`, origin
`https://github.com/agzaid/Tebrazi_New_BackendProject.git`), and the monorepo's `.gitignore`
carries `server-dotnet/`. `git ls-files server-dotnet` in the MONOREPO returns 0 because of the
ignore, not because the files are lost — the 360 files live in the nested repo and on GitHub.

The monorepo `origin` (`TebRazi/tebrazi.git`) answered `Repository not found` on 2026-09-18, so
client/server/mobile have no working remote until that URL is fixed. `.claude/` and
`PROJECT_INFO.md` remain untracked in the monorepo, as is one Node route file —
`server/src/routes/intakeForm.js` (32 route files on disk, 31 tracked).

## Where the work stands

**128 of the 339 endpoints the client calls** (2026-09-18). `server-dotnet/docs/client-endpoints.txt` is exactly
339 lines; `server-dotnet/docs/PORT-STATUS.md` is the scoreboard and is authoritative for the count.
Clinics 18, Patients 25, Visits 20, Appointments 19, Prescriptions 14, Connections 21, Identity 12
of 17; the remaining five Identity calls (`change-password`, `profile`, 2FA ×3) have no handler in
Node either — the port's fallback answers the same 404 body, so they are not portable work.

**⚠ "Complete" means two different things in that table.** Clinics, Patients' other routes and
Identity were verified live against SQL Server. The 53 clinical endpoints and Patients' three
aggregates were **exercised against `Tebrazi_Dev` on 2026-09-18** through
`tools/contract-diff/` — every response shape plausible, every error body matching Node's text —
but no response has been diffed against a live Node backend, because Node cannot run locally
without pointing at production. That diff is the remaining verification gap.

⚠ `PORT-STATUS.md` is the scoreboard and carries its own corrections. Read it before quoting any
number from here.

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
