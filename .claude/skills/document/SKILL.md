---
name: document
description: Write a specification, analysis, technical proposal, or implementation plan as a properly structured document. Use when producing a spec, a design or architecture note, a plan for a module, or an assessment that someone outside this session has to read.
argument-hint: "[what the document is about, e.g. the Connections module plan | a contract-test proposal | the DateTime wire format decision]"
allowed-tools: Read, Glob, Grep, Write, Edit, Bash(git *), Bash(grep *)
---

# Writing a document

$ARGUMENTS

A document is read by someone who was not in the session and cannot ask a follow-up question. That is
the whole design constraint. It must survive on its own.

## First: where does it go?

| It is… | It goes to |
|---|---|
| **How a system actually works.** A finding, a measurement, a correction | the document that owns it, via `/record` and its evidence discipline |
| **Where we got to** | `server-dotnet/docs/handoffs/`, via `/handoff` |
| **A verbatim inventory of a finished module's stores, entities and ports** | `server-dotnet/docs/<module>-surface.md`, in the shape of `appointments-surface.md`. **This is a house convention** — when a module is finished it gets one, and the two that exist are what made parallel work possible |
| **A proposal, a plan, a design note, an analysis** | `server-dotnet/docs/<slug>.md` |

If the document is really a finding wearing a proposal's clothes, use `/record` instead.

**⚠ One of the seven open cross-cutting decisions in `PORT-STATUS.md` may already be the subject.**
Read that section before writing a proposal — the DateTime wire format, the XML-doc warning flood,
the SQL Server NULL-distinctness problem and the missing contract-test suite are all already stated
there with their consequences. A document that re-discovers one of them and does not say so wastes
the reader's trust. Extend the decision; do not restate it.

## Read before writing

**Find out what is actually there before describing it.** Existing patterns, existing ports, existing
conventions. Do not propose a new service where a published port in
`Kernel/Tebrazi.SharedKernel/Abstractions/` already exists for it.

**⚠ Do not invent an API, a response shape, a status code or a field name.** This is enforceable here
in a way it is not on most projects: **the Node handler is the authority**, at a line number, and a
shape you invented is a shape the React client will not accept. If you are writing about an endpoint,
open `server/src/routes/<module>.js` and cite the lines. If it is not in the repository, it does not
exist yet, and the document should say so.

## The section menu

Use the sections this document needs. **Not all of them, every time.** A two-page proposal with ten
empty headings is worse than four honest ones.

| Section | Include when |
|---|---|
| **Purpose** | Always. One short paragraph: why this document exists |
| **Background** | The reader needs context they do not have. Only what they need |
| **Objectives** | There is a target that can be stated as an outcome |
| **Requirements** | Someone will build from this. Split functional and non-functional |
| **Proposed solution** | There is a recommendation. There should be one |
| **Architecture and design** | Components, responsibilities and relationships matter to the reader |
| **The Node behaviour being reproduced** | Always, for anything touching a ported or portable endpoint. File, lines, status codes, response keys, and the order of the error checks |
| **Implementation details** | A developer will pick this up |
| **Validation** | Always, when something will be built. See below — it is not "testing" here |
| **Risks and considerations** | Always. Dependencies, limits, and every assumption made |
| **Acceptance criteria** | Always, when something will be built. Measurable, checkable |

**Order them so the reader can stop early.** Purpose, then the recommendation, then the detail behind
it.

## Writing requirements

Every requirement must be **specific, testable, and understandable on its own**.

Write:

> **R-04.** `GET /api/prescriptions/{id}/pdf` shall respond `200` with `Content-Type: text/html` and a
> body byte-identical to the Node handler's, for a caller who is the prescribing physician.

Not:

> The system should provide appropriate prescription document export.

The first can be checked against a running Node instance. The second cannot, and it will pass review
because nobody can prove it false. Apply the same test to every line: **how would somebody demonstrate
this is met?**

Number requirements so they can be referenced later.

## ⚠ The validation section is not a testing section

**There is no test project anywhere in the .NET solution** — 34 `.csproj`, none of them a test
project, no test framework referenced anywhere. A document that specifies "unit tests covering the
handler" is specifying something that does not exist and has no home to be written into. Say what will
actually be done instead:

> **V-01.** Built with `dotnet build Tebrazi.Backend.sln --no-incremental`; warning count compared
> against the 216 baseline.
> **V-02.** Each endpoint called against `Tebrazi_Dev` with a token that also authenticates against
> Node, and the response body diffed against the Node response for the same request.

If the proposal *is* to build a test suite, say that plainly — a contract-comparison suite run against
both backends is the highest-value missing thing on this project and `PORT-STATUS.md` already says so.

## Layout

- **Short paragraphs**, two to five sentences.
- **Tables for structured comparison**, never for paragraphs.
- **Numbered steps** for anything sequential. Bullets for anything that is not.
- **Consistent terminology.** One name per thing: *endpoint*, *contract*, *chunk*, *audit*, *module*,
  *port*, *store*, *handler*. Do not alternate between "the Node backend" and "the Express server".
- **No walls of text, and no heading for two sentences.**

## Before handing it over

- **Stamp it with the date.** For anything under `server-dotnet/` there is no commit to stamp it
  against — the tree is untracked — so the date and the endpoint count from `PORT-STATUS.md` are the
  only anchors a reader gets.
- **Separate what is known from what is assumed**, visibly, in the document itself.
- **Say what is not covered.** Deliberate exclusions, open questions, anything not verified. A
  document that admits its own edges gets trusted; one that looks complete gets checked.
