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
- **DW-5:** For a code-only change inside one service or UI,
  `make cluster-verify` reports that no cluster is needed and deploys
  nothing. A change that needs the cluster still runs in k3d before its PR.
- **DW-6:** `main` is gone, and the version tags and GitHub Releases name
  what was released.
- **DW-7:** Every gateway host is `<service>.<env>.test`: dev's on
  `.dev.test`, staging's on `.staging.test`. No `.local` host is left.
- **DW-8:** `make trace ID=<traceId>` prints one request's spans across
  the apps as a tree, with the log lines that carry its trace ID, in a few
  KB instead of the raw API's hundreds.
- **DW-9:** A `429` from Maven Central no longer fails a `Verify` or
  `Build` job that would otherwise pass.
- **DW-10:** When the images of `osaan-dev` change, `cluster-smoke`,
  `osaan-ui-e2e` and `osaan-admin-ui-e2e` each run once, after the last
  deployment has rolled out, instead of once per updated deployment.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-8/01-release-workflow.md) | Release workflow | done |
| [02](iteration-8/02-staging-environment.md) | The `osaan-staging` environment | done |
| [03](iteration-8/03-promotion-rollback.md) | Promotion and rollback by pull request | refined |
| [04](iteration-8/04-upgrade-rollback-test.md) | Upgrade and rollback tested on staging | refined |
| [05](iteration-8/05-cluster-verify-scope.md) | `cluster-verify` only where a cluster is needed | done |
| [06](iteration-8/06-main-branch.md) | `main` follows the latest release, or is retired | dropped |
| [07](iteration-8/07-dev-hosts.md) | Dev's hosts named `<service>.dev.test` | done |
| [08](iteration-8/08-trace-summary.md) | Agents read a request's trace in one command | done |
| [09](iteration-8/09-maven-central-429.md) | A Maven Central 429 does not fail a CI job | in-progress |
| [10](iteration-8/10-one-test-run-per-rollout.md) | A rollout of dev's images runs each cluster test once | refined |

Refined on 2026-12-09, before iteration 7 closed, at the PO's request.
Iteration 7's app registry and image scanning, which this iteration builds
on, were done. The PO's answers are `Constraints` in the task files. 06 was
dropped there: retiring `main` needs no change in the repository, and its
steps are in 01's PR.

**Order.**

1. 05 and 07 are independent and go first.
2. 01, after which the PO starts the first release.
3. 02 after 01 and 07: staging runs a release, on the new hosts.
4. 03 after 02, with a second release started before its cluster check.
5. 04 after 03.

08 was added on 2026-12-10 at the PO's request ("Yes, new task in
iteration 8"). It is independent and fits any wave.

09 was added on 2026-12-10 at the PO's request ("add a task to iteration 8
for fixing 429"), after three CI jobs failed on Maven Central rate limits
while the first release was being prepared. It is independent. Refined on
2026-12-11 at the PO's request ("Let's refine tasks 09 and 10 now") and
moved to `refined` on the PO's words "Move both to refined".

10 was added on 2026-12-11 at the PO's request ("Yes, add task"), after
the images of one `Build` ran each cluster test seven times. It is
independent. Refined together with 09 and moved to `refined` on the same
words.
