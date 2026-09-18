# Standing orders

## The commands worth knowing

```bash
cd server-dotnet && dotnet build Tebrazi.Backend.sln --no-incremental -v q --nologo   # ~12-22s
grep -nE "^router\.(get|post|put|patch|delete)\(" server/src/routes/visits.js         # the contract
wc -l server-dotnet/docs/client-endpoints.txt                                        # 339, the denominator
git status --porcelain --untracked-files=all server-dotnet | wc -l                   # what git cannot see
```

`.claude/launch.json` has two configurations: **`dotnet-api` on port 5008** (`--launch-profile http`)
and **`react-client` on 5173**. Node's own default is 3000. All three can run at once, and running
the .NET host beside Node is what a contract comparison needs.

## ⚠ Three things must be confirmed before you do them

1. **`git add server-dotnet`, or anything that tracks the port for the first time.** It is 315 files
   and it is not a step inside a task — see `the-two-servers.md`.
2. **Applying a migration, or any `dotnet ef database update`.** Name the context and the database in
   the same sentence. There are two connection strings and they differ by one word.
3. **Changing the JSON an already-ported endpoint returns.** That is a change to the contract the
   live client depends on, not a refactor. A divergence is a decision, recorded in `PORT-STATUS.md`
   under "Deliberate divergences", never something that arrives inside a commit.

**Nothing enforces any of this.** There are no hooks in this workspace and no settings file. A skill
only exists once it is invoked, so anything that must hold regardless is written here instead.

## Two habits, and they are cheap

- **Say what you actually ran.** "It builds" and "it ran and returned the same JSON as Node" are
  different claims and only the second one is worth much. There are no .NET tests to hide behind.
- **Name the destination out loud** — which backend, which module, which database. The two servers
  implement the same endpoints, so a sentence that does not say which one is ambiguous by default.

## ⚠ One build at a time, and stop the API first

Concurrent `dotnet build`s corrupt `obj/` (`PROJECT_INFO.md` §8). A running `dotnet run` holds the
output DLLs and the next build fails on a file lock that reads like a permissions problem. With the
port untracked, a corrupted tree has no recovery through git — see `the-two-servers.md`.

## Where things live

| Path | What it is |
|---|---|
| `PROJECT_INFO.md` | The front door. Untracked. Read before deriving anything about the port |
| `server-dotnet/docs/PORT-STATUS.md` | The scoreboard, the divergences, the open decisions |
| `server-dotnet/docs/port-contracts/` | 8 `chunk-*.json`, 3 `audit-*.json`, 4 `surface-*.json`. Generated |
| `server-dotnet/docs/*-surface.md` | Verbatim signatures for Appointments and Prescriptions |
| `.claude/rules/` | This. Loaded by Claude Code; the four unscoped files load every turn |

## Capture, so nothing is lost

**Anything noticed and not acted on goes into a file in the same turn**, one line, without asking.
The durable places already exist: `PORT-STATUS.md` has an **"Open cross-cutting decisions"** section
for a call somebody has to make and a **"What is NOT verified"** section for a claim nobody has
exercised. `PROJECT_INFO.md` §7 holds a gap that is deliberate.

A finding that lives only in this session is lost when the session ends, and reading a Node route
generates them faster than anyone can act on them.

## Rules load once; skills do not

**A change to a file in `.claude/rules/` does not apply until the next session** — `/clear` first, or
you are reasoning against the version loaded at start. A skill is read when it is invoked, so an edit
to one takes effect immediately. People lose an hour to that difference.

**Budget: the four unscoped rules here are 284 lines** — `the-two-servers` 74, `working-here` 73,
this file 72, `writing` 65, counted 2026-09-11 with `wc -l`. They are paid for on every turn, and the
four `paths:`-scoped files (403 more lines) cost nothing until you open the codebase they name.
**284 is the ratchet, not the target.** Anything that only matters inside `client/`, `server/` or
`server-dotnet/` belongs in a scoped file instead.
