# Iteration 23 — Progressive delivery on staging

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

The PO moved this iteration from 9 to 13 on 2026-12-12 ("I want to move
iteration 9 to iteration 13"), so that iterations 11 and 12, which add no
pods, come first: the node already uses 84% to 90% of its memory with dev and
staging running. The memory figures below were measured on 2026-12-06 and
2026-12-11, before staging ran; measure them again before relying on them.

On 2026-12-14, the PO postponed progressive delivery to iteration 23
because the current machine has too little capacity for it.

## Done when

- **DW-1:** Argo Rollouts and its Gateway API traffic-router plugin run
  as an ArgoCD Application, Synced and Healthy, with declared memory
  requests inside the 75% budget.
- **DW-2:** A chart value chooses each app's strategy. Dev renders the
  same Deployments with `Recreate` as today, staging renders a `Rollout`
  per app, and `make cluster-status` reports a Rollout that is paused,
  degraded or aborted.
- **DW-3:** On a promotion, each UI's new version is served to requests
  that carry a preview header, the e2e suite passes against that
  preview, and only then does the UI's traffic switch. A preview that fails the suite is never
  switched to, and users stay on the old version.
- **DW-4:** On a promotion, each service's new version takes half of its
  east-west traffic through the waypoint, while an e2e run sends traffic
  and an analysis checks its error rate and latency in Prometheus, and
  then all of it. A
  version that fails the analysis is aborted automatically, and all the
  traffic goes back to the old version.
- **DW-5:** A promotion rolls the UIs together, then the services one at
  a time. A request made through the gateway every second during the
  whole promotion never fails. `make verify` counts the largest second
  version a rollout runs in the memory budget and fails when it would not
  fit, and an aborted rollout is put right by reverting the promotion PR.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-23/01-argo-rollouts.md) | Argo Rollouts in the cluster | refined |
| [02](iteration-23/02-chart-strategy.md) | A strategy per app in the chart | refined |
| [03](iteration-23/03-blue-green-uis.md) | Blue-green for the UIs | refined |
| [04](iteration-23/04-analysed-canaries.md) | Analysed canaries for the services | refined |
| [05](iteration-23/05-one-app-at-a-time.md) | One app at a time, and a budget that counts the surge | refined |
| [06](iteration-23/06-node-memory.md) | Room on the node for a second version | refined |

Refined on 2026-12-11, and moved to `refined` on the PO's words "Move
all six to refined". The PO's answers are `Constraints` in the task
files. 06 was added there: real memory use was 90% of what the node can
allocate, too little for a second version and an e2e run together.

**Order.**

1. 01 and 06 are independent and go first. 06 recreates the cluster.
2. 02 after 01. Its chart reaches staging only with the next release.
3. 03 and 04 after 02 and 06, with a release that carries 02's chart on
   staging. 03's preview routes are read from `dev`, so they merge only
   after that release.
4. 05 after 03 and 04. The staging rehearsal of
   [iteration 8 task 04](iteration-8/04-upgrade-rollback-test.md) was removed
   on 2026-12-25, so nothing tests an upgrade or rollback before this.
