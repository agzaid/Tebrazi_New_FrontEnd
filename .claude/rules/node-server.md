---
paths:
  - "**/server/**"
---

# The Node backend is in production, and it is the specification

Node + Express + Prisma + PostgreSQL. 32 route files in `server/src/routes/`, **20,474 lines**
measured 2026-09-11 — `connections.js` 1,818, `auth.js` 1,606, `appointments.js` 1,559,
`patients.js` 1,531, `visits.js` 1,442, `clinics.js` 1,341, `prescriptions.js` 1,145.

**Most visits here are to read, not to write.** `server-dotnet/` is being written against these
bytes, so reading a handler end to end is the normal, correct way to answer "what should the port
do". Find the routes with:

```bash
grep -nE "^router\.(get|post|put|patch|delete)\(" server/src/routes/visits.js
```

## ⚠ Changing a route here silently invalidates a ported endpoint

Nothing links the two sides. No test, no type, no generated client — **100 endpoints in
`server-dotnet/` were written to match handlers in this directory and nothing will tell you when one
of them stops matching.** If you change a response shape, a status code or the order of an error
check, say in the same breath which .NET module it invalidates, and record it. Editing a route and
saying nothing is how a port defect gets created by someone who never opened the port.

## Things about this side that the port cannot copy

- **PostgreSQL, not SQL Server.** Unique-index NULL semantics differ: `PatientNote`'s
  `@@unique([physicianUserId, patientUserId, subprofileId])` with an always-NULL `subprofileId` is
  fine here (Postgres treats NULLs as distinct) and collides on SQL Server. It needs a filtered index
  when PatientNotes is ported — open decision #4 in `server-dotnet/docs/PORT-STATUS.md`.
- **A global XSS sanitizer runs before every handler** — `sanitizeValue` at
  `server/src/index.js:55-81`, after the body parsers. It strips `on\w+=` from every request string,
  so `"onset = 3 days ago"` loses text before any handler sees it, and a value that sanitizes to
  `""` is stored as NULL. It is **not ported**, so stored prose differs byte-for-byte on every write
  endpoint. Reproducing it is a pipeline-wide decision, not a per-endpoint one.
- **Rate limiting exists here** — `express-rate-limit`, 100 requests per minute per IP, optionally
  Redis-backed — and does not exist in the port. There is no 429 on the .NET side at all.
- **`cacheMiddleware` caches 11 GETs for 15 or 30 seconds with no invalidation anywhere.** The port
  is strictly fresher, which cannot break the client. Do not port the cache to "match".

## ⚠ One route file is not in git

`server/src/routes/intakeForm.js` is untracked — 32 route files on disk, 31 tracked, measured
2026-09-11. Anyone working from a clone does not have it, and neither does anything reading the
GitHub remote. It is the one file here where "read the Node source" and "read the repository" give
different answers.

## The only automated tests in this repository live here

`server/tests/` holds 8 Jest files — `auth`, `auth-middleware`, `health`, `lib`, `metrics`,
`middleware`, `requireUserType`, `roleGuard`. **They test Node. They say nothing about the port**, and
the .NET solution has no test project at all. "The tests pass" is a sentence that means something on
this side of the repository and nothing on the other. Say which side you mean.
