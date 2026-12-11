# Task 03: Promotion and rollback by pull request

- **Status:** done
- **Iteration:** [8](../iteration-8.md)
- **Covers:** DW-3

## Why

Once staging reads `environments/osaan-staging/release.yaml`
([task 02](02-staging-environment.md)), a PR that changes that file is the
promotion, and its revert is the rollback. Nothing checks the file today:

- A version tag or an image digest that does not exist would show only in
  the cluster, as a `ComparisonError` or an `ImagePullBackOff`, after the
  merge.
- The Testkube triggers (`environments/osaan-dev/testkube/*-trigger*.yaml`)
  watch `osaan-dev` and `istio-system` only, and Testkube's
  `additionalNamespaces` does not list a staging namespace. Nothing would
  test staging after a sync.
- `scripts/cluster-status.mjs` reports every ArgoCD Application, but its
  Testkube checks cover only the dev workflows.

## Scope

- **The check.** When `release.yaml` changes, `make verify` fails if the
  file names a version tag that is not in the repository or an image
  digest that is not in the registry.
- **Smoke on staging.** A Testkube smoke run checks staging against the
  staging hosts after each sync that changes an image, a rollback
  included.
- **Status.** `make cluster-status` covers staging's Applications and its
  latest smoke run.

## Constraints

- **The digest check runs in `make verify`, only when `release.yaml`
  changes.** Decided by the PO at refinement on 2026-12-09 ("Only when
  release.yaml changes"). It checks the tag with git and each digest with
  an anonymous registry `HEAD` request, which does not count against
  Docker Hub's pull limit. No other change needs the network for it.
  Rejected: checking only in the release workflow, which leaves a
  hand-edited rollback unchecked until the cluster.
- **Promotion and rollback are pull requests** (PO, 2026-12-06,
  [iteration 8](../iteration-8.md#decided-before-refinement)). Nothing
  promotes or rolls back outside git.
- Staging's hosts are in [task 07](07-dev-hosts.md), and the version
  format is in [task 01](01-release-workflow.md).
- Its cluster check needs two releases. The PO starts a second release
  before it.

## Open questions

**None.**

## Acceptance criteria

- [x] A scripts test fails today and passes after: the check rejects a
      `release.yaml` with a missing version tag and one with a missing
      digest, passes the real one, and runs only when the file changed.
      `node --test scripts/*.test.mjs`
      Seen: `scripts/check-release.test.mjs` failed with a missing module
      before the check existed; 571 scripts tests pass now. The script also
      passed on the real file against Docker Hub and failed on a copy with
      a wrong version and a wrong digest.
- [x] `make verify` passes
      Seen: `make verify COMPONENTS=scripts,e2e,release` locally (the
      shared Docker Hub quota keeps the rest to CI on the pull request).
- [x] On k3d with ArgoCD pointed at the branch, setting `release.yaml` to
      the previous release rolls staging back, a smoke run passes after
      the sync, and `make cluster-status` shows both
      Seen on 2026-12-11 with staging on v2026.12.2: `argocd-testkube` and
      the staging ApplicationSet on a temporary branch whose `release.yaml`
      named v2026.12.1 (it passed the new check). All seven Deployments ran
      v2026.12.1 at its digests and were ready 15 seconds after the change;
      90 seconds after the first image event one `staging-smoke` execution
      started and passed, and the six other events were skipped.
      `make cluster-status` listed every `staging-*` Application Synced and
      Healthy and `staging-smoke` passed (it exited 1 only for `osaan-apps`,
      which I had taken off auto-sync). The cluster is back on `dev`, and
      the status check passes.
