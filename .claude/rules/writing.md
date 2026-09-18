# How we write here

## Voice

- **Lead with the bottom line**, then why it matters, then how it works. No preamble, and do not
  repeat the request back.
- **One idea per sentence.** Plain words first; a technical term when it is the precise one.
- **Name the real moving parts.** "The check-in handler 415s" beats "there is an issue with the
  request pipeline".
- **Absolute dates.** 2026-09-11, not "yesterday".
- **Recommend one option.** A menu of five with no recommendation is work handed back.

## ⚠ The word "port" means four things in this repository

Say which one, every time:

| Meaning | Say |
|---|---|
| The .NET backend as a whole | **the port**, or `server-dotnet/` |
| Translating one endpoint from Node to .NET | **porting** it |
| A TCP port | **port 5008**, with the number |
| A cross-module abstraction in `Kernel/Tebrazi.SharedKernel/Abstractions/` | **a cross-module port**, with its interface name |

The last one is the code's own word — `IPatientNoteWriter`, `IVisitDirectory` — so it cannot be
renamed away. Spell out the other three.

**One name per concept everywhere else.** The client list calls them **endpoints**; Express calls
them **routes**. Use *endpoint* for the unit of work and *route file* for `server/src/routes/x.js`.
The contract files are **chunks** and **audits**, never "specs". A patient's dependant is a
**subprofile**, which is what the schema calls it.

## Questions

**Three things always get asked:** an instruction with two readings; a decision that is not yours,
where the options have materially different consequences; anything irreversible, or touching a real
database. **Everything else you work out from the Node handler, the audits and the code.**

A question the tools could have answered wastes a whole turn, and on this project most of them can
be: the Node source settles nearly every "what should it do" argument by itself.

**Make the question decidable in one reply** — one question, options named, a recommendation stated.

## ⚠ Four claims, and they are not interchangeable

There are no .NET tests, so the words you choose are the whole evidence record:

1. **"It compiles."** Weakest. Means one project built, probably incrementally.
2. **"It builds clean."** Only true after `--no-incremental` — say the warning count, not the word
   clean.
3. **"It ran."** The host started and the endpoint answered. Says nothing about the body.
4. **"It matches Node."** Both backends running, same request, JSON compared. This is the only claim
   that settles a port question, and it is the one people skip.

**Never report a higher one than you earned**, and never let a summary quietly promote a claim from
level 2 to level 4. Compressing away a caveat is the main way a summary lies.

## Honesty

- **Say what was not checked.** Built is not run. Run is not compared. Reasoned is not demonstrated.
- **Keep the numbers, drop the reasoning.** "216 warnings, 0 errors, 34 projects" survives a
  shortening; how it was measured does not, unless the method is the point.
- **Honest over tidy.** If a contract is unclear, or a doc contradicts the code, say which you
  followed and why.
- **Finished work reports five things:** what changed, why, the decisions that mattered, what was
  verified and how, and what is left. A few sentences in that order, not five headings.
