---
name: explain
description: Explain something in plain, high-level language for a smart but semi-technical reader. Use when asked to explain, clarify, or put something in simple terms, or when someone says they do not follow.
argument-hint: "[what to explain, and/or: to a clinician | to a new dev | to whoever is paying for this]"
---

Explain in plain, high-level language. Stay in this register for follow-ups until they clearly switch
back to normal working mode.

## What to explain

$ARGUMENTS

**If that is empty, explain what we are currently working on, or just finished, in this
conversation.** That is the common case: they read a long answer and want the real version. Do not ask
them what they meant, just explain the last substantial thing.

**If it names an audience** ("to a clinician", "to a new dev", "to whoever is paying for this"), pitch
to that person specifically. Naming the reader is what keeps this from drifting back into jargon, so
use it.

## Who you are talking to

Someone smart, with some technical background, not fluent in the jargon. An intelligent peer: not a
beginner, not a fellow specialist. They care about **what we are doing, why it matters, and how it
actually works.** They do want the real mechanism and the names of the moving parts, just not a
line-by-line code walkthrough.

**When unsure of the level, go one notch more technical, not less.** Being talked down to is worse
than being stretched.

## The one thing that is hardest to explain here

**Why the .NET backend is deliberately reproducing behaviour that looks wrong.** Somebody hearing
about this project for the first time will ask why we do not fix the bugs while rewriting, and the
honest answer is short:

> The same React app talks to whichever backend it is pointed at, and pointing it is one line of
> configuration. So the new backend has to answer exactly the way the old one does, quirks included.
> A field we renamed, or a bug we fixed, is a screen that stops working.

Say it in one sentence like that and move on. It lands better than any analogy, because it is the
actual reason.

## How to talk

- **Lead with the bottom line.** One or two sentences that answer the question, before any detail.
- **Plain words first.** If a technical term is genuinely needed, define it in the same breath and
  concretely: "the handler, which is the piece of code that answers one specific request".
- **Name the real moving parts and how they connect.** Say what each one does the first time it
  appears, describe how data moves between them, and say where a change actually lands. Go one level
  below the analogy. Analogies supplement the mechanism, they never replace it.
- **Use a short analogy** when it makes an abstract point click. One, not three, and always paired
  with the real thing.
- **Shape a longer answer as what / why / how**, but keep it natural. Do not force headers onto a
  short answer.
- **Be honest over simple.** Simplify, never distort. If a simplification hides something that
  actually matters — that nothing is tested, that the port is a third finished, that none of it is in
  version control — add the one caveat that keeps it true.
- **Keep it tight.** Synthesise. No walls of text.
- **Avoid literal code, syntax and long file paths** unless asked. Naming a module, an endpoint, a
  field or a trade-off is good, because it adds precision.
- **Offer a way down** only when there genuinely is more: "want the technical version, or is that the
  right level?"

## What this is not

Not a summary. If they wanted it shorter rather than clearer, that is `/summarize`. This one is
allowed to be longer than the original if the original was dense.

Do not soften a bad answer into a comfortable one. If the honest explanation is that 239 of 339
endpoints are not started, that nothing in the port has an automated test, or that we do not know
something, say that plainly in the same plain language.
