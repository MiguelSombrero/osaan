# Task 05: One app at a time, and a budget that counts the surge

- **Status:** refined
- **Iteration:** [23](../iteration-23.md)
- **Covers:** DW-5

## Why

A promotion changes every staging app at once: `release.yaml` gives all
seven a new image, and each Application syncs on its own. With Rollouts,
each would start a second version at the same moment. Checked on
2026-12-11:

- **Requests.** `scripts/memory-budget.mjs` counts 8760 Mi, 64% of the
  13.4 GiB the node can allocate, and 1528 Mi under the 75% budget. After
  the Rollouts controller (about 128 Mi) about 1400 Mi is left. Second
  versions of all seven apps request 1384 Mi, so nothing is left for the
  Testkube runs a rollout starts (`osaan-ui-e2e` alone requests 1280 Mi).
  The script counts Deployments, StatefulSets and operator resources, not
  a `Rollout`, and nothing counts a second version.
- **Real use.** `kubectl top node` showed 90% of allocatable in use with
  staging up, and the node peaked at 90.6% during one dev e2e run
  ([iteration 8 task 10](../iteration-8/10-one-test-run-per-rollout.md)).
  The k3d node has 16.5 GiB of Docker's 19.5 GiB, on a 32 GiB host.
- **Ordering.** The staging Applications come from one ApplicationSet.
  Sync waves order only the resources a parent Application syncs, and
  ArgoCD orders an ApplicationSet's Applications only with Progressive
  Syncs (`RollingSync`, beta since ArgoCD 3.3; the cluster runs 3.6.4).
  `RollingSync` turns off auto-sync on the Applications it manages and
  syncs each step once the step before it is Healthy.
- **Recovery.** The promotion PR's revert is the rollback
  ([iteration 8 task 03](../iteration-8/03-promotion-rollback.md)), and
  [iteration 8 task 04](../iteration-8/04-upgrade-rollback-test.md)'s
  rehearsal pauses staging's auto-sync while it moves staging and back.

## Scope

- **Order.** `RollingSync` on the staging ApplicationSet rolls the three
  UIs together, then the four services one at a time, each step starting
  once the one before it is Healthy.
- **No downtime.** A probe that requests both UI hosts once a second,
  on pages that call every service, through a whole promotion, sees no
  failed request.
- **The budget counts the surge.** `scripts/memory-budget.mjs` counts a
  `Rollout` like a Deployment and reserves the largest second version a
  single step runs, and `make verify` fails when that does not fit.
- **An abort is put right by a revert.** After a rollout is aborted, the
  promotion PR's revert brings every app back to the previous release,
  Synced and Healthy.
- **The rehearsal still works** with the new ordering
  ([iteration 8 task 04](../iteration-8/04-upgrade-rollback-test.md)):
  it no longer needs to pause auto-sync, but it must not leave staging's
  Applications out of step with `RollingSync`.

## Constraints

- **Apps roll one at a time, or the UIs together** (PO, 2026-12-06,
  [iteration 23](../iteration-23.md#decided-before-refinement)).
- **The memory budget stays at 75%** (PO, 2026-12-11). If more room is
  needed, the lever is the node's memory (`--servers-memory` in
  `setup-cluster.sh` and Docker's VM, with the cluster recreated), not
  the share.
- **`RollingSync` orders the apps.** Decided by the PO at refinement on
  2026-12-11 ("RollingSync"). ArgoCD's Progressive Syncs are enabled on
  the ApplicationSet controller, and the staging ApplicationSet gets five
  steps: the UIs, then each service. Auto-sync and self-heal are off for
  staging's Applications, which the controller syncs when they go
  OutOfSync. Rejected: one Application with seven sources and sync waves,
  which keeps auto-sync but loses per-app status in ArgoCD and
  `make cluster-status`.
- **Room on the node comes first** ([task 06](06-node-memory.md)).
- **Nothing is promoted or aborted by hand** ([task 01](01-argo-rollouts.md)).
- **Promotion and rollback are pull requests**
  ([iteration 8 task 03](../iteration-8/03-promotion-rollback.md)).
- Builds on [task 03](03-blue-green-uis.md) and
  [task 04](04-analysed-canaries.md).
- The PR links the probe's log of the promotion.

## Open questions

**None.**

## Acceptance criteria

- [ ] A scripts test fails today and passes after: the budget counts a
      `Rollout` and the largest second version one step runs, and fails a
      staging whose surge would not fit. `node --test scripts/*.test.mjs`
- [ ] On k3d, a promotion rolls the UIs together and then each service
      alone, read from the Rollouts' start times, and the probe saw no
      failed request
- [ ] On k3d, after a service's rollout is aborted, merging the promotion
      PR's revert on a throwaway branch brings staging back to the
      previous release, every app Synced and Healthy
- [ ] `make verify` passes
