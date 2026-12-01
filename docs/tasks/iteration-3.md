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
| [01](iteration-3/01-user-e2e.md) | User UI end-to-end coverage in k3d | in-progress |
| [02](iteration-3/02-next-16.md) | Next.js 16 in the User UI | refined |
| [03](iteration-3/03-authentication.md) | Maintained Keycloak authentication in the User UI | refined |
| [04](iteration-3/04-tailwind-4.md) | Tailwind CSS 4 in the User UI | refined |
| [05](iteration-3/05-redis-client.md) | One Valkey client in the User UI | refined |
| [06](iteration-3/06-orval.md) | The User UI generates its API code with Orval | refined |
| [07](iteration-3/07-user-image-non-root.md) | Enforce non-root execution and protect UI image build contexts | refined |
| [08](iteration-3/08-valid-openapi.md) | Valid OpenAPI exports from every service | refined |

Task 01 establishes the cluster baseline. Tasks 02 and 05 precede task 03,
task 02 precedes task 04, and task 08 precedes task 06. Deployable changes
take turns on the shared k3d cluster.
