# What is in `.claude/`

Conventions for working on Tebrazi, written 2026-09-11. Eight rules files and eleven skills, plus
`launch.json`, which already existed: two configurations, `dotnet-api` on port 5008 and
`react-client` on 5173.

**Nothing here is in git.** `.claude/` is untracked, like `server-dotnet/` and `PROJECT_INFO.md`.
Editing a file here is not a change anyone can review or revert.

**These rules do not replace `PROJECT_INFO.md` or `server-dotnet/docs/PORT-STATUS.md`.** Those two
own the endpoint counts, the layout, the divergences and the open decisions, and both are current.
The rules are a front door to them, plus the evidence behind the traps and the corrections where one
of those documents is wrong. Where a rule and the repository disagree, **the repository is right.**

---

## The rules

`.claude/rules/*.md`. Four load on every turn; four carry a `paths:` list and cost nothing until you
open a file they match.

### Always loaded — 284 lines

| File | Owns |
|---|---|
| `the-two-servers.md` | Which backend you are in and which one outranks the other. The authority chain, the current count, and the fact that `server-dotnet/` moved to its own repository on 2026-09-18 |
| `standing-orders.md` | The four commands worth knowing, the three things confirmed before doing, one build at a time, where each document lives, where a finding goes, and the always-loaded line budget as a ratchet |
| `working-here.md` | Windows, Git Bash and PowerShell 5.1 constructs that succeed and lie — every one re-measured on this workstation — and what git's blindness to the port does to your commands |
| `writing.md` | Voice, when to ask, the four meanings of the word "port" in this repository, and the four evidence claims that stand in for a test suite |

### Path-scoped — 403 lines

| File | `paths:` | Owns |
|---|---|---|
| `dotnet-backend.md` | `**/server-dotnet/**` | Module layout and its two exceptions, the in-house mediator, the absent response envelope, the measured build numbers and the `--no-incremental` trap, the seven DbContexts, `Tebrazi_Dev`, no auto-migrate, no tests |
| `port-contract.md` | `**/server-dotnet/**`, `**/docs/port-contracts/**` | The contract is fixed. `audit-*` overrides `chunk-*`, Node outranks both, quirks are the contract, the soft-delete filter that must not be copied, the MVC binding traps, the host settings that are contract, and the open `DateTime` fidelity bug |
| `node-server.md` | `**/server/**` | This is production and it is the specification. What changing a route does to a ported endpoint, what the port cannot copy, the untracked `intakeForm.js`, and the 8 Jest files that say nothing about the port |
| `client.md` | `**/client/**`, `**/*.jsx` | `VITE_API_URL` is the whole switch, the client must not know which backend it is talking to, `X-Clinic-Id`, the data-less `api.put()`, and the service worker that serves a build you did not make |

**A changed rule does not apply until the next session.** `/clear` first. Skills are read when they
are invoked, so an edit to one takes effect immediately.

---

## The skills

`.claude/skills/<name>/SKILL.md`, one file each. Five carry `disable-model-invocation: true` because
they seize the session or write outside the code — **work, orient, handoff, port, migrate.** Invoke
those by name. The rest can fire on their own.

| Skill | Fires when |
|---|---|
| `/port` | Picking up the next module or the next endpoints in the .NET port. Six beats: authority chain, scope from the client list, follow the nearest finished module, build, verify against Node, record. **The dominant job on this project** |
| `/migrate` | A Persistence model changed, a migration needs applying, or the schema and the model have drifted. Its own file rather than a section of `/port`, because it is also run on a module that is already done |
| `/work` | A bug, a feature, or a change to something that already exists. Not for porting — that is `/port` |
| `/orient` | Start of a session, after a break, or picking work up from somebody else. Five checks, then a five-line report, then stop |
| `/record` | After discovering how something actually works, correcting an earlier claim, or taking a decision worth keeping. Routes the finding to the document that owns it |
| `/handoff` | End of a session or before a long break. Writes the state to a file, because for `server-dotnet/` the file is the only record there is |
| `/walkthrough` | Explaining how an area fits together, especially how the Node and .NET sides correspond |
| `/document` | A spec, a plan, a design note or an assessment somebody outside this session has to read |
| `/pr-summary` | Opening a pull request, or answering "what does this change actually do" |
| `/explain` | Someone wants it in plain language, or says they do not follow |
| `/summarize` | Someone wants it shorter |

Three skills from the source set were deliberately **not** ported: a work-tracker reader and a board
updater (there is no tracker of any kind here — the remote is `github.com/TebRazi/tebrazi.git` and
nothing on it is used as a queue), and a harness-sync command (there is no shared harness repository,
one consumer, one developer).

---

## Where this came from

The structure — `paths:`-scoped rules, an always-loaded core with a line budget, single-file skills
with `argument-hint` and `disable-model-invocation`, and the writing register — was adapted from the
conventions in `D:/Programming/KACCC/.claude/`, a different project with the same backend shape: a
.NET modular monolith with an in-house mediator, a handler per endpoint, and thin controllers.

**Only the shape transferred. Every fact here was measured against this repository on 2026-09-11.**
Nothing under `D:/Programming/KACCC` was modified.

---

## NOT installed: the two hooks

**There is no `settings.json` in this directory and no `hooks/` folder. Nothing in `.claude/`
executes anything.** The source project's `.claude/settings.json` wires two PowerShell hooks, and
they were left out on purpose.

**A hook changes how every session behaves, silently, from the moment it exists.** One of these runs
on every Edit and Write; the other runs every time a turn ends. That is the user's call to make
knowingly, not a side effect of copying a conventions folder.

### What the two hooks do

**`guard-secrets.ps1`** — a `PreToolUse` hook matched on `Edit|Write`, 15-second timeout. It reads
the tool payload from stdin, joins the `content`, `file_text` and `new_string` fields, and exits 2
(blocking the edit) if it finds the literal value of a known credential environment variable, one of
six well-formed token shapes, or a password sitting beside another connection-string field on the
same line. It never echoes the secret it found. Its block message ends *"Do not work around this by
splitting the value across several edits."* A comment in it records that it was tightened after a
live false positive blocked an ordinary line of code, on the reasoning that *a guard that blocks
legitimate work is how guards get switched off.*

**`verify-on-finish.ps1`** — a `Stop` hook, 30-second timeout, status message *"Checking no test was
weakened"*. It walks `git diff --name-status HEAD` and blocks the turn if a test file was deleted,
lost assertions, or gained a `.skip` / `.only` / `[Skip` marker.

### Why the second one would be worse than nothing here

**It guards a test suite. There is no test project anywhere in the .NET solution** — 34 `.csproj`,
none of them a test project. On Tebrazi it would run every turn, find nothing, exit 0, and print a
reassuring status line. Its own comments describe exactly that failure on the project it was written
for: *"A gate that reports it ran and did not is worse than no gate."*

**It is also blind to the port.** `git diff` sees zero files under `server-dotnet/`, so it could not
inspect the .NET side even if tests existed.

The first one transfers better, but the secret surface is different: not a work-tracker access token,
but the `TebraziDb` connection string, `Jwt:Secret` (which must equal the Node `JWT_SECRET`), and
whatever `server/.env` holds. The exact-value check would have to key off different variables.

### If you want to turn them on

1. Copy `D:/Programming/KACCC/.claude/hooks/guard-secrets.ps1` to `.claude/hooks/` and change the
   environment-variable name it checks to the one this project's secret lives in.
2. Create `.claude/settings.json`:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [
          {
            "type": "command",
            "command": "powershell -NoProfile -ExecutionPolicy Bypass -File \"${CLAUDE_PROJECT_DIR}/.claude/hooks/guard-secrets.ps1\"",
            "timeout": 15
          }
        ]
      }
    ]
  }
}
```

3. Test it against a file you do not mind losing before trusting it, and **be suspicious of a green
   first run** — a guard that passes immediately on a tree you know is dirty has usually not run.

**Do not copy `verify-on-finish.ps1` as it stands.** If a `Stop` hook is wanted here, the check worth
building is a contract guard, not a test guard: block a turn that changed a response shape in a
controller or a handler without a matching note in `PORT-STATUS.md`, or that edited a
`docs/port-contracts/chunk-*.json`, which is extracted output and not an authored document. Until
that exists, ship no `Stop` hook rather than a decorative one.

The source project's settings also set `MSYS_NO_PATHCONV=1` for the workspace, which cures the
`cmd /c` translation trap documented in `working-here.md`. That one is a single `env` entry and is
worth considering on its own, separately from the hooks.
