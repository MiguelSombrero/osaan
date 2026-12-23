# Task 04: Analysed canaries for the services

- **Status:** refined
- **Iteration:** [23](../iteration-23.md)
- **Covers:** DW-4

## Why

A promotion replaces each service in place, and nothing decides whether
its new version is healthy under traffic. Checked on 2026-12-11:

- The four services are reached only inside the namespace: the UIs'
  backends call `http://<service>:80`, and competence-profile and
  competence-matching call the employee and skill-catalog services the
  same way. Every Service carries `istio.io/use-waypoint: waypoint`, so
  those calls go through staging's waypoint.
- Prometheus already scrapes the waypoint: `istio_requests_total` with
  `reporter="waypoint"` exists for `osaan-staging`, labelled by
  destination service and response code. Its retention is one day.
- Staging has no traffic of its own. Only Testkube runs and people send
  requests.
- competence-profile and competence-matching consume RabbitMQ events
  through consumer groups (durable queues shared by all the group's
  consumers), and each service runs its Flyway migrations against the
  shared database when it starts.
- Rollouts move a canary to stable without restarting its pod, so a pod
  setting read at start-up (an environment variable) cannot be switched
  at promotion.

## Scope

- **An east-west route per service.** An `HTTPRoute` attached to each
  service's Service through the waypoint, with the stable and canary
  Services as weighted backends, which the plugin changes.
- **Steps.** The canary takes 50% of its service's traffic for one
  analysed step, then 100%.
- **The analysis.** An `AnalysisTemplate` queries Prometheus for the
  canary's error rate and latency at the waypoint. A failed analysis
  aborts the rollout and sends all the traffic back to stable.
- **Traffic.** One `osaan-ui-e2e` run sends traffic through osaan-ui
  while the step's analysis runs, and the step fails if the run fails.
- **Events.** The canary consumes RabbitMQ events alongside stable.

## Constraints

- **One analysed step at 50%, then 100%.** Decided by the PO at
  refinement on 2026-12-11 ("50% → 100%"): half the users of a staging
  session may meet a bad version before the step ends. Rejected:
  25% → 50% → 100%, the agenda's recommendation, which takes about twice
  as long; and 10% → 25% → 50% → 100%, whose first step gets too few
  requests from one e2e run.
- **Strict, absolute thresholds.** Decided by the PO at refinement on
  2026-12-11 ("Absolute, strict"). Measured at the waypoint for the
  canary Service over the step: any 5xx fails it, a p95 latency over 1 s
  fails it, and fewer than 10 requests fails it, since Rollouts would
  otherwise pause an inconclusive step and wait for a person who is not
  coming. Rejected: thresholds relative to stable, which are mostly noise
  with a few dozen requests.
- **The traffic is one `osaan-ui-e2e` run per step.** Decided by the PO
  at refinement on 2026-12-11 ("osaan-ui-e2e"). It reaches all four
  services through osaan-ui's own flows, and nothing new is maintained.
  It requests 1280 Mi while it runs, which [task 06](06-node-memory.md)
  makes room for. Rejected: a lighter suite of our own.
- **The canary consumes events.** Decided by the PO at refinement on
  2026-12-11 ("Canary consumes"). Nothing is built: a canary becomes
  stable without a restart, so a switch read at start-up would leave the
  new stable's consumers off. The e2e run covers the event flows.
  Rejected: switching the canary's consumers off at run time, which
  needs code in `osaan-core` and two services.
- **Nothing is promoted or aborted by hand** ([task 01](01-argo-rollouts.md)).
- **The east-west routes ship with the chart.** They name the stable and
  canary Services that the chart renders at the version tag, so they are
  rendered from the chart too, not from `dev`'s routes.
- **Migrations must not break the release before it**
  ([iteration 8 task 04](../iteration-8/04-upgrade-rollback-test.md)): a
  canary migrates the shared database while stable still runs on it.
- **The services roll one at a time** ([task 05](05-one-app-at-a-time.md)):
  one second version requests 288 Mi.
- How the Testkube suites are started is decided in
  [task 02](02-chart-strategy.md).
- Builds on [task 01](01-argo-rollouts.md) (the plugin) and
  [task 02](02-chart-strategy.md) (the stable and canary Services).
- The PR shows what the analysis query returned.

## Open questions

**None.**

## Acceptance criteria

- [ ] A scripts test fails today and passes after: every service whose
      staging strategy is `canary` has an east-west route whose parent is
      its Service and whose backends are the Rollout's stable and canary
      Services. `node --test scripts/*.test.mjs`
- [ ] The analysis query returns the canary's error rate and latency for
      a service on the running cluster, read with `kubectl` from
      Prometheus
- [ ] On k3d, promoting staging takes each service through its steps,
      with the analysis passing at each
- [ ] On k3d, a service image that answers with errors (built locally on
      a throwaway branch) is aborted by the analysis, and all the traffic
      is back on stable when the step ends
- [ ] `make verify` passes
