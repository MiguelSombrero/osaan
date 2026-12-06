# Iteration 7 — Code review polish

Goal: the COULD findings of the code review of 2026-12-05 are fixed or
dropped with a reason, so nothing from that review is left undecided.

The PO held these for this iteration at iteration 6's refinement ("Hold for
iteration 7"). The finding IDs (AR = across components, MS = microservices,
AU = admin UI, UI = osaan-ui, PL = platform) refer to the review report,
whose details are restated in each task file when this iteration is
refined.

## Tasks

Not yet refined. One line each:

- **Security headers and static delivery** (AU-16, AU-17, UI-14): CSP
  `frame-ancestors`, `X-Content-Type-Options` and `Referrer-Policy` in both
  UIs, no `X-Powered-By`, self-hosted fonts; gzip and cache headers for the
  admin UI's nginx, and route-level splitting of its 696 kB chunk.
- **Keycloak traffic verified and off the public gateway** (PL-17, PL-19):
  Keycloak's database connection with `sslmode=verify-full`, the keycloak
  namespace in the mesh or served on 8443, the unused certificate removed;
  in-cluster JWKS and token calls to Keycloak's service, not through the
  ingress gateway.
- **Logging that helps** (MS-18, PL-27): the controller aspect stops
  logging every 4xx at ERROR with a stack trace; the exception handler
  logs a 5xx with its stack; no TRACE logging in the cluster.
- **Accessibility and translation polish** (UI-15, AU-15, AU-21): no
  nested interactive controls in the skill card, a delete button visible
  on keyboard focus, combobox roles; MUI's Finnish locale; the
  ErrorBoundary translated; navigation as links; the chosen language
  remembered.
- **Admin skill list details** (AU-11, AU-18, AU-19, AU-20): keep the
  previous page while loading, one request per search change, a check on
  the trimmed name, a duplicate check beyond the current page, validated
  URL state, and a redirect instead of JSON on a sign-in callback error.
- **Dead code and doc drift** (UI-12, UI-13, UI-17, AU-14, MS-14, MS-19,
  AR-11, PL-21, PL-27): unused components, config and dependencies in both
  UIs and in osaan-core and the services; `appVersion: latest` in the
  charts; a stale realm URI; Dex and ArgoCD notifications off (144 Mi);
  README corrections (the ID token, Server Components); an ArchUnit rule
  banning web types from the application layer.
- **Vulnerability scanning** (added by the PO after Renovate landed, not a
  review finding): Renovate only proposes newer versions, and
  `vulnerabilityAlerts` is disabled in `renovate.json`. Turn it on, with
  Dependabot alerts enabled in the repository settings, so a security fix
  skips the Monday window and the release-age delay. Add Trivy (or an
  equivalent) to CI to scan the images `build.yml` builds, which is where
  OS-layer CVEs in the Node, nginx and JRE bases show up, plus the lockfiles
  and `pom.xml`, with results in the Security tab and a gate on fixable HIGH
  and CRITICAL findings only. Open for refinement: the gate threshold,
  whether Helm and Kubernetes misconfiguration scanning is in scope, and
  whether a scheduled scan of the images the cluster runs is wanted.
- **Rate limiting on the admin backend** (CodeQL `js/missing-rate-limiting`,
  open alerts #3 to #6, raised again on iteration 6's task 04): the sign-in
  and API routes in `login.js` and `server.js` have no limiter. The PO moved
  it here from iteration 6 ("Rate limit fix to iteration 7"). Open for
  refinement: the limiter (`express-rate-limit` is a new dependency, so the
  PO approves it first), its limits, and whether it sits in front of task
  13's proxy instead of on each route.
- **Kiali finds the mesh's traces** (iteration 4 finding, not a review
  finding): Kiali's Traces tab finds no traces because the spans carry
  `service.name` and Kiali looks them up by `app.namespace`. The PO moved it
  here from iteration 5 when iteration 4 closed.
- **Platform small fixes** (PL-18, PL-20, PL-22, PL-23, PL-25, PL-26, UI-9,
  AR-12, MS-17):
  - a retry on the `secrets` Application;
  - a rule that values needing a new image ship after it;
  - a Valkey ACL user per app;
  - `make delete-cluster` leaving volumes behind;
  - one app registry instead of 8 hand-kept lists;
  - a YAML parser in `check-secrets`;
  - fewer session lookups in osaan-ui;
  - one error and token-renewal contract for both BFFs;
  - the cache and skill-delete races.
- **Pod Security `restricted` enforced on `osaan-dev`** (finding of
  iteration 6 task 17, not a review finding): task 17 labelled the namespace
  `warn: restricted` instead of `enforce: restricted`, because its
  server-side dry run found two pods without a `seccompProfile`: `mailpit`
  (`environments/osaan-dev/platform/mail-server`) and the Istio ambient
  `waypoint`, a Deployment istiod generates from the Gateway. The seven Osaan
  apps, `osaan-db-1`, `rabbitmq-server-0` and `valkey` pass. Open for
  refinement: setting `seccompProfile: RuntimeDefault` on Mailpit's manifest;
  how Istio ambient lets one set it on the waypoint (the Gateway's
  infrastructure settings or the waypoint's deployment overrides); and
  flipping the label to `enforce: restricted` once a server-side dry run
  reports no violation.
- **Pods restart when a Secret changes (Stakater Reloader)** (finding of
  iteration 6 task 17, not a review finding): task 17's `checksum/config`
  annotation restarts a pod when its ConfigMap changes, but Secrets come from
  the `secrets` Application (SOPS/KSOPS) and from operators, so Helm never
  sees their values and a Secret change still needs a manual restart. The PO
  decided to add Stakater Reloader as its own task. Facts checked on
  2026-12-06, to re-check at refinement: chart `reloader` 2.2.21 (app
  v1.4.25) from `https://stakater.github.io/stakater-charts`, one replica,
  default resources `{}`, docs suggest requests of 10m CPU and 128Mi memory
  and limits of 150m and 512Mi; `reloader.watchGlobally=false` limits it to
  the release namespace plus `reloader.namespaces`. Cost: one more ArgoCD
  Application in `argocd/apps` declaring its pinned version and memory
  requests, about 128Mi more against the 75% budget in
  `scripts/memory-budget.mjs` (6944Mi of 10288Mi requested today, about 1.2
  percentage points), and an annotation on the workloads in the one app
  chart. Open for refinement: which namespaces it watches (`osaan-dev` only,
  or also those holding operator-managed Secrets), the memory request after
  measuring its real use, and annotating every workload or only the ones
  that read Secrets.
