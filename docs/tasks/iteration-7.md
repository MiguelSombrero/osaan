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
| [06](iteration-7/06-dead-code-doc-drift.md) | Dead code and doc drift | refined |
| [07](iteration-7/07-vulnerability-scanning.md) | Vulnerability scanning of dependencies and images | done |
| [08](iteration-7/08-sign-in-rate-limit.md) | Rate limiting on the admin sign-in routes, and the open CodeQL alerts | done |
| [09](iteration-7/09-kiali-traces.md) | Kiali finds the mesh's traces | done |
| [10](iteration-7/10-platform-small-fixes.md) | Platform small fixes | done |
| [11](iteration-7/11-app-registry.md) | One app registry | done |
| [12](iteration-7/12-bff-session-contract.md) | One session and renewal contract for both BFFs | done |
| [13](iteration-7/13-skill-delete-races.md) | Skill cache and delete races | done |
| [14](iteration-7/14-pod-security-enforced.md) | Pod Security `restricted` enforced on `osaan-dev` | done |
| [15](iteration-7/15-reloader.md) | Pods restart when a Secret changes | done |
| [16](iteration-7/16-prometheus-client.md) | The admin backend's metrics on a maintained client | needs-refinement |
| [17](iteration-7/17-removed-app-image-tag.md) | A removed or renamed app does not stop the Build workflow | needs-refinement |
| [18](iteration-7/18-refresh-race.md) | A replica that loses the token refresh race keeps the session | needs-refinement |
| [19](iteration-7/19-sign-out-e2e-flake.md) | The sign-out e2e test passes without a retry | needs-refinement |
| [20](iteration-7/20-unmocked-request-fails.md) | An unmocked request fails the UI test that sends it | needs-refinement |
| [21](iteration-7/21-keycloak-client-secret-sync.md) | A changed client secret reaches Keycloak on sync | needs-refinement |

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
