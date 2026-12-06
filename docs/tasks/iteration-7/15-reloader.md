# Task 15: Pods restart when a Secret changes

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-8

## Why

A finding of iteration 6 task 17, not a review finding. Task 17's
`checksum/config` annotation restarts a pod when its ConfigMap changes.
Secrets come from the `secrets` Application (SOPS and KSOPS) and from
operators (CloudNativePG, RabbitMQ), so Helm never sees their values, and a
Secret change still needs a manual `rollout restart`. The PO decided to add
Stakater Reloader as its own task.

Facts checked on 2026-12-06:

- Chart `reloader` 2.2.21 is the newest stable, from
  `https://stakater.github.io/stakater-charts`. 3.0.0 is in beta.
- One replica, default resources `{}`. The docs suggest requests of 10m CPU
  and 128Mi memory, and limits of 150m and 512Mi.
- `reloader.watchGlobally=false` limits it to the release namespace plus
  `reloader.namespaces`.
- The memory budget (`scripts/memory-budget.mjs`) stands at 6944Mi of
  10288Mi (51% of allocatable, budget 75%). 128Mi more is about 1.2
  percentage points.

## Scope

- Reloader runs as one more ArgoCD Application in `argocd/apps`, declaring
  its pinned chart version and memory request.
- A change to a Secret that an Osaan pod reads restarts that pod with no
  manual step, whichever Application or operator wrote it.
- The app chart's workloads carry the Reloader annotation.

## Constraints

- **Decided before refinement:** Reloader, not a hash computed in the
  chart, since the chart cannot see the Secrets' values.
- The stable 2.x chart, not the 3.0 beta.
- Its memory request is set from its measured use on k3d, not the docs'
  128Mi, and the PR states the measurement.
- Runs after [task 11](11-app-registry.md), which also touches the chart's
  workload templates.
- **`osaan-dev`, Secrets only.** Decided by the PO at refinement on
  2026-12-06 ("osaan-dev, Secrets only"): `watchGlobally=false`, watching
  only `osaan-dev`, where the Osaan pods and the CloudNativePG and RabbitMQ
  Secrets they read all live. Workloads carry
  `secret.reloader.stakater.com/auto: "true"`, and task 17's checksum keeps
  handling ConfigMaps, so nothing restarts twice.

## Open questions

**None.**

## Acceptance criteria

- [ ] A scripts test renders every Osaan workload from the app chart and
      checks that each one that mounts or reads a Secret carries the
      Reloader annotation. It fails today. `node --test scripts/*.test.mjs`
- [ ] On k3d, changing one value in a SOPS Secret and letting ArgoCD sync
      it restarts the pods that read it. The value is reverted afterwards.
- [ ] `node scripts/memory-budget.mjs` counts Reloader and stays under 75%
- [ ] `make verify` passes, and `make cluster-verify` passes the smoke and
      both e2e workflows
