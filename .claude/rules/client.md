---
paths:
  - "**/client/**"
  - "**/*.jsx"
---

# The client talks to both backends

React + Vite. **`VITE_API_URL` is the entire switch** between Node and the .NET port. Measured
2026-09-11: `client/.env` says `http://localhost:5008/api` (the .NET host), `client/.env.example`
says `http://localhost:3000/api` (Node), and `client/src/services/api.js:13` falls back to Node when
the variable is absent. `.env` is gitignored, so what a given machine points at is invisible to git.

## ⚠ THE CLIENT MUST NOT KNOW WHICH BACKEND IT IS TALKING TO

That is the design, and it is what makes the port checkable at all.

**So a change here that adapts to a .NET response shape does two bad things at once**: it breaks the
same page against Node, and it hides the port defect that prompted it. If a component needs changing
to work against `server-dotnet/`, the .NET side is wrong. Fix it there — see `port-contract.md`.

Responses are read at the top level (`res.data.patients`, not `res.data.data.patients`). There is no
`{ success, data }` envelope on either backend, deliberately.

## Two request headers that are load-bearing

`X-Clinic-Id` is set in **two** places and both must keep working:

- the axios request interceptor, from `localStorage` on every call — `client/src/services/api.js:31`;
- `api.defaults.headers.common` when the active context changes —
  `client/src/contexts/UserContextProvider.jsx:93` and `:111`, cleared at `:95` and `:105`.

The .NET host names it explicitly in its CORS allowed headers. Rename it on one side and preflight
fails for the whole application, not for one endpoint.

**⚠ `api.put(url)` with no data sends no `Content-Type`.** axios 1.x strips the header when there is
no body — `ConnectionsPage.jsx:149`, the check-in call, is the live case. Node treats it as `{}`;
ASP.NET answers 415 unless the action carries
`[FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)]`. **Do not "fix" the client call** by
sending an empty object — it works correctly against production Node, and 26 action parameters in the
port already accommodate it.

## ⚠ The service worker can serve you a build you did not make

`client/public/sw.js` caches under `CACHE_NAME`, currently `tebrazi-v3`. It was cache-first for JS and
CSS until commit `30915be`, which produced `ChunkLoadError` loops after every deploy because a cached
`index.html` referenced chunk filenames that no longer existed. It is network-first for JS and CSS
now, cache-first only for images and fonts.

**Bump `CACHE_NAME` in the same change whenever you alter what is cached**, and when a page behaves
like the code you are reading is not the code that is running, clear caches and unregister the worker
before debugging anything else. `client/src/main.jsx` already does both on its Reload App path.

## Finding where a response shape is consumed

Before changing an endpoint on either backend, find every call site. The pages read fields directly,
so a renamed key fails at render time with no error anyone sees until a user opens that page.

```bash
grep -rn "api\.\(get\|post\|put\|patch\|delete\)(\`\?/appointments" client/src
```
