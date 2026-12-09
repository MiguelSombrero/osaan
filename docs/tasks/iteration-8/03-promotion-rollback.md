# Task 03: Promotion and rollback by pull request

- **Status:** needs-refinement
- **Iteration:** [8](../iteration-8.md)
- **Covers:** DW-3

## Why

Once staging reads `environments/osaan-staging/release.yaml` (task 02),
a PR that changes that file is the promotion, and its revert is the
rollback. Nothing checks the file today:

- A version tag or an image digest that does not exist would show only in
  the cluster, as a `ComparisonError` or an `ImagePullBackOff`, after the
  merge.
- The Testkube triggers (`environments/osaan-dev/testkube/*-trigger*.yaml`)
  watch `osaan-dev` and `istio-system` only, and Testkube's
  `additionalNamespaces` does not list a staging namespace. Nothing would
  test staging after a sync.
- `scripts/cluster-status.mjs` reports every ArgoCD Application but runs
  the Testkube checks for the dev workflows only.

## Scope

- `make verify` fails when `release.yaml` names a version tag that is not
  in the repository, or an image digest that is not in the registry.
- A Testkube smoke run checks staging after each sync, against the staging
  hosts, and a rollback triggers it too.
- `make cluster-status` covers staging's Applications and its latest
  smoke run.

## Constraints

- **Promotion and rollback are pull requests** (PO, 2026-12-06,
  [iteration 8](../iteration-8.md#decided-before-refinement)). Nothing
  promotes or rolls back outside git.

## Open questions

1. Whether `make verify` may reach Docker Hub to check the digests, or the
   check runs only in the release workflow.

## Acceptance criteria

- [ ] A scripts test fails today and passes after: the check rejects a
      `release.yaml` with a missing version tag and one with a missing
      digest, and passes the real one.
      `node --test scripts/*.test.mjs`
- [ ] `make verify` passes
- [ ] On k3d with ArgoCD pointed at the branch, changing `release.yaml` to
      the previous release rolls staging back, a smoke run passes after
      the sync, and `make cluster-status` shows both
