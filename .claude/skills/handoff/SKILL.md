---
name: handoff
description: Write the state of this session to a file so the work survives - what was done, what is left, what to watch out for. Use at the end of a session, before a long break, or when passing the port to somebody else.
argument-hint: "[optional note about who or what this is for]"
disable-model-invocation: true
allowed-tools: Read, Write, Glob, Grep, Bash(git *), Bash(ls *), Bash(mkdir *)
---

# Handing off

$ARGUMENTS

**Write it to a file, not into the conversation.** A long session gets compressed and things get
dropped; a file does not. This is also how *you* pick it up on Monday having forgotten all of it.

## Where

`server-dotnet/docs/handoffs/<yyyy-mm-dd>-<short-slug>.md`, created if the folder does not exist. It
sits next to `PORT-STATUS.md` because that is where anyone looking for the state of the port will
look first.

**Not `PORT-STATUS.md` itself.** That is the scoreboard and it must stay true after this session
ends. A finished module, a new count, or a state-of-verification change belongs there — use
`/record`. Everything that is only true this week belongs here.

## What goes in it

**Lead with where things stand.** One paragraph somebody can read in ten seconds and know whether
they need to read the rest.

Then:

- **What was done** — which endpoints, which modules, which files
- **What is left**, in the order it should be picked up
- **What was tried and did not work** — this is the section that saves the most time and the one
  people leave out. A dead end nobody recorded gets walked down twice
- **Anything that will surprise the next person.** A Node quirk that turned out to be the contract, a
  command that needs a flag, a check that lies
- **The state of the tree** — and on this project that needs saying carefully, see below

## ⚠ Reference, do not copy — except here, where you have to copy

The normal rule is to link the commit and let the reader go read it. **That rule does not work on
`server-dotnet/`, because none of it is in git.** Zero tracked files, and it is not gitignored — it
has simply never been added. There is no commit to point at, no diff to link and no revert.

So for .NET work the handoff **is** the record:

- **Name the files you changed, in full**, because `git diff --name-only` cannot find them and the
  next session has no other way to know.
- **Say whether the build was `--no-incremental`** and what it reported. A "0 warnings" line in a
  handoff is worthless and slightly worse than nothing, because the incremental build always says
  that.
- **Say plainly that the work is untracked**, so nobody runs `git clean -fdx` at the root and deletes
  it.
- For anything in `server/`, `client/` or the root docs, the normal rule applies: link the commit.

## The rest of the rules

- **Never a secret value.** Say where it lives and how to get it.
- **Be honest about what is unfinished.** A handoff that reads as though everything went well and
  then does not build is worse than no handoff.
- **Say what is not verified.** On this project that is the most important line in the file, and it
  has three levels: it compiled, it started, or it returned the same JSON as Node. Say which.

## Then

Tell them the path, and give the one-paragraph version in the conversation so they do not have to
open it to know whether they need it.

If tracked files are uncommitted, say so plainly and ask whether to commit them. If the session
touched `server-dotnet/`, **ask once whether they want the port added to git** — not as a nag, as a
decision that is theirs and that nobody has taken yet.
