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
and Testcontainers tests in `make verify`. After merge, the Testkube runs
that the image update triggers in `osaan-dev` cover it too
(`environments/osaan-dev/testkube/*-trigger*.yaml`).
`scripts/cluster-verify.mjs` already maps changed files to apps
(`selectApps`), but nothing says which changes need the cluster.

## Scope

- **Needs the cluster:** a change to a chart, values, `apps.json`, an
  ArgoCD app, a platform add-on, a Dockerfile, a gateway route, the
  Keycloak realm, a secret, the e2e tests or a Testkube workflow. So does
  code in more than one app, in `osaan-core`, or in a path several apps
  share. These still run in k3d before the PR.
- **Code-only:** a change whose files all lie in one app's source,
  Dockerfile excluded. `make cluster-verify` prints that no cluster is
  needed and why, and touches nothing. The change relies on its unit and
  Testcontainers tests before merge and on the dev Testkube runs after it.
- **Fix forward.** A failed dev run is fixed at once.
- **The skill.** The `implement-task` skill's step 7 always runs
  `make cluster-verify` and lets it decide, and it states the fix-forward
  rule.

## Constraints

- **`cluster-verify` decides, and dependency changes are code-only.**
  Decided by the PO at refinement on 2026-12-09 ("cluster-verify, deps
  code-only"):
  - a lockfile or `pom.xml` change inside one app is code-only, since its
    unit and Testcontainers tests run it;
  - a base image change is a Dockerfile change, so it needs the cluster.

  Rejected: dependency changes needing the cluster, which would take most
  of Renovate's PRs back to k3d, and `scripts/verify.mjs` only printing
  advice, which is one more thing to forget.
- **The approver checks the dev runs before a release**
  ([task 01](01-release-workflow.md)), which is what makes code-only
  changes safe to skip the cluster.

## Open questions

**None.**

## Acceptance criteria

- [ ] A scripts test fails today and passes after. These change sets are
      classified as code-only:
      - a set inside one app's source;
      - one app's lockfile or `pom.xml`.

      Each of these needs the cluster:
      - a chart, values, Dockerfile, ArgoCD, gateway, realm, secret or e2e
        path;
      - two apps' sources;
      - `osaan-core`.

      `node --test scripts/*.test.mjs`
- [ ] On a throwaway commit that changes only `employee-service`'s Java,
      `make cluster-verify` reports that no cluster is needed and pauses no
      Application
- [ ] `make verify` passes
