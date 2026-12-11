# Task 04: Analysed canaries for the services

- **Status:** needs-refinement
- **Iteration:** [9](../iteration-9.md)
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
- **Steps.** The canary's weight rises in steps, with an analysis at
  each.
- **The analysis.** An `AnalysisTemplate` queries Prometheus for the
  canary's error rate and latency at the waypoint. A failed analysis
  aborts the rollout and sends all the traffic back to stable.
- **Traffic.** Testkube suites send traffic through the UIs while each
  step's analysis runs.
- **Events.** The canary's consumers behave as decided (open question 3).

## Constraints

- **Migrations must not break the release before it**
  ([iteration 8 task 04](../iteration-8/04-upgrade-rollback-test.md)): a
  canary migrates the shared database while stable still runs on it.
- **The services roll one at a time** ([task 05](05-one-app-at-a-time.md)):
  one second version requests 288 Mi.
- How the Testkube suites are started is decided in
  [task 02](02-chart-strategy.md).
- Builds on [task 01](01-argo-rollouts.md) (the plugin) and
  [task 02](02-chart-strategy.md) (the stable and canary Services).

## Open questions

1. **The steps.** How many, at which weights, and how long each runs.
2. **The thresholds.** What error rate and latency fail a step, and what
   happens when a step saw too few requests to judge.
3. **RabbitMQ.** Whether the canary consumes events alongside stable.
   With competing consumers it takes about half of each queue whatever
   the HTTP weight, and the waypoint does not see that work. Switching
   its consumers off would need a setting the pod reads at run time.
4. **The traffic.** Which suites run during a step: the e2e suites
   (`osaan-ui-e2e` requests 1280 Mi while it runs), or something
   lighter that exercises each service.

## Acceptance criteria

- [ ] A scripts test fails today and passes after: every service whose
      staging strategy is `canary` has an east-west route whose parent is
      its Service and whose backends are the Rollout's stable and canary
      Services. `node --test scripts/*.test.mjs`
- [ ] The analysis query returns the canary's error rate and latency for
      a service on the running cluster, read with `kubectl` from
      Prometheus and shown in the PR
- [ ] On k3d, promoting staging takes each service through its steps,
      with the analysis passing at each
- [ ] On k3d, a service image that answers with errors (built locally on
      a throwaway branch) is aborted by the analysis, and all the traffic
      is back on stable within one step
- [ ] `make verify` passes
