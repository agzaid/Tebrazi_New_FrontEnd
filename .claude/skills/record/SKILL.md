---
name: record
description: Write a finding, correction or decision into the document that owns it - with its evidence, its confidence, and what was not checked. Use after discovering how something actually works, correcting an earlier claim, or making a decision worth keeping.
argument-hint: "[the finding, or nothing to record what we just established]"
allowed-tools: Read, Glob, Grep, Edit, Write, Bash(git *), Bash(grep *)
---

# Recording a finding

$ARGUMENTS

**Documentation here is only worth reading because of what does not go into it.** Anyone can write
things down. The discipline below is the entire value, and it costs about four extra lines.

Record in the same turn as the discovery. A finding that lives only in a session is lost when the
session ends, and the evidence that justified it is freshest right now.

**Do not ask permission to record something.** Recording is the job.

---

## First: which document owns it

**There is no knowledge base on this project, and inventing one is how the finding gets lost.** Four
documents already own four distinct kinds of claim. Put it in the one that owns it.

| It is… | It goes to |
|---|---|
| **How far the port has got**, a per-module count, a state-of-verification claim | `server-dotnet/docs/PORT-STATUS.md` — the scoreboard |
| **A place the port deliberately differs from Node**, with the reason | the divergences table in `PORT-STATUS.md` |
| **A trap that will bite the next person**, a Node quirk that is the contract, a command that lies | `PROJECT_INFO.md` §7 (known gaps) or §8 (things that will bite you) |
| **A correction to an extracted endpoint contract** | a new entry in `server-dotnet/docs/port-contracts/audit-*.json`, which is the mechanism that already exists for exactly this |
| **Where we got to today** | a handoff. Use `/handoff`, not this |

**⚠ `PROJECT_INFO.md` §4 is a curated list of six rules, not a dumping ground.** Adding a seventh is a
decision about how everyone works. Propose it and stop; do not add it in the turn you thought of it.

**The correction mechanism already exists in the repository as data.** `audit-*.json` overrides
`chunk-*.json`, and the Node source outranks both. That precedence is the model for everything
below: a correction does not delete what it corrects, it outranks it, and the primary source outranks
every document.

The test: *would this still be worth reading after the port is finished?* If yes it belongs in a
document. If it only makes sense while this week's work is in flight, it is a handoff.

---

## Verify before you write

**Immediately does not mean unverified.** A wrong claim written here becomes the premise of every
later session, and that has already happened on this project — `PORT-STATUS.md` says
`VisitReadResponses.cs` accounts for 158 warnings because somebody counted a build log that prints
every warning line exactly twice. The real number is 79.

Check it against the primary source, not against recall and not against another document:

| Claim about | Primary source |
|---|---|
| What an endpoint returns | the handler in `server/src/routes/<module>.js`, at the line |
| What the schema holds | `server/prisma/schema.prisma` |
| Whether the port builds | `dotnet build --no-incremental`, never the incremental build |
| What the client sends | the call site in `client/src/`, with file and line |

If you cannot verify it, you can still record it — label it honestly and say so.

---

## What every claim carries

**A confidence label:**

| Label | Means |
|---|---|
| **Verified** | Directly observed in a primary source, with the source cited |
| **Strongly inferred** | Several independent signals agree |
| **Tentative** | One weak signal. A hypothesis |
| **Unknown** | Explicitly not determinable from what is available |
| **Historical** | Was true when measured; something has changed since |

**And, separately, what it entitles you to conclude.** A document can be verified beyond doubt to
exist and to say X while X is pure aspiration. In that case the *document* is verified and the
*reality* is not. Keep those apart — `ENDPOINT-INVENTORY.md` is the live example, verified to say 59
of 386 and wrong about the world.

**The evidence itself.** The command and what it returned, the file and the line. Not "we checked" —
*what* was checked and what it said.

**What was NOT checked.** This is the line people skip and it is the one that keeps the page honest.
On this project there are exactly three states and they are not the same:

> **Compiled** is not **started**. **Started** is not **returned the same JSON as Node**.

`PORT-STATUS.md` already draws that line — "built and contract-reviewed but **not yet exercised
against a running database**" — and 53 clinical endpoints are sitting in that state today. **Use its
vocabulary. Do not invent a fourth state**, and never let a claim drift up a level between the
measurement and the sentence.

**Anything volatile gets its measurement and its date, never its state.**

> ✗ The solution builds with 216 warnings.
> ✓ Measured 2026-09-11 on 34 projects: `dotnet build --no-incremental` → 0 errors, 216 warnings.

**The test while writing:** *could somebody make this sentence false next Tuesday by doing their
job?* If yes, write the measurement instead of the state.

---

## Correcting something already written

**First decide which of two things this is. They are handled oppositely.**

### We were wrong → fix the claim, do not narrate the fix

**Delete the wrong version.** A document should read as though it had always been right. The reader
needs the true statement and its evidence, not the story of what we believed on the way there.

**The test:** *would a reader six months from now be worse off not knowing we once thought this?*
Almost always no.

**Sweep for the same claim elsewhere before you finish**, and **sweep by symbol, not by phrase** —
grep `VisitReadResponses`, not "the file with all the warnings". Symbols have no synonyms. A claim
held in three documents needs correcting once, everywhere.

**One narrow exception:** if the wrong claim was **load-bearing** — used to size the remaining work,
quoted into a plan, or built into one of the seven open decisions — say plainly that it is corrected
and what it affected, so the decision can be revisited.

### The world changed → supersede, keep both

An endpoint was ported, a count moved, a decision was taken. **The old value was true when it was
written.** Keep it visible, date both, and say why it changed. That is what the audit files do to the
chunk files, and it is why nobody has to re-extract a contract to trust it.

---

## Three rules that are not negotiable

1. **Never record a secret value.** Record that it exists, where it is referenced, and how it is
   provisioned. The dev `Jwt:Secret` in `appsettings.Development.json` is a committed placeholder and
   is not an exception worth testing — the real one lives in user-secrets or `Jwt__Secret`, and the
   Node `JWT_SECRET` it must equal lives in `server/.env`, which is gitignored for a reason.
2. **Describe the system, not the people.** Never name an individual as the author of a defect. A
   single-author codebase with no tests is a property of the code and worth recording as one.
3. **Keep negative results.** "The three clinical route files never filter on `deletedAt`" is a
   finding, and it is the one that stopped a blanket query filter being reintroduced.

---

## Finish the job

**⚠ Most of what you just edited is not in git.** `server-dotnet/` and `PROJECT_INFO.md` are both
untracked. A finding recorded there has no history, no diff and no recovery — it is one
`git clean -fdx` away from never having existed. **Say that when you hand back**, and if the finding
is important enough to survive the tree, say it in the conversation as well as in the file.

For anything tracked:

```bash
git add -A -- <the files you edited>
git commit -m "<what was found, in one line>"
```

**⚠ Always `-m`.** A bare `git commit` opens an editor: under Claude Code it aborts, and in a terminal
with a GUI editor configured it hangs with nothing on screen explaining why.

**Do not round-trip these files through PowerShell `Get-Content` / `Set-Content`.** Measured
2026-09-11 on this machine: an em dash survived, but a `CRLF` was appended to the file, and
`Set-Content` picks its encoding from the system codepage rather than the file's — so the same
command on a machine configured differently rewrites every non-ASCII character. `PORT-STATUS.md`,
`PROJECT_INFO.md` and these skills are full of em dashes and Arabic examples. Use the editing tools.
