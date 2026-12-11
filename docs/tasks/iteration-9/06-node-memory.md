# Task 06: Room on the node for a second version

- **Status:** needs-refinement
- **Iteration:** [9](../iteration-9.md)
- **Covers:** DW-5

## Why

Found at refinement on 2026-12-11. The requests fit the budget, but the
memory the node really uses does not leave room for a rollout:

- `kubectl top node` showed 12451 Mi in use, 90% of the 13.4 GiB the
  node can allocate, with dev and staging up and no test running. The
  node peaked at 90.6% during one dev e2e run
  ([iteration 8 task 10](../iteration-8/10-one-test-run-per-rollout.md)).
- A service canary runs a second Java pod (about 250 Mi in use, 288 Mi
  requested) and an `osaan-ui-e2e` run (1280 Mi requested) at the same
  time ([task 04](04-analysed-canaries.md)). Together they would take
  the node past what it can allocate, where the kubelet starts evicting
  pods.
- `setup-cluster.sh` gives the k3d node 16.5 GiB (`--servers-memory
  16896m`), with 2 GiB system-reserved and a 1.5 GiB eviction margin. The
  README asks for 20 GB in Docker Desktop, and Docker has 19.5 GiB of a
  32 GiB host. An existing cluster keeps its settings until it is
  recreated.

## Scope

- **Docker's VM** gets 23 GiB, set by the PO in Docker Desktop.
- **The node** gets 20 GiB (`--servers-memory` in `setup-cluster.sh`),
  so it can allocate about 17 GiB, and the cluster is recreated with it.
- **The budget follows.** `scripts/memory-budget.mjs` reads the new
  size from `setup-cluster.sh` as it does today, so the 75% budget grows
  with it.
- **Docs.** The root README asks for 23 GB in Docker Desktop.

## Constraints

- **Docker 23 GiB, node 20 GiB.** Decided by the PO at refinement on
  2026-12-11 ("Yes, a task for it", then "Docker 23 GiB, node 20 GiB").
  It leaves 9 GiB for macOS and other apps. Rejected: keeping the node
  and measuring during tasks 03 and 04; a 22/19 GiB split (about 80%
  real use during a canary); and 24/21 GiB (8 GiB left for the host).
- **The budget stays at 75%** (PO, 2026-12-11): the lever is the node's
  memory, not the share.
- **Recreating the cluster wipes its data.** Dev's data is disposable,
  and staging's seed migrations and realm users apply again on the next
  sync ([iteration 8 task 02](../iteration-8/02-staging-environment.md)).
- **The cluster is shared** with other agent sessions on this machine.
  The recreate is a cluster turn of its own, announced to the PO first.
- It runs before the cluster turns of [task 03](03-blue-green-uis.md)
  and [task 04](04-analysed-canaries.md).

## Open questions

**None.**

## Acceptance criteria

- [ ] After the recreate, `kubectl get node` reports about 17 GiB
      allocatable, and `node scripts/memory-budget.mjs` reports the
      larger budget with every request inside it
- [ ] `make cluster-status` passes on the recreated cluster, with dev
      and staging Synced and Healthy
- [ ] `make verify` passes
