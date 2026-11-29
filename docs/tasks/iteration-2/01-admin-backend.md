# Task 01: The admin backend is fully tested and on current libraries

- **Status:** needs-refinement
- **Iteration:** [2](../iteration-2.md)
- **Covers:** DW-1, DW-2, DW-5

## Why

The Express backend in `ui/osaan-admin-ui/backend/` has three `node:test`
files, added in iteration 1: proxying with sign-in off, a dead skill catalog
answering 503, and a sign-in round trip against a stand-in Keycloak. With
sign-in on, nothing tests that `/api/*` is protected, that the access token
is sent downstream, that an expired token is refreshed, that sessions are
kept in Valkey, or that `/metrics` and the error handler answer as they
should.

Signed out, `/api/v1/skills` answers a 302 to Keycloak's sign-in page
instead of a status the SPA can act on (seen in k3d on 2026-11-29).

The libraries it runs on are majors behind:

| Package | Today | Registry on 2026-11-29 |
|---|---|---|
| OpenTelemetry JS (`resources`, `exporter-zipkin`, `propagator-b3`, SDK) | 1.x, instrumentations 0.54 | 3.1.1, `sdk-node` 0.301.2, instrumentations 0.83.1 |
| `express-openid-connect` | 2.19 | 3.4.0 |
| `redis` | 5.9 | 6.4.0 |
| `connect-redis` | 9.0 | 11.0.0 |
| `dotenv` | 17 | 18.0.10 |

Tracing does reach Jaeger: spans from service `osaan-admin-backend` are
there. But 182 of the last 200 traces are `/health` probes, and no trace
joins the backend with skill-catalog-service. The backend propagates B3
headers only, while the services' Micrometer tracing defaults to W3C.

## Scope

- Tests first, on the code as it is:
  - sign-in on: a signed-out request to `/api/*` is refused, a signed-in
    one reaches the skill catalog with the user's bearer token, and an
    expired token is refreshed before the call
  - a failed refresh, `/api/user` with and without a session, and
    `/api/logout`
  - sessions with Redis on: the session is written to Valkey and read back
    on the next request
  - `/metrics` serves Prometheus text; the error handler answers
    problem+json and hides internal detail outside development
- Then each library above to its current major through
  `upgrade-component`, one major at a time, with the same tests passing
  before and after. `express` and the other dependencies move to their
  current minor.
- Signed out, every `/api/*` route except `/api/login`, `/api/logout` and
  `/api/user` answers 401 problem+json, and so does a request whose token
  refresh fails. The SPA shows its existing "unauthorized" alert for it,
  and `RequireRole` still sends a signed-out user to sign-in.
- Tracing: one signed-in skill request shows in Jaeger as one trace with
  spans from both `osaan-admin-backend` and `skill-catalog-service`, and
  `/health` and `/metrics` requests make no spans.
- Unused devDependencies (`eslint-plugin-react`, `eslint-plugin-react-hooks`,
  `eslint-plugin-jsx-a11y`, `eslint-plugin-import`) are removed.
- The backend's `CLAUDE.md` section and README say how to run its tests.

## Constraints

- Tracing keeps exporting to Jaeger's Zipkin endpoint. The move to OTLP
  is made with the Collector decision in [iteration 4](../iteration-4.md)
  task 10, so the exporter changes once (decided at iteration 1
  refinement).
- ESLint itself moves to 10 in [task 04](04-vite-vitest-eslint.md), for
  both the frontend and the backend.
- **Signed out (binds tasks 01 and 05):** a signed-out or failed-refresh
  `/api/*` call answers 401 problem+json with type
  `https://problems.osaan.fi/unauthorized`, not a 302 to Keycloak. Decided
  by the PO at refinement.
- The Valkey session test starts a real Valkey with Testcontainers for Node
  (`testcontainers`, a new devDependency), on the `valkey/valkey` image
  and tag Compose and k3d run. Decided by the PO at refinement.
- `NODE_TLS_REJECT_UNAUTHORIZED=0` in the k3d values stays; it is replaced
  for both UIs in [iteration 4](../iteration-4.md) task 8 (decided by the
  PO at refinement).

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=admin-backend` runs a test for each item in
      the Scope's test list, and they pass
- [ ] Removing `authMiddleware` from the `/api` routes makes a test fail
- [ ] A signed-out `GET /api/v1/skills` answers 401 problem+json in a test
      (today it answers 302)
- [ ] `npm ls` in `ui/osaan-admin-ui/backend` shows `@opentelemetry/sdk-node`
      0.301 or later, `express-openid-connect` 3, `redis` 6 and
      `connect-redis` 11
- [ ] A test fails if the backend sends no trace context header the
      skill catalog reads
- [ ] `make cluster-verify COMPONENTS=osaan-admin-backend` passes, and
      Jaeger then holds one trace with spans from both `osaan-admin-backend`
      and `skill-catalog-service` for a signed-in `GET /api/v1/skills`
