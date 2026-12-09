# Task 05: `cluster-verify` only where a cluster is needed

- **Status:** needs-refinement
- **Iteration:** [8](../iteration-8.md)
- **Covers:** DW-5

## Why

Every change to anything deployable runs `make cluster-verify` before its
PR (`implement-task` step 7). It builds the changed images, imports them
into k3d, pauses ArgoCD auto-sync, deploys the branch and runs the Testkube
workflows. Measured on 2026-12-06, the suites take about 1.5 minutes per
run. The rest is the local image builds, the rollout, and waiting for the
one shared cluster, which serialises the waves of every iteration.

A code-only change inside one service or UI is already covered by its unit
and Testcontainers tests in `make verify`, and after merge by the Testkube
runs that the image update triggers in `osaan-dev`
(`environments/osaan-dev/testkube/*-trigger*.yaml`).
`scripts/cluster-verify.mjs` already maps changed files to apps
(`selectApps`), but nothing says which changes need the cluster.

## Scope

- A change to a chart, values, an ArgoCD app, a platform add-on, a
  Dockerfile, a gateway route, the Keycloak realm or a secret still runs
  `make cluster-verify` before its PR.
- A code-only change inside one service or UI relies on its unit and
  Testcontainers tests before merge and on the dev Testkube runs after it.
- A failed dev run is fixed forward at once.
- The `implement-task` skill's step 7 says this.

## Constraints

- The release workflow takes as a candidate only a commit whose dev runs
  passed ([task 01](01-release-workflow.md)).

## Open questions

1. The exact list of paths that still need a cluster, and whether a
   dependency change (a lockfile or a `pom.xml`) counts as code-only.
2. Whether `scripts/verify.mjs` or `cluster-verify` tells which kind a
   change is.

## Acceptance criteria

- [ ] A scripts test fails today and passes after: a set of changed files
      inside one app's source is classified as code-only, and one with a
      chart, values, Dockerfile, ArgoCD, gateway, realm or secret path as
      needing the cluster.
      `node --test scripts/*.test.mjs`
- [ ] `make verify` passes
