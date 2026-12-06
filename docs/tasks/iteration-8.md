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

## Tasks

Not yet refined. One line each:

- **Release workflow**: a manually started `release.yml`, approved
  through a GitHub Environment. It takes the image tags on
  `osaan-dev-images`, resolves their digests and adds the version tag to
  each image without rebuilding it. Images get SBOM and provenance
  attestations and a keyless cosign signature. The workflow also creates a
  `vX.Y.Z` git tag and a GitHub Release with notes generated from the
  merged PRs, then opens the promotion PR. Open for refinement:
  - one version for the whole system or one per component;
  - SemVer or CalVer, and whether release candidates are wanted;
  - which commit counts as a candidate (every image built, the dev smoke
    and e2e runs passed);
  - whether iteration 7's scan gates a release.
- **The `osaan-staging` environment**:
  - `environments/osaan-staging/`, with its own values and its own SOPS
    secrets and passwords;
  - an AppProject that allows only that namespace;
  - its own Postgres cluster, RabbitMQ, Valkey, Mailpit and waypoint;
  - `staging.*` hosts on the gateway;
  - ApplicationSets that read `environments/osaan-staging/release.yaml`
    and take the chart and values from its version tag, not from `dev`.

  The memory budget counts it. Open for refinement:
  - a realm in the shared Keycloak or an instance of its own (about
    0.6 GiB more);
  - the hostnames;
  - whether staging's data is seeded and disposable like dev's.
- **Promotion and rollback by pull request**: merging a PR that changes
  `release.yaml` deploys that version to staging, and reverting it rolls
  back. `make verify` fails when `release.yaml` names a version tag or an
  image digest that does not exist, a mistake that would otherwise show
  only in the cluster. A Testkube smoke run checks staging after each
  sync, and `make cluster-status` covers its apps. Open for refinement:
  whether `verify` may reach Docker Hub, or the check runs only in the
  release workflow.
- **Upgrade and rollback tested on staging**: dev can't test this, because
  it redeploys on every merge and its data is disposable. Staging runs the
  previous release with data, promotes to the new one and checks that:
  - the Flyway migrations apply to that data;
  - RabbitMQ events keep flowing during the rolling update;
  - sessions survive.

  Then it rolls back to the previous release on the new schema and runs the
  smoke suite again. That proves the rule that a release's migrations must
  not break the release before it. Open for refinement: whether the test
  runs on every promotion or only when a release contains migrations, and
  where the rule is written down.
- **`cluster-verify` only where a cluster is needed**: a change to a chart,
  values, an ArgoCD app, a platform add-on, a Dockerfile, a gateway route,
  the Keycloak realm or a secret still runs `make cluster-verify` before its
  PR. A code-only change inside one service or UI relies on its unit and
  Testcontainers tests before merge and on the Testkube runs that the image
  update triggers in `osaan-dev` after merge. A failed dev run is fixed
  forward at once, and the release workflow takes as a candidate only a
  commit whose dev runs passed. The `implement-task` skill's step 7 changes
  accordingly. Measured on 2026-12-06, the suites take about 1.5 minutes
  per run, so the time saved is the local image builds, the rollout and the
  wait for the shared cluster. Open for refinement: the exact list of paths
  that still need a cluster, and whether `scripts/verify.mjs` or
  `cluster-verify` tells which kind a change is.
- **`main` follows the latest release**: the release workflow
  fast-forwards `main` to each release tag, or `main` is retired, so
  nobody mistakes its stale history for the product. Either needs a
  one-time reset of its current commits, which is the PO's call. `dev`
  stays the default branch. Open for refinement: pointer or retire.
