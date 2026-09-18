---
paths:
  - "**/server-dotnet/**"
  - "**/docs/port-contracts/**"
---

# The contract is fixed

The same React client calls both backends and switching between them is `VITE_API_URL` and nothing
else. **So the JSON is not yours.** Key names, status codes, the order of the error checks, the shape
of an empty result — all of it is defined by the Node handler and none of it is a design decision
open to you.

**`PROJECT_INFO.md` §4 is the rules list and it is good. §7 is the list of gaps that are deliberate.**
Read both. This file carries the evidence behind them and what they do not say.

## The authority chain

**`server/src/routes/<x>.js` > `audit-*.json` > `chunk-*.json` > every document, including this one.**

`server-dotnet/docs/port-contracts/` holds 8 `chunk-*.json` (one extracted contract per endpoint,
with `nodeLines` like `"L526-L577"`), 3 `audit-*.json` (corrections that **override** the chunks
wherever they disagree), and 4 `surface-*.json` (shared helpers). **audit-2 alone found 27 contract
errors in Appointments** and judged the chunk files not safe to port from unaided.

**The chunks are read alongside the route file, never instead of it** — they cite exact Node line
numbers precisely so you can open the handler and read it end to end before writing anything.

**⚠ These JSON files are extracted output, not authored documents. Editing a chunk is not a
correction** — it is a wrong answer with a longer half-life, because the next person reads it as
evidence. A correction goes in an audit file, or in the code, or in `PORT-STATUS.md`.

## ⚠ A quirk that looks like a bug IS the contract

Verified examples, all live and all deliberate: `GET /api/prescriptions/{id}/pdf` returns
`text/html`. `PUT /api/prescriptions/{id}/sign` writes `CONFIRMED`, not `SIGNED`.
`Appointment.StartTime` is the string `"09:00"` — `TimeOnly` would serialize `"09:00:00"` and break
every comparison the client makes. Booking conflicts are **exact start-time equality**, so 09:00–10:00
does not block 09:30–10:00. `DELETE /api/visits/{id}` does not delete; it sets `status = 'ARCHIVED'`.

**`Math.Round` is not `parseFloat(x.toFixed(n))`** and the difference reaches the response body.
Re-measured 2026-09-11: `43/400` is the double `0.10749999999999999833`, so Node's `toFixed(3)`
gives **0.107** while `Math.Round(43d/400, 3)` gives **0.108**. The ECMA-262 algorithm is already
written — `JsToFixed` at
`Modules/Appointments/Tebrazi.Appointments.Application/UseCases/AppointmentReadUseCases.cs:1333` —
but it is `private static` inside one handler class, so **another module cannot reference it. Copy
it. Do not re-derive it with `Math.Round`.**

**Improving one of these is the most expensive change available on this repository**, because nothing
fails: the build is clean, the endpoint answers, and a page in the live client stops working.

**A divergence is a decision, not a commit.** If Node is genuinely wrong, say so, get a yes, and
record it in the "Deliberate divergences" table in `PORT-STATUS.md`.

## ⚠ NEVER PUT A BLANKET SOFT-DELETE FILTER ON VISITS, APPOINTMENTS OR PRESCRIPTIONS

Measured 2026-09-11: `HasQueryFilter` appears **three times in the whole solution**, all in
`Modules/Patients/Tebrazi.Patients.Persistence/PatientsDbContext.cs:33-35`, on `Allergy`,
`ChronicCondition` and `CurrentMedication`. That is the only place it belongs.

Across the 4,146 lines of the three clinical route files, `softDeleteFilter` is **applied exactly
once** — `visits.js:89`, on the list route only. `GET /api/visits/{id}` is a bare `findUnique`, and
the string `deletedAt` does not occur in `appointments.js` or `prescriptions.js` at all.

A blanket filter would **404 rows the Node backend still serves**, and silently change the `_count`
relation values that Appointments and Prescriptions read from each other. **Filter per query, in the
store method that needs it** — in Visits, `DeletedAt == null` is written into five list queries in
`Tebrazi.Visits.Persistence/Stores/VisitStores.cs` and nowhere else, never onto the context.
`Modules/Visits/Tebrazi.Visits.Persistence/VisitsDbContext.cs:25-40` carries the reasoning in place
of the filter, including that `DELETE /api/visits/{id}` never writes `DeletedAt` at all — the column
exists and nothing in `visits.js` writes it. **This was built wrong once and corrected. Do not
reintroduce it.**

## ⚠ MVC binding traps, each one paid for

- **`[FromBody] X?` does not make a body optional.** Nullability is not consulted, so a
  `Content-Length: 0` request answers `400 {"error":"Validation failed"}` where Express hands the
  handler `{}`. `[FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)]` is on **26 action
  parameters** — Appointments 9, Prescriptions 9, Visits 8, measured 2026-09-11. The live cause is
  in the client: `client/src/pages/ConnectionsPage.jsx:149` calls
  `api.put('/appointments/{id}/check-in')` with no data, axios 1.x then drops `Content-Type`
  entirely, and without `Allow` that check-in 415s. The footer note at
  `APIs/Tebrazi.Api/Controllers/AppointmentsController.cs:517-546` traces it to the axios line.
- **Query parameters bind as `string?`, never `int?` or `DateTime?`.** Node reads them through
  `parseInt(x) || <default>` — no radix, so `"50abc"` is 50, `"0x10"` is 16, and a genuine `0` is
  falsy and becomes the default. `int?` binding returns 400 for every one of those. The port
  reproduces the coercion by hand; `SlotUseCases.cs:937` documents the exact `parseInt` grammar it
  implements. `ClinicsController.cs:54` still takes `int page = 1` — Clinics predates the rule and
  is not the model to copy.
- **Multipart actions need their own `[RequestFormLimits(MultipartBodyLengthLimit = …)]`.** The
  global 10 MB `FormOptions` limit otherwise refuses 10–25 MB audio inside `ReadFormAsync` and the
  handler's own 25 MB gate never runs. Exactly two actions carry it —
  `PrescriptionsController.cs:200` and `VisitsController.cs:364` — both pinned to the same
  `KestrelDefaultMaxRequestBodyBytes` constant.
- **`JsonElement` vs `JsonElement?` is load-bearing.** `JsonElement?` cannot tell an explicit `null`
  from an absent key — both bind to C# null. Non-nullable `JsonElement` distinguishes `Undefined`
  from `Null`. Pick per field from what the Node handler actually distinguishes.
- **Declare literal routes before `{id}` routes**, and never add a `POST /{id}` or `/{id}/{action}`
  catch-all. Either swallows its sibling literal routes, and MVC will not warn.

## Host settings that are contract, not preference

Four things in `APIs/Tebrazi.Api/Program.cs` exist to match Node's bytes. Changing any of them looks
like tidying up:

- **`JavaScriptEncoder.UnsafeRelaxedJsonEscaping` must stay.** The default escapes non-ASCII plus
  `& + < > ' "` as `\uXXXX` where Express emits UTF-8 verbatim. `UnicodeRanges.All` is **not** a
  sufficient substitute — it still escapes `& + <`. Arabic names, specialty-template emoji and one
  U+2014 em dash are all byte-load-bearing.
- **CORS must allow `X-Clinic-Id`.** The axios request interceptor sends it on every call once a
  clinic is active (`client/src/services/api.js:31`). Drop it from `.WithHeaders(...)` and preflight
  fails for the entire app, not for one endpoint.
- **JWT issuer and audience validation stay off unless configured**, because Node signs with neither.
  Setting `Jwt:Issuer` rejects every token the Node backend issued. `ClockSkew` is zero and
  `NameClaimType` is `"displayName"`, reading Node's own payload keys rather than the WS-Federation
  URIs.
- **`InvalidModelStateResponseFactory` is overridden** to emit `{ error, message }` instead of
  ProblemDetails. It falls back to `e.Exception?.Message` because `ModelError.ErrorMessage` is
  `string.Empty`, not null, when the error arrived through `TryAddModelException` — read naively, the
  real reason is discarded.

## The DateTime fidelity fix — landed 2026-09-18

**`DateTime` serialization is pinned to Node's shape.**
`NodeDateTimeJsonConverter` (`APIs/Tebrazi.Common.Api/Serialization/`) writes
`yyyy-MM-dd'T'HH:mm:ss.fff'Z'` for every `DateTime`, and `Program.cs:55` registers it on the MVC
options. Node emits `"2026-09-10T00:00:00.000Z"`; the default `System.Text.Json` behaviour it
replaces wrote `"2026-09-10T00:00:00Z"` and seven digits when the fraction was non-zero.

**This is host settings that are contract, like the encoder above.** Two consequences when you
write an endpoint. **Never hand the serializer a pre-formatted timestamp string** — it bypasses the
converter, which is exactly how `HealthController` came to emit `ToString("O")`'s seven digits.
Return the `DateTime`. And never work around the format per endpoint.

## How you verify any of this

**Nothing automated checks a single claim on this page.** Run both backends, send the same request to
each, and compare the JSON. That is the only evidence that settles a port question — see the four
claims in `writing.md`, and say which one you are making.
