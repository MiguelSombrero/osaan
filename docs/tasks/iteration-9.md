# Iteration 9 — Progressive delivery on staging

Goal: a release reaches `osaan-staging` without downtime, the UIs through
blue-green and the services through analysed canaries. A bad version is
stopped before it takes all the traffic.

Today both charts use `strategy: Recreate` for one replica, so a
deployment briefly takes the app down and two versions never run at once.
Rehearsing blue-green and canary reverses that, in staging only. It builds
on [iteration 8](iteration-8.md): the staging namespace, promotion by pull
request, and the upgrade and rollback test that proves two versions can
share the database and the broker.

## Decided before refinement

The PO placed this after iteration 8 on 2026-12-06 ("Iteration 9
one-liners"), after an analysis of the strategies against the memory
budget. Measured that day, after staging and an Argo Rollouts controller
(about 128 Mi, since its chart sets no requests), about 1.3 GiB of the 75%
budget is left. A second version of one service requests 288 Mi, and of
all three UIs 232 Mi. Rolling every app at once (+1.35 GiB) would go just
over the budget. So apps roll one at a time, or the UIs together. Dev keeps
Deployments with `Recreate`.

## Tasks

Not yet refined. One line each:

- **Argo Rollouts in the cluster**: the controller as an ArgoCD
  Application with a memory request, the dashboard off, and the Gateway
  API traffic-router plugin (argoproj-labs). Both are new dependencies,
  which the PO approves first. Open for refinement: check the plugin's
  open issue about canaries behind an Istio gateway, and whether the
  kubectl plugin or ArgoCD's resource actions do the promotion.
- **A strategy per app in the charts**: a chart value selects
  `recreate`, `blueGreen` or `canary`. Anything but `recreate` renders an
  Argo Rollouts `Rollout`, with its preview or canary Service. Only
  staging's values choose one. ArgoCD ignores the HTTPRoute weights the
  plugin changes, so self-heal doesn't fight it.
- **Blue-green for the UIs**: a preview host on the staging gateway, an
  e2e run against the preview before the switch, and the switch itself.
  A weighted canary is ruled out for the UIs, because a page from the new
  version can ask the old one for asset chunks it doesn't have. Open for
  refinement: the preview hostnames, and whether promotion is automatic
  after the e2e run or manual.
- **Analysed canaries for the services**: an east-west HTTPRoute per
  service through the waypoint, weight steps, and an `AnalysisTemplate`
  that checks the waypoint's error rate and latency in Prometheus.
  Testkube suites generate the traffic during the steps, because staging
  has none of its own. Open for refinement:
  - the steps and thresholds;
  - whether the preview or canary version may consume RabbitMQ events, or
    its consumers are switched off;
  - whether Testkube can watch a `Rollout`, since its triggers watch
    Deployments today.
- **One app at a time, and a budget that counts the surge**: sync waves
  roll the UIs together and the services one by one.
  `scripts/memory-budget.mjs` reserves the largest second version a
  rollout runs, a breach that would otherwise show only in the cluster. An
  aborted rollout is reconciled by reverting the promotion PR, as in
  iteration 8.
