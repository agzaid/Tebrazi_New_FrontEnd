---
name: walkthrough
description: Explain how a part of this system fits together - the real components, how a request moves through them, and where a change lands. Use when someone is new to the codebase, when explaining an area before changing it, or when working out how the Node and .NET sides correspond.
argument-hint: "[what to walk through, e.g. the prescription refill flow | how auth works across both backends | what happens when a visit is archived]"
allowed-tools: Read, Glob, Grep, Write, Bash(git *), Bash(grep *)
---

# Walking through a subsystem

$ARGUMENTS

**Goal: a working mental model in a couple of minutes.** Not a file listing, not a tour of every
class. Somebody should finish it able to guess correctly where a change would go.

If no subject was given, ask which one — "the whole of Tebrazi" is too big to be useful and the
answer would be shapeless.

## ⚠ There are two implementations of almost everything

This is what makes a walkthrough here different from anywhere else. Before describing anything,
decide which of these the subject is, and say so in the first line:

- **A Node-only area** — anything in the 239 endpoints not yet ported. Walk `server/src/routes/`.
- **A ported area** — one of the 100. **Walk both sides**, because the correspondence *is* the
  architecture: the Node handler, the .NET module that reproduces it, and where the contract between
  them is pinned (`docs/port-contracts/chunk-*.json` at the exact `nodeLines`, corrected by
  `audit-*.json`).
- **Shared infrastructure** — the mediator, `BaseDbContext`, the exception middleware, auth. One
  implementation, and it is worth knowing that the *shape* is often dictated by what Node does.

## Find out first, then explain

Read the code before describing it. **Do not describe the architecture the folder names imply** — on
this repository the folder names are honest but the documents are not always: `README.md` §5
prescribes a use-case layout only one module of eight follows, and §7's port number is wrong.

Say when something is inferred rather than observed.

## The shape of a good walkthrough

**1. One paragraph: what this thing is for.** In terms of what it does for a clinic, a physician or a
patient, not its stack.

**2. Five to twelve components, no more.** Each with what it does, in one line, in plain words.
Twelve is the point at which a reader stops holding it in their head. If it needs more, the subject
was too big — narrow it and say so.

**3. A diagram.** A mermaid `flowchart` for how the pieces connect, or `sequenceDiagram` for a flow
that matters. Label the arrows with *what moves* — the JSON key, the id, the claim — not just
direction. One diagram that is read beats three that are skimmed.

**4. One real path, traced end to end.** Pick something concrete and follow it with the actual file
names. On the .NET side the path is always the same five hops and naming them is most of the value:

> controller action → `Send(new XCommand(...))` → the in-house `Mediator` resolving
> `IRequestHandler<XCommand, XResponse>` by type → the handler → an EF store on the module's
> DbContext. Errors are **thrown**, not returned, and `ExceptionHandlingMiddleware` turns them into
> the JSON body. There is **no response envelope** — the payload sits at the top level because the
> React client reads it there.

**5. Where a change lands.** For two or three likely tasks, say which file you would touch. This is
what makes it useful rather than decorative.

**6. What is surprising.** The things that would take somebody a day to discover. In this area they
are usually one of: a Node quirk that is load-bearing on the client, a place the port deliberately
differs (the `PORT-STATUS.md` divergences table), or a cross-module read that goes through a port in
`Kernel/Tebrazi.SharedKernel/Abstractions/` rather than the obvious direct dependency — **no module
injects another module's DbContext, and that constraint is what keeps the boundaries real.**

If the subject reaches a module that has not been ported, say so rather than describing the
interface as though it works. **Five cross-module writer ports are published and deliberately
unimplemented** — `IInventoryDeductionWriter`, `IMedicationReminderScheduler`, `IPatientNoteWriter`,
`IPaymentWriter`, `IWaitingQueueWriter`, each bound to a logged no-op in
`Kernel/Tebrazi.Infrastructure.Shared/Placeholders/`. A flow that ends at one of those ends nowhere,
and `PORT-STATUS.md` lists what each one silently skips.

## Writing it

- **Plain words, defined in the same breath.** "The store, which is the class that actually runs the
  EF query."
- **Name the real moving parts.** Analogies supplement the mechanism, they never replace it.
- **Honest over tidy.** If two modules do the same thing differently — and Identity does several
  things differently from the other seven, being the oldest — say that rather than drawing a clean
  boundary that is not there.

## Output

Write it to `server-dotnet/docs/walkthroughs/<subject>.md` so it survives the session, and give the
short version in the conversation.

Mermaid renders in a published page, so if they want to share it with somebody non-technical, offer
to publish it rather than sending a markdown file.

**Say when it was accurate.** Put the date at the top, and the endpoint count from `PORT-STATUS.md`
if the subject is the port itself. **⚠ There is no commit to stamp it against** for anything under
`server-dotnet/` — that tree is untracked — so the date is the only anchor the reader gets, and a
walkthrough that quietly ages is worse than none.
