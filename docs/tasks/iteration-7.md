# Iteration 7 — Code review polish

Goal: the COULD findings of the code review of 2026-12-05 are fixed or
dropped with a reason, so nothing from that review is left undecided. The
findings that came up since (image scanning, rate limiting, Kiali's traces,
Pod Security, restarts on Secret changes, a deprecated metrics library) are
closed the same way.

The PO held the review's COULD bundles for this iteration at iteration 6's
refinement ("Hold for iteration 7"). The finding IDs (AR = across
components, MS = microservices, AU = admin UI, UI = osaan-ui, PL = platform)
refer to the review report. Each task file restates what its findings say,
checked against the code on 2026-12-06. Some findings were already fixed by
iteration 6, and the task files say which.

The review's "Platform small fixes" bundle is four tasks (10 to 13),
decided by the PO at refinement on 2026-12-06 ("Four tasks"): one PR each,
and iteration 8 waits only on the app registry.

## Done when

- **DW-1:** Both UIs answer with `X-Content-Type-Options`, `Referrer-Policy`
  and a CSP `frame-ancestors`, and without `X-Powered-By`. Neither loads
  anything from Google Fonts. The admin UI's nginx serves gzip and
  cache headers, and no admin UI chunk exceeds 500 kB.
- **DW-2:** Keycloak's database connection verifies the server certificate,
  and the keycloak namespace is in the mesh. The services and BFFs reach
  Keycloak's back channel through its in-cluster Service, not the ingress
  gateway. The admin backend's sign-in routes are rate limited, and no
  CodeQL alert is left open without a decision.
- **DW-3:** A 4xx is logged once, as a warning without a stack trace, and a
  5xx once, with its stack. No app runs at TRACE or DEBUG in the cluster.
  Kiali's Traces tab shows traces for the Osaan services.
- **DW-4:** Both UIs pass their keyboard and screen-reader checks: no nested
  interactive controls, no control that only appears on hover, comboboxes
  with their ARIA roles, and navigation as links. Every visible text is
  translated, MUI included, and the chosen language survives a reload. The
  admin skill list keeps its rows while loading, sends one request per
  search, and accepts only valid names and URL state.
- **DW-5:** Both BFFs answer a session that cannot be renewed in the same
  way and look the session up once per request. A skill that is deleted
  while it is read or rated leaves no stale cache entry and no orphan
  competence.
- **DW-6:** One app registry lists the Osaan apps, and every script,
  workflow and ApplicationSet reads it. The unused code, configuration and
  dependencies the review found are gone, and the READMEs and architecture
  doc say what the code does. The small platform fixes are in, each with
  its check.
- **DW-7:** Dependency and image vulnerabilities show in the Security tab,
  from every build and a weekly scan of the running images. A fixable HIGH
  or CRITICAL finding in a dependency fails the pull request. Security
  updates arrive from Renovate outside the Monday window.
- **DW-8:** `osaan-dev` enforces Pod Security `restricted`. A changed Secret
  restarts the pods that read it, with no manual step.
- **DW-9:** The admin backend's `/metrics` comes from a maintained client
  library, and the cluster's Prometheus still scrapes it.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-7/01-security-headers.md) | Security headers and static delivery in both UIs | done |
| [02](iteration-7/02-keycloak-traffic.md) | Keycloak traffic verified and off the public gateway | done |
| [03](iteration-7/03-logging.md) | Logging that helps | done |
| [04](iteration-7/04-accessibility-translation.md) | Accessibility and translation polish | done |
| [05](iteration-7/05-admin-skill-list.md) | Admin skill list details | done |
| [06](iteration-7/06-dead-code-doc-drift.md) | Dead code and doc drift | done |
| [07](iteration-7/07-vulnerability-scanning.md) | Vulnerability scanning of dependencies and images | done |
| [08](iteration-7/08-sign-in-rate-limit.md) | Rate limiting on the admin sign-in routes, and the open CodeQL alerts | done |
| [09](iteration-7/09-kiali-traces.md) | Kiali finds the mesh's traces | done |
| [10](iteration-7/10-platform-small-fixes.md) | Platform small fixes | done |
| [11](iteration-7/11-app-registry.md) | One app registry | done |
| [12](iteration-7/12-bff-session-contract.md) | One session and renewal contract for both BFFs | done |
| [13](iteration-7/13-skill-delete-races.md) | Skill cache and delete races | done |
| [14](iteration-7/14-pod-security-enforced.md) | Pod Security `restricted` enforced on `osaan-dev` | done |
| [15](iteration-7/15-reloader.md) | Pods restart when a Secret changes | done |
| [16](iteration-7/16-prometheus-client.md) | The admin backend's metrics on a maintained client | done |
| [17](iteration-7/17-removed-app-image-tag.md) | A removed or renamed app does not stop the Build workflow | done |
| [18](iteration-7/18-refresh-race.md) | A replica that loses the token refresh race keeps the session | done |
| [19](iteration-7/19-sign-out-e2e-flake.md) | The sign-out e2e test passes without a retry | done |
| [20](iteration-7/20-unmocked-request-fails.md) | An unmocked request fails the UI test that sends it | done |
| [21](iteration-7/21-keycloak-client-secret-sync.md) | A changed client secret reaches Keycloak on sync | done |

**Order.** Tasks that edit the same files go one after another:

1. Independent, first: 01, 02, 03, 04, 07, 08, 09, 14, 16.
2. After 04: 05 (both edit the admin skill list).
3. After 08: 12 (both edit the admin backend's sign-in routes).
4. After iteration 6's tasks 15 and 16: 13 (all edit `CompetenceService`
   and `CompetenceIntegration`).
5. 11 before 10, 15 and 17, which touch the lists it replaces and the chart.
6. Last, 06, so its sweep also finds what the others leave unused.
7. 16 to 21, refined on 2026-12-09 while 06 was under way: independent of
   one another and of 06, any order.

## Closing notes

The `Done when` criteria were run on `dev` (`de30f791`) on 2026-12-10, on a
cluster deleted and created again. `make verify` passed every component.
`make cluster-status` passed, and smoke (10 tests), the admin e2e (4) and
the osaan-ui e2e (44) passed, none flaky.

- **Seen running:** both UIs' security headers, no Google Fonts reference,
  gzip and immutable cache headers on the admin assets, and no admin chunk
  over 500 kB (DW-1); Keycloak in the mesh, `sslmode=verify-full`, the
  services and BFFs pointed at Keycloak's in-cluster Service with only
  browser traffic through the gateway, the sign-in routes answering 429
  after 120 requests a minute, and no open CodeQL alert (DW-2); no DEBUG or
  TRACE line, no stack trace in the services' logs after the e2e run, and
  Kiali's traces API answering for all seven apps (DW-3); the admin
  language surviving a reload (DW-4); seven Applications generated from
  `apps.json` and Valkey refusing an unauthenticated request (DW-6);
  Dependabot alerts and push protection on, a passing scan of the seven
  images, Renovate's `[SECURITY]` pull requests outside its Monday window
  (DW-7); `restricted` enforced, and a changed Secret replacing the pod
  within 5 s (DW-8); Prometheus scraping the admin backend, including a
  metric only the new client serves (DW-9).
- **Shown by tests only:** the screen-reader and keyboard checks, the
  skill list and the translations (DW-4); the session contract and the
  delete races (DW-5); the dead-code sweep (DW-6); that a fixable HIGH or
  CRITICAL fails a pull request, which the task 07 branch showed with a
  planted pin, and the weekly cron, which had not fired yet (DW-7); a
  changed client secret reaching Keycloak (DW-8). A 4xx and a 5xx logged
  once (DW-3) was not seen either: no request that reaches a service's
  error handler can be sent without signing in.
- **DW-7:** the Security tab holds about 250 open Trivy findings in the
  images and lockfiles, about 85 of them HIGH, mostly base-image packages.
  Task 07 decided they are reported, not fixed.
- The hosts above are the `.local` ones of this commit; iteration 8 task 07
  renames them.

On 2026-12-10 the PO saw these results and closed the iteration ("Go, as
proposed"). The findings the tasks left were decided so:

- osaan-ui's home page offers "Sign in" while Valkey is down (task 12).
  Dropped by the PO.
- The original sign-out e2e flake (task 19) was never reproduced; the fix
  stops a real bug, a stale Keycloak logout hint. Dropped: the cause is
  unproven and the test passed 44 of 44 on the new cluster. Reopen it if the
  test flakes again.
- osaan-ui is on MSW 2 and the admin frontend on MSW 3. Left as is by the
  PO.
- The Firefox DNS preference in `e2e/playwright.config.ts` serves host runs
  only. Kept; `docs/common-failures.md` has the symptom.
- A tab left open across a redeploy needs a reload (tasks 01 and 04).
  Dropped: the error text says to reload.
- The tunnel port reaches every port of Keycloak's pod (task 02). Dropped:
  with `cache: local` nothing listens there. Its revert steps and the left
  Secret `keycloak-tls` matter only on an old cluster. Dropped.
- The admin backend's `/api/login` and rate limiter answer problem+json to a
  page navigation (task 05). Dropped.
- The admin skill search sends surrounding spaces, so `"  agile  "` finds
  nothing (task 05). Dropped: an admin typing a space.
- Every image already has fixable HIGH findings, transitive npm and Maven
  findings may need `npm update` by hand, and a new CVE fails every open
  pull request through the devDependency gate (task 07). Dropped: decided
  in the task.
- `lifecycle.test.js`'s SIGTERM drain flaked once under load (task 08).
  Dropped: it is in `docs/common-failures.md` and passed here.
- The graph's trace link uses `jaeger.local` (task 09). Left to
  [iteration 8 task 07](iteration-8/07-dev-hosts.md), which renames the
  hosts.
- skill-catalog's Valkey user may run `KEYS`; the Valkey chart insists on a
  `default` user; `retry` covers failed syncs only (task 10). Dropped:
  dev data, and no secret can be read.
- competence-matching has the check-then-save race for subscriptions, and a
  one-query window stays in the skill cache (task 13). Dropped: a
  subscription for a deleted skill never fires, since IDs are not reused.
- The Pod Security test copies istiod's waypoint settings and cannot see
  operators' pods (task 14). Dropped: an Istio upgrade shows in the cluster,
  and `restricted` held on the new cluster.
- A Secret changed while Reloader is down restarts nothing (task 15).
  Dropped: Reloader's default.
- `npm run format:check` warns on six admin-backend files (task 16).
  Dropped: formatting is not a gate.
- A refresh token Keycloak rejects takes 5 s to end the session (task 18).
  Dropped: accepted at refinement.
- No permanent test of the unmocked-request check; a late request fails the
  next test (task 20). Dropped: a test that must fail cannot sit in the
  suite.
- Unused exports in Orval's `generated/`, starters that `dependency:analyze`
  calls unused, and the review's PL-21 (its file was not named; the stale
  realm URIs are gone) (task 06). Dropped: generated code.
- Three lists stay hand-written: the admin e2e trigger, `verify.mjs`'s UI
  checks and the edit hook's linted packages (task 11). Dropped: a test holds
  the triggers to the registry.
- osaan-ui's guard checks only for a session cookie, so a dead session with
  invalid input gets 400 before 401, and its problem bodies have no
  `instance` (task 12). Dropped.
- A client secret is changed in two SOPS files, and Reloader may restart the
  UI a moment before the Job has run (task 21). Dropped: the README says so.
