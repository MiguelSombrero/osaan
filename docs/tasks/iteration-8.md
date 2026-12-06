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
  - whether `verify` may reach Docker Hub, or the check runs only in the
    release workflow;
  - how a rollback stays safe with forward-only Flyway migrations (a rule
    that a release's migrations must not break the release before it, and
    whether a test enforces it).
- **`main` follows the latest release**: the release workflow
  fast-forwards `main` to each release tag, or `main` is retired, so
  nobody mistakes its stale history for the product. Either needs a
  one-time reset of its current commits, which is the PO's call. `dev`
  stays the default branch. Open for refinement: pointer or retire.
