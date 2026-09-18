---
name: orient
description: Work out where things stand before doing anything - which tree you are in, how far the port has got, what is uncommitted or untracked, and whether the solution still builds. Use at the start of a session, after a break, or when picking work up from somebody else.
disable-model-invocation: true
allowed-tools: Read, Glob, Grep, Bash(cd *), Bash(git *), Bash(dotnet *), Bash(ls *), Bash(cat *), Bash(grep *), Bash(head *), Bash(wc *), Bash(find *), Bash(netstat *), Bash(pwd)
---

# Orienting

**A fresh context knows nothing, and the expensive failure is not knowing that.** This is five
minutes that stops a session confidently acting on a world that moved.

Do these in order. **Report as you go in one short message at the end, not step by step.**

---

## 1 · Where am I, and which trees exist

```bash
pwd
ls -d server server-dotnet client
```

Three trees, and everything depends on knowing which one the work is in: `server/` is the live
Node backend, `server-dotnet/` is the .NET port of it, `client/` is the one React app that calls
either. **If `server-dotnet/` is missing, you are not in this project or somebody deleted the port.**
Stop and say so.

Read `PROJECT_INFO.md` §4 — the six rules — and carry them into the session. The one that matters
most on a normal day is that the Node source outranks every document, including that one.

---

## 2 · How far has the port actually got

```bash
head -12 server-dotnet/docs/PORT-STATUS.md
wc -l < server-dotnet/docs/client-endpoints.txt
```

`PORT-STATUS.md` is the scoreboard: **100 of 339 as of 2026-09-10**, with per-module rows.
`client-endpoints.txt` is the denominator, and it should say **339**. If those two disagree, say so
rather than picking one.

**⚠ `ENDPOINT-INVENTORY.md` under-reports and admits it in its own header** — its Clinics and Patients
rows were never flipped. Do not use it to work out what is left.

Then the newest handoff, if there is one:

```bash
ls -t server-dotnet/docs/handoffs/ 2>/dev/null | head -3
```

---

## 3 · What is the tree doing, including the part git cannot see

```bash
git status -sb
git log --oneline -10
```

Uncommitted tracked work means somebody was mid-change. **Say what is uncommitted and leave it.**

**⚠ That status is blind to the entire .NET port.** `server-dotnet/` is untracked and *not*
gitignored — verify it rather than assuming:

```bash
git ls-files server-dotnet | wc -l        # expect 0
git check-ignore -v server-dotnet          # expect no output
```

Zero tracked files and no ignore rule means the port exists only as files on this disk. So does
`PROJECT_INFO.md`, and so does `.claude/` itself. **There is no diff, no stash and no revert for any
of it, and `git clean -fdx` at the root would delete all three.** Say that plainly in the report if
the session is likely to run anything destructive.

To see what changed in the port since the last session, timestamps are the only instrument:

```bash
find server-dotnet -name "*.cs" -newer server-dotnet/docs/PORT-STATUS.md -not -path "*/obj/*" -not -path "*/bin/*" | head -20
```

---

## 4 · Does it still build

**This is the step people skip and it is the one that saves the hour.**

First, is the API already running? A live `dotnet run` holds a lock on the output DLLs and the build
fails with a file-in-use error that reads like a corrupt `obj/`:

```bash
netstat -ano | grep ':5008 ' || echo "port 5008 free"
```

Then, and **only one build at a time** — parallel `dotnet build`s corrupt `obj/`, and there is no
source-control recovery for that here:

```bash
cd server-dotnet && dotnet build Tebrazi.Backend.sln --no-incremental -v q --nologo
```

**⚠ `--no-incremental` is not optional.** Measured 2026-09-11 across 34 projects: the incremental
build reports **0 warnings in 3.4 s**, the full build reports **216 warnings, 0 errors in 12 to
22 s**. MSBuild skips unchanged projects and never re-emits their warnings, so the reassuring number
is the false one. **216 with 0 errors is the expected state, not a problem to fix** — they are latent
XML-doc warnings, 214 of them CS1573.

If the error count is not zero, **that is the session's first job**, not something to work around.

The build tells you nothing about the database. If the work will touch data:

```bash
cd server-dotnet && dotnet ef migrations has-pending-model-changes --context VisitsDbContext \
  --project Modules/Visits/Tebrazi.Visits.Persistence/Tebrazi.Visits.Persistence.csproj \
  --startup-project APIs/Tebrazi.Api/Tebrazi.Api.csproj
```

Nothing auto-migrates — no `Migrate()` or `EnsureCreated` anywhere in the solution — so the schema
can be behind the model with the build perfectly green. The dev database is **`Tebrazi_Dev`**, from
`appsettings.Development.json`, not the `Tebrazi` in `appsettings.json`.

---

## 5 · Say where things stand

Five lines, no headings:

1. **How many of the 339 are done**, from `PORT-STATUS.md`, with its date — and whether the tree
   looks newer than that file.
2. **What the last session got to**, from the newest handoff or the git log.
3. **What is uncommitted, and the reminder that the port is untracked entirely.**
4. **What the build reported** — errors, warnings, and whether it was `--no-incremental`.
5. **The one thing that looks most worth doing next**, and why. Name it, do not list five.

Then stop and let them choose. **Do not start the work.** Orienting and deciding are different jobs
and the second one is theirs.

---

## What not to do

- **Do not read all 15 files in `docs/port-contracts/`.** They are there to be opened for the
  endpoint in front of you, not loaded in advance. The two surface inventories are 60 KB and 81 KB.
- **Do not re-derive what is already written down.** If `PORT-STATUS.md` says the 53 clinical
  endpoints have never had a request sent to them, that is the answer; do not go and measure it.
- **Do not fix anything you find while orienting.** One line in the report, and carry on.
- **Do not skip step 4 because the last session said it built.** They said that about a tree that has
  since changed — and on this project they may have said it after an incremental build.
