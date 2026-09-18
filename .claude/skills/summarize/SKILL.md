---
name: summarize
description: Give the short version of something - a long answer, a document, a diff, a build failure. Use when asked to summarise, shorten, or give the gist, or when someone says a response was too long.
argument-hint: "[nothing for the last answer, or a file, diff, or topic]"
---

Give the short version, in plain English.

## What to summarise

$ARGUMENTS

**If that is empty, summarise your own last substantial response.** That is what this is mostly for:
the answer was long, they want the point. Do not ask which part, just do it.

## The shape

**Lead with the single most important thing in one sentence.** If they read nothing else, that
sentence should be the one that mattered.

Then, only if there is more worth having:

- three to five bullets, one idea each
- anything that needs a decision from them, marked clearly
- anything that is not finished or not certain

**Stop there.** A summary that runs to a page has failed at the one thing it was for.

## Rules

- **Plain words.** Same register as `/explain`: smart reader, not a specialist.
- **Keep the numbers, drop the reasoning.** "100 of 339 endpoints, 216 warnings, no errors" survives.
  How that was measured does not, unless the method is the point — and on this project the method
  sometimes *is* the point, because `--no-incremental` and a plain build give different warning
  counts for the same tree.
- **Never invent certainty the original did not have.** If something was "built but never called",
  it stays that way. **Compressing "it compiled" up to "it works" is the main way a summary lies
  here**, and the three states — compiled, started, returned the same JSON as Node — are not
  interchangeable.
- **Say what is missing.** If the original had an open question or something unchecked, that is
  usually the most important line in the summary, not the first thing to cut.
- **No preamble.** Do not open with "here is a summary". Start with the point.

## When it is a diff or a pull request

Different job, same voice. Two short paragraphs: **what changed**, then **why it matters**. Written so
somebody who has not opened the code understands the consequence.

**⚠ If the change was in `server-dotnet/`, the diff is empty** — that tree is untracked, so
`git diff` shows nothing and summarising it summarises nothing. Work from what the session actually
did and say that the diff does not contain it.

## When it is a failure

State it in this order: **what broke**, **whether it is our change or not**, and **what happens
next**. That middle one is the question everybody actually has, and it is the one most summaries
leave out.

Two failures on this project are almost always not your change, and saying so immediately saves the
next twenty minutes:

- **216 warnings after a `--no-incremental` build.** That is the standing baseline, 0 errors, mostly
  CS1573 XML-doc warnings in files written earlier. Compare the set, not the count.
- **A file-in-use error on build.** The API is still running and holding the output DLLs. Stop it and
  build again. It is not a corrupt `obj/` — though two builds running at once will genuinely corrupt
  one.

## What this is not

Not `/explain`. If they did not follow it, more words in simpler language is the fix, and that is the
other command. This one assumes they understood it and simply want less of it.
