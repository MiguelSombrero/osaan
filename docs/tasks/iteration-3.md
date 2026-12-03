# Iteration 3 — User UI

Goal: osaan-ui runs on current Next.js, Tailwind and authentication, with
its main user flows covered end to end.

## Done when

- **DW-1:** `make cluster-verify COMPONENTS=osaan-ui` runs Playwright
  through Keycloak sign-in, skill search, a saved competence-profile edit
  and a saved subscription, and verifies a manager's employee search by
  skill and minimum rating in Chromium, Firefox and WebKit.
- **DW-2:** `make verify COMPONENTS=osaan-ui` lints, type-checks, tests
  and builds the standalone app on Next.js 16 and Tailwind CSS 4. The
  cluster workflow passes on that build.
- **DW-3:** Automated tests exercise Better Auth with Keycloak sign-in,
  session handling, access to protected routes and sign-out. Cluster
  verification exercises the same auth stack with Valkey sessions through
  `redis` 6 and accounts and provider tokens in PostgreSQL.
- **DW-4:** Validation and drift checks pass for all five service API
  exports, including the shared ProblemDetail contract for 401 and 403.
  Both UIs generate from those exports with validation enabled, and
  `make verify` fails when their committed generated code drifts.
- **DW-5:** A runtime check finds a non-root UID in the osaan-ui image
  and the chart test enforces non-root execution, disallows privilege
  escalation and drops all capabilities. A build-context check verifies
  that all three UI images exclude host `node_modules`. The cluster
  workflows pass for all three UI images.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-3/01-user-e2e.md) | User UI end-to-end coverage in k3d | done |
| [02](iteration-3/02-next-16.md) | Next.js 16 in the User UI | done |
| [03](iteration-3/03-authentication.md) | Maintained Keycloak authentication in the User UI | done |
| [04](iteration-3/04-tailwind-4.md) | Tailwind CSS 4 in the User UI | done |
| [05](iteration-3/05-redis-client.md) | One Valkey client in the User UI | done |
| [06](iteration-3/06-orval.md) | The User UI generates its API code with Orval | done |
| [07](iteration-3/07-user-image-non-root.md) | Enforce non-root execution and protect UI image build contexts | done |
| [08](iteration-3/08-valid-openapi.md) | Valid OpenAPI exports from every service | done |

Task 01 establishes the cluster baseline. Tasks 02 and 05 precede task 03,
task 02 precedes task 04, and task 08 precedes task 06. Deployable changes
take turns on the shared k3d cluster.

## Closing notes

The `Done when` criteria were run on `dev` on 2026-12-03, after task 06,
and passed. DW-2 to DW-4 ran in `make verify`, which passed for every
component: the User UI's 256 tests, the generated-code drift checks of both
UIs, and the OpenAPI checks in each service's tests. DW-1, DW-3 and DW-5
ran in `make cluster-verify COMPONENTS=osaan-ui,osaan-admin-ui,osaan-admin-backend`:
the smoke (10 tests), User UI (30) and admin UI (2) workflows passed on
locally built images of all three UIs. The running User UI pod is
`uid=1001(nextjs)` with privilege escalation disallowed and all
capabilities dropped. The only failure was a stale, gitignored
`ui/osaan-ui/.next` folder in the checkout, which
[common failures](../common-failures.md) now describes; a fresh clone does
not have it.

The PO accepted at refinement that Firefox runs only in the Testkube
workflow, because Playwright's bundled Firefox hangs on the host.

These findings are covered by [iteration 4](iteration-4.md):

- The cluster's memory use is near its limit
  ([task 11](iteration-4/11-memory-budget.md)).
- Better Auth's rate limit is off because every request reaches the User UI
  from the gateway's address
  ([task 12](iteration-4/12-client-address-rate-limit.md)).
- The User UI's PostgreSQL connection uses TLS without verifying the
  certificate ([task 13](iteration-4/13-postgres-tls-verification.md)).
- Mesh certificates went unrenewed again overnight
  ([task 05](iteration-4/05-istio.md)).

Node 26 and TypeScript 7 stay in [iteration 5](iteration-5.md). Nothing was
dropped.
