# Iteration 8 — Releases and staging

Goal: a version of Osaan can be released from `dev` and promoted to an
`osaan-staging` environment, running exactly the images and charts that
version names, and rolled back with one revert.

Today nothing creates a release. CI builds each changed image on a push to
`dev`, tags it with the commit SHA and records the tag on
`osaan-dev-images`. ArgoCD runs those tags with the chart and values from
the tip of `dev`, so whatever is merged is live in `osaan-dev` within
minutes. That suits dev, and a second environment cannot copy it.

## Decided before refinement

The PO chose these on 2026-12-06, after an analysis of the pipelines and
the options for a second environment:

- **Staging is a namespace in the existing k3d cluster first** ("k3d
  namespace first"). Measured on 2026-12-06, the app layer of `osaan-dev`
  uses about 1.6 GiB and requests about 1.9 GiB. A copy of it would bring
  the memory requests from 51% to about 65% of what the node can allocate,
  under the 75% budget. A second k3d cluster was rejected: it needs about
  6 GiB more, which Docker's 20 GiB does not leave. Railway and Fly.io were
  rejected: their free tiers allow 3 services or Machines against the 10 or
  more Osaan needs, and neither runs the charts, ArgoCD, Istio or Testkube,
  so staging would prove a different deployment from dev's. A cloud k3s VM
  with its own ArgoCD is the step after this iteration, and the files this
  iteration adds should not depend on sharing a cluster with dev.
- **Iteration 8 is listed as one-liners now and refined once iteration 7
  is done** ("One-liners now"). It builds on iteration 6's hardened chart
  (task 17) and on iteration 7's app registry and image scanning.

## Done when

- **DW-1:** Starting the release workflow and approving it creates
  `vX.Y.Z`: a git tag on a `dev` commit whose dev runs passed, a GitHub
  Release with notes from the merged PRs, and every image tagged with the
  version at the digest it had in dev, with SBOM and provenance
  attestations and a cosign signature that verify. The workflow opens the
  promotion PR.
- **DW-2:** `osaan-staging` runs that version in the k3d cluster, with its
  own database, broker, cache, mail server, waypoint, secrets and hosts.
  Its apps are Synced and Healthy, and the memory requests stay within the
  75% budget.
- **DW-3:** Merging a PR that changes `environments/osaan-staging/release.yaml`
  deploys that version, and reverting it rolls back. `make verify` rejects a
  `release.yaml` that names a version tag or a digest that does not exist.
  A Testkube smoke run passes on staging after each sync, and
  `make cluster-status` covers staging.
- **DW-4:** Staging upgrades from the previous release with data and rolls
  back again: the migrations apply to that data, RabbitMQ events keep
  flowing, sessions survive, and the smoke suite passes on the old release
  with the new schema.
- **DW-5:** A code-only change inside one service or UI goes to its PR
  without `make cluster-verify`, and a change that needs the cluster still
  runs it. `make cluster-verify` tells which kind a change is.
- **DW-6:** Nobody can mistake `main` for the product: it follows the
  latest release, or it is gone.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-8/01-release-workflow.md) | Release workflow | needs-refinement |
| [02](iteration-8/02-staging-environment.md) | The `osaan-staging` environment | needs-refinement |
| [03](iteration-8/03-promotion-rollback.md) | Promotion and rollback by pull request | needs-refinement |
| [04](iteration-8/04-upgrade-rollback-test.md) | Upgrade and rollback tested on staging | needs-refinement |
| [05](iteration-8/05-cluster-verify-scope.md) | `cluster-verify` only where a cluster is needed | needs-refinement |
| [06](iteration-8/06-main-branch.md) | `main` follows the latest release, or is retired | needs-refinement |

**Order.**

1. 05 first, on its own: 01's candidate rule relies on it.
2. 01, then 02: staging runs a release, so one must exist.
3. 03 after 02, 04 after 03, which needs two releases on staging.
4. 06 after 01.
