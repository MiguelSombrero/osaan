# Task 13: Admin backend as one allowlisted streaming proxy

- **Status:** needs-refinement
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-4

## Why

The admin backend (`ui/osaan-admin-ui/backend/`) has one hand-written
Express route for each service operation (`routes/skills.js`,
`routes/adminSkills.js`), all against one hard-wired `TARGET_API`
(`config/env.js:21`). The planned Employees page needs employee-service,
which means more config and more copied routes.

The proxy (`services/proxyService.js`) loses things on the way:

- it buffers and re-serializes bodies, and turns
  `application/problem+json` into `application/json`;
- it drops a 201's `Location`;
- it sends an array query as `sort[]=`, which Spring ignores;
- an unknown `/api/*` path gets Express's HTML "Cannot GET".

`server.js:24-26` mounts the auth and token middleware twice for every
admin route.

The process around the proxy has gaps too:

- **No shutdown handling.** Node runs as PID 1 (`backend/Dockerfile:11`)
  with no SIGTERM handler, so every rollout waits the 30 s grace period
  before a SIGKILL, with `Recreate` in front of it. The OpenTelemetry SDK's
  buffered spans and the Redis client are never closed.
- **A known fallback secret.** `middleware/session.js:10` falls back to
  `"dev-secret"`, from which the session cookie keys are derived.
- **A hidden error class.** A failed create in
  `frontend/src/skill/components/SkillForm.tsx:47-54` becomes an unhandled
  promise rejection, and `frontend/src/setupTests.ts:89-105` globally hides
  that class of error in tests.
- **Noisy logs.** `morgan('dev')` logs ANSI-coloured text and every probe
  in production.
- **Dead config.** CORS (both origins are the same), `cookie-parser`,
  express-openid-connect's duplicate `/login` and `/logout` routes, the
  nginx `/api/` location (k3d routes `/api/` straight to the backend), and a
  `.dockerignore` that ships `test/` and `.env.development` in the image.

## Scope

- **One proxy.** The backend proxies by a table of allowed path prefixes,
  each mapped to its service. Today that is skill-catalog for `/v1/skills`
  and `/v1/admin/skills`; adding a service is one line. It streams the
  request and response. It forwards method, raw query and body, and
  returns status, `Content-Type`, `Location` and the body unchanged. It
  injects only `Authorization`. An unlisted path answers 404 problem+json.
  The middleware runs once per request.
- **Clean shutdown.** On SIGTERM the server stops accepting connections,
  finishes in-flight requests, flushes tracing and closes Redis, then
  exits.
- **No fallback secret in production.** Without `SESSION_SECRET` in
  production, the backend refuses to start.
- **Real errors in tests.** A failed create is handled in the form, and the
  `unhandledRejection` override in `setupTests.ts` is removed.
- **Useful logs.** Request logs are one JSON line per request with the
  trace id, skipping `/health` and `/metrics`.
- The dead config listed above is gone.

## Constraints

- **Node's built-in fetch, no new dependency.** Decided by the PO at
  refinement ("Node's built-in fetch"). Stream with Node 26's `fetch`
  (undici). axios is removed if nothing else uses it.
- [Task 03](03-bff-path-parameters.md)'s guarantee and its test carry
  over: no encoded `../` leaves its allowed prefix.
- [Task 04](04-admin-ui-safety.md)'s ADMIN check and 404 stay in front of
  the proxy.
- The existing proxy timeout (30 s) and the 503 for an unreachable
  upstream stay.

## Open questions

**None.**

## Acceptance criteria

- [ ] Backend tests against the stand-in upstream:
      - `?sort=name,desc&sort=id,asc` arrives as two `sort` parameters;
      - a 201's `Location` and a problem+json `Content-Type` come through
        unchanged;
      - an unlisted `/api/v1/employees` answers 404 problem+json.

      They fail today. `npm test` in `ui/osaan-admin-ui/backend`
- [ ] A backend test: SIGTERM ends the process within a few seconds, after
      an in-flight request completes. It fails today. Same command
- [ ] A backend test: production start-up without `SESSION_SECRET` exits
      with an error. It fails today. Same command
- [ ] Frontend tests pass with the `unhandledRejection` override removed.
      `npm test` in `ui/osaan-admin-ui/frontend`
- [ ] `make cluster-verify COMPONENTS=osaan-admin-ui,osaan-admin-backend`
      passes the admin e2e workflow, and a rollout of the backend completes
      without waiting out the grace period
