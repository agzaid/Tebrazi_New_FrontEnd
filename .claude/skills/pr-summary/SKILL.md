---
name: pr-summary
description: Turn the current change into a plain-English pull request description - what changed, why it matters, and the evidence it works. Use when opening a pull request or when someone asks what a change actually does.
argument-hint: "[nothing for the current diff, or a branch or commit range]"
allowed-tools: Read, Grep, Bash(git *), Bash(ls *)
---

# Pull request summary

$ARGUMENTS

Default to the current change: `git diff --stat` and `git log` against the branch this forked from.
The remote is GitHub and the default branch is `main`.

**⚠ If the change is in `server-dotnet/`, git will show you nothing.** That tree is untracked — zero
tracked files, and not gitignored. `git diff` is empty, `--stat` is empty, and a summary written from
them describes an empty change. Reconstruct the scope from the session itself: the files you edited,
the endpoints you added, the module you touched. **Say in the description that the .NET changes are
not in the diff**, because a reviewer will otherwise open it and find nothing.

## What to produce

**Two short paragraphs, then the evidence.** Written so somebody who has not opened the code
understands the consequence.

**Paragraph one — what changed.** In terms of behaviour, not files. "Refill requests now answer with
the two-field body Node sends instead of the whole prescription" beats "added
PrescriptionRefillUseCases.cs".

**Paragraph two — why it matters.** Who was affected, what it unblocks, what it stops happening. For
port work that usually means one sentence: which of the 339 client endpoints this takes from
unported to ported, and whether the client can now switch `VITE_API_URL` for that screen.

**Then the evidence**, as a short list with the numbers. **⚠ "The tests pass" is not available for
anything in `server-dotnet/`** — there is no test project anywhere in the solution. What goes here
instead:

- `dotnet build Tebrazi.Backend.sln --no-incremental` → the error and warning counts. **Say
  `--no-incremental` explicitly.** The plain build reports 0 warnings on this solution regardless of
  what is true, so an unqualified "builds clean" reads as a stronger claim than it is.
- Which endpoints were actually called, against which database, with what result. `Tebrazi_Dev` is the
  dev one.
- Whether the JSON was compared against the running Node backend, per endpoint, or not.

For work in `server/`, the Jest suite exists — `server/tests/`, 8 files — so run it and give the
numbers.

**Then, if there is any:** what is *not* covered. Anything deliberately left out, anything not
exercised, any follow-up already known. A pull request that admits its own edges gets reviewed faster
than one that looks perfect.

## How to write it

- **Plain words.** Lead with the point; the first sentence should survive on its own.
- **Do not pad.** Three sentences that say something beat two paragraphs that circle it.
- **Never claim more than was run.** **Say which of the three you are claiming: it compiled, it
  started, or it returned the same JSON as Node.** Only the third one is worth much, and "should
  work" is honest where "verified" would not be.
- **Name a deliberate divergence from Node as a divergence**, with the reason, and say that it is
  recorded in the `PORT-STATUS.md` table. A reviewer who spots an unexplained difference has to
  assume it is a defect.

## Before you write it

Check what the change actually touches: `git diff --name-only`, plus your own list for the untracked
tree. If files were changed that have nothing to do with the stated purpose, **say so in the summary**
rather than quietly including them. Unexplained scope is the thing reviewers most reliably object to,
and finding it yourself is cheaper than being told.

## Format

Markdown, ready to paste into a GitHub pull request. No heading above the first paragraph — the pull
request already has a title.

**Nothing gates `main` here.** No required reviewer, no build validation, no promotion chain. The
description is the entire review surface, so write it as though it is the only thing anyone will
read, because it may be.
