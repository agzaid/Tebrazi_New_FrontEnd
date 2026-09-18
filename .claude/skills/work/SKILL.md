---
name: work
description: Start a piece of work properly - understand it, agree it, build it, hand it back. Use when picking up a bug, a feature or a change to something that already exists and you want the job understood before anything is written.
argument-hint: "[describe the work, or name the file or endpoint]"
disable-model-invocation: true
---

# Starting a piece of work

$ARGUMENTS

Four beats: **understand, agree, build, hand back.** One approval, in the middle.

**This is a suggestion, not a process.** If they want to skip a beat, skip it and say nothing about
it. If they type `/work` and then talk about something else, follow them.

**Match the beats to the size of the job.** A typo gets one sentence and a fix. **Nobody writes a
plan to rename a variable.** If you could describe the change in one sentence, say so and build it.

**If the job is "make server-dotnet do what server does", that is `/port`, not this.** This one is
for changing something that exists.

---

## 1 · Understand — you do the reading, they do the deciding

**This beat is the whole point. Do not write code during it.**

**Take the job in their words.** There is no tracker on this project — no board, no work items, no
issue queue. The remote is `github.com/TebRazi/tebrazi.git` and nothing on it is being used as one.
So the description in the conversation *is* the specification, and the only place it gets written
down is where you write it.

**⚠ First, work out which side of the wall this is on.** The answer changes everything about how it
gets done:

| The change is in… | Then |
|---|---|
| `server/` | **It is in production.** The React client calls it today. Changing it changes behaviour for real users, and it is also the contract `server-dotnet/` is being measured against — so a change here creates a divergence in the port unless it is ported too |
| `server-dotnet/` | Nothing depends on it yet, and **none of it is in git**. Cheap to change, impossible to recover |
| `client/` | It calls both backends and must keep working against both. `VITE_API_URL` is the entire switch |

**Say which one, out loud, in the first message.** A change proposed in the wrong one is the
expensive mistake available here.

**Then work out whether the request is clear enough to act on.** Four things:

| | |
|---|---|
| **The outcome** | What is true when this is done, in a form that can be *checked* |
| **The trigger** | What is broken or missing, and who it affects. For a bug: how to reproduce it |
| **The boundary** | What is explicitly **not** in scope |
| **The constraints** | Anything non-obvious that must not break |

**You supply the code half. They should never have to go reading to answer you.** Find and tell
them which files are involved, what the current behaviour actually is, and anything surprising.

**⚠ Before calling anything in `server-dotnet/` a bug, read the Node handler.** `PROJECT_INFO.md` §7
is a list of things that look like defects and are not. `DELETE /api/visits/{id}` does not delete, it
sets `status = 'ARCHIVED'`. `PUT /api/prescriptions/{id}/sign` writes `CONFIRMED`, not `SIGNED`.
`GET /api/prescriptions/{id}/pdf` returns HTML. Booking conflicts are exact start-time equality, not
interval overlap — an 09:00–10:00 booking does not block a new 09:30–10:00 one. **Each of those is
the contract.** `PORT-STATUS.md` has a divergences table for the ones that are deliberate departures
from it.

**Ask only questions whose answer would change what gets built.** Not what you could find by reading.
If you can answer it yourself, answer it and state it as an assumption they can correct. Ask them
together, in one message.

### 1a · Check what is already known before investigating anything

Three documents own most of the answers, and re-deriving what they already say costs a session:

- **`PROJECT_INFO.md`** — §4 rules you must not break, §7 known gaps, §8 things that will bite you.
- **`server-dotnet/docs/PORT-STATUS.md`** — the scoreboard, the divergences table, the five no-op
  cross-module ports, and **seven open cross-cutting decisions** that are not defects to fix.
- **`server-dotnet/docs/port-contracts/`** — the extracted contract for any endpoint, with the exact
  Node line numbers.

**If one of the seven open decisions is what the work is really about, say so.** Deciding one of them
is a bigger thing than the task that ran into it, and it should be decided on purpose.

---

## 2 · Agree — one summary, one yes

**No plan mode and no separate plan file** unless the work spans sessions. Write the notes, then give
the short version:

- **Which of the three trees this lands in**, and whether the other two are affected
- **The problem or the feature**, in their terms rather than the codebase's
- **What we have now** — honestly, including anything already broken
- **What we are going to do**
- **Anything needing investigation first**, where the answer changes the approach
- **Anything that will need a decision later** — flagged now, not sprung at hour three
- **What is out of scope**

Then stop and let them say go. **That is the only approval you ask for.** If they change something,
fold it in and re-state only what changed.

### 2a · The branch, and the thing git cannot protect you from

One repository, one branch: `main`. There is no promotion chain, no gated branch, no build
validation and no policy anywhere. **Say where the work is going and cut a branch if the change is
large enough to be worth reverting as a unit** — that is a judgement, not a rule.

**⚠ `server-dotnet/` is untracked, and not gitignored.** `git ls-files server-dotnet` returns zero;
`git check-ignore -v server-dotnet` returns nothing. It has simply never been added. So for every
change inside it:

- There is no `git diff` to review, no `git stash` to park, and no revert.
- `git status` will show a clean tree while 44,055 lines of C# sit beside it unrecorded.
- **`git clean -fdx` at the repository root deletes the entire port.** So does `git checkout .` for
  anything tracked next to it. Never run either without saying what it will remove first.

If the change is large, **say plainly before starting that there is no undo** and let them decide
whether to add it to git first. That is their call and it has consequences beyond this session.

---

## 3 · Build — uninterrupted

They approved once; do not make them approve again. Group the work and run it.

- **Follow the pattern that already exists** rather than inventing one. In `server-dotnet/` that
  means the newest finished module, not `README.md` §5 — its prescribed use-case folder layout is
  followed by Identity alone, and Prescriptions is the current form.
- **Stay inside the boundary.** Do not refactor, rename, reformat or tidy code the task did not ask
  you to touch. Note anything worth doing for the hand-back instead.
- **Keep the change reviewable.** Somebody has to read this, and on the .NET side they cannot read it
  as a diff.

**⚠ There is no test project anywhere in the .NET solution**, while `server/tests/` has 8 Jest files
and a `jest.config.js`. So **"the tests pass" is available on the Node side and never on the .NET
side.** If the work is in `server/`, run them. Everywhere else, what replaces the test beat:

- **Run it.** Build it, start it, and exercise the actual path by hand. A build that compiles proves
  only that it compiles.
- **⚠ Build with `--no-incremental` or the warning count is a lie** — the plain build reports 0
  warnings on this solution regardless of what is true. 216 warnings, 0 errors is the baseline;
  `dotnet-backend.md` has the measurements. Compare the set before and after rather than assuming
  you caused what you see.
- **Stop the API before rebuilding** — a running `dotnet run` locks the output DLLs — and **never run
  two builds at once**, which corrupts `obj/` with no source-control recovery.
- **Write down what you exercised and what you saw**, because that is the only evidence that will
  exist.

**Stop and ask only if a real decision appears that the summary did not flag.**

---

## 4 · Hand back

In this order.

**a. What did this touch?** `git diff --name-only` **before reading any content** — and **⚠ that
command is blind to everything under `server-dotnet/`**. For .NET changes the scope check has to be
reconstructed some other way: keep a list as you go, or `ls -lt` the directories you worked in. Say
which method you used, because "the diff is clean" is not a true statement about that tree.

**b. Read the whole change for things nobody asked for.** Reformatting, renames, a tidied `using`
block, a changed default. Each one is invisible in review and expensive later.

**c. Review it in a fresh context.** `/code-review`, or a subagent that never saw the reasoning. Tell
the reviewer to **report gaps affecting correctness or the stated requirements, not style.**

**d. Show evidence, not claims.** The command and what it returned. **Say which of the three you are
claiming: it compiled, it started, or it returned the right JSON.** They are different and only the
last one is worth much.

**e. Tell them what to try themselves.** Short and specific: open this page, do this, expect that.
They are the only one who can confirm it actually works against the real client.

**f. The pull request, if there is one.** `/pr-summary` writes the plain-English description. It is
GitHub, nothing gates `main`, and nothing checks that the code compiles before a merge — so the
description is the whole review surface.

**g. Anything learned goes into the document that owns it.** `/record` does the routing. A change in
behaviour that diverges from Node goes in the `PORT-STATUS.md` divergences table with its reason, in
the same turn, not in a code comment.

---

## What not to do

- Do not ask for approval more than once.
- Do not narrate every step while building. Report against the plan at the end.
- Do not report partial success as success. Say what did not work, plainly.
- Do not "fix" a Node quirk you meet on the way past. Reproduce it and record it.
- Do not go quiet and try six things. **Two failed attempts at the same thing means the approach is
  wrong** — say so, out loud, and re-think.
- Do not treat this as a checklist to be seen completing. If a beat adds nothing here, skip it.
