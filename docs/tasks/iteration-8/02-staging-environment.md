# Task 02: The `osaan-staging` environment

- **Status:** done
- **Iteration:** [8](../iteration-8.md)
- **Covers:** DW-2

## Why

Checked on 2026-12-09: everything Osaan deploys is written for one
environment.

- The ApplicationSets (`argocd/apps/microservices-appset.yaml`,
  `ui-appset.yaml`) read the chart and values from `dev` and the tags from
  `osaan-dev-images`, and deploy to `osaan-dev`. The `osaan` AppProject
  allows only `osaan-dev`.
- Postgres, RabbitMQ, Mailpit and the waypoint are in
  `environments/osaan-dev/platform/`, Valkey is one Application into
  `osaan-dev`, and the secrets are one KSOPS kustomization.
- The gateway, the certificate and the CoreDNS override name only dev's
  hosts.
- Keycloak runs once, in the `keycloak` namespace, with its database in
  `osaan-dev`'s Postgres cluster (`keycloakdb`). The realm's clients allow
  redirects to dev's hosts only.

A release ([task 01](01-release-workflow.md)) has nowhere to run.

## Scope

- **Files.** `environments/osaan-staging/` holds staging's value overlays,
  platform manifests, realm, `release.yaml` and SOPS secrets, with
  passwords of its own.
- **AppProject.** A project that allows only the `osaan-staging`
  namespace.
- **Platform.** Its own Postgres cluster, RabbitMQ, Valkey, Mailpit and
  waypoint, and an `osaan-staging` realm in the shared Keycloak. They are
  read from `dev`, since they are the environment, not the version.
- **Apps.** ApplicationSets that read `release.yaml` and take the chart
  and values from its version tag, with images by digest
  (`repository:version@sha256:…`). Every promotion then changes every
  Deployment's image, which the smoke trigger in
  [task 03](03-promotion-rollback.md) watches.
- **Hosts.** `osaan.staging.test`, `admin.staging.test` and
  `mail.staging.test` on the gateway, in the certificate and in the
  CoreDNS override.
- **Namespace.** It enforces Pod Security `restricted` and is in the
  ambient mesh, like `osaan-dev`.
- **Memory.** `scripts/memory-budget.mjs` counts staging, and
  `make verify` keeps it within the 75% budget.
- **Docs.** The root README says how to reach staging and how to reset
  its data by hand.

## Constraints

- **A realm in the shared Keycloak.** Decided by the PO at refinement on
  2026-12-09 ("Realm in shared Keycloak"). The `osaan-staging` realm has
  its own clients, client secrets and seeded users. Keycloak's database
  stays in `osaan-dev`'s Postgres, so the later cloud VM needs a Keycloak
  of its own. Rejected: a Keycloak of staging's own, which costs about
  0.6 GiB and most of the room [iteration 23](../iteration-23.md) counts on.
- **Hosts are `<service>.staging.test`.** Decided by the PO at refinement
  on 2026-12-09; the decision is in [task 07](07-dev-hosts.md). Keycloak
  stays at `keycloak.dev.test`, with the realm in its URLs. Staging gets
  no hosts for observability or RabbitMQ.
- **Data is seeded once and kept.** Decided by the PO at refinement on
  2026-12-09 ("Seeded once, kept"). The Flyway seed migrations and the
  realm's seed users apply once. The data survives promotions and
  rollbacks, which [task 04](04-upgrade-rollback-test.md) needs. A reset
  is a manual step, never part of a promotion.
- **Dev's values at the tag, plus a staging overlay.** Decided by the PO
  at refinement on 2026-12-09 ("Dev's at the tag + overlay"). Staging's
  Applications read, all at the version tag:
  - `charts/osaan-app`;
  - dev's `app-defaults` and `values` files;
  - then `environments/osaan-staging/values/<app>.yaml`, which holds only
    what differs (hosts, issuer, realm).

  A new variable reaches staging with the image that needs it, and a
  staging-only change waits for the next release. Rejected: a full copy of
  the ten values files, where every change is made twice.
- **One CalVer version** ([task 01](01-release-workflow.md)):
  `release.yaml` names one version and seven digests.
- **A namespace in the k3d cluster first** (PO, 2026-12-06,
  [iteration 8](../iteration-8.md#decided-before-refinement)). The files
  under `environments/osaan-staging/` must not depend on sharing the
  cluster with dev, so the later cloud k3s VM can reuse them.
- **The registry holds what is the same in every environment**
  ([iteration 7 task 11](../iteration-7/11-app-registry.md)). Staging
  reads `apps.json`, and its environment facts stay under
  `environments/osaan-staging/`.
- The memory budget is 75% of what the node can allocate (PO). Measured on
  2026-12-09: 6968 Mi, 51% of 13.4 GiB, before staging. Iteration 23 counts
  on about 1.3 GiB of the budget being left after staging.
- **Staging starts at v2026.12.1.** Decided by the PO on 2026-12-11: the tag
  v2026.12.0 predates the overlay, so this task adds no `release.yaml`. Staging
  has no apps, and stays green, until the first promotion creates the file.
- It runs after task 01, since staging runs a release, and after task 07,
  which renames the hosts.

## Open questions

**None.**

## Acceptance criteria

- [x] A scripts test fails today and passes after. Every app in the
      registry renders a staging Application that:
      - deploys to `osaan-staging`, under a project that allows only that
        namespace;
      - takes its source revision from `release.yaml`'s version;
      - runs its image by digest;
      - lists the staging overlay as its last values file.

      `node --test scripts/*.test.mjs`
- [x] `make verify` passes, and `scripts/memory-budget.mjs` counts staging
      within the 75% budget
- [x] On k3d with ArgoCD pointed at the branch, every staging Application
      is Synced and Healthy on the first release, and dev's still are.
      `mikko` signs in to both UIs on the staging hosts through the
      `osaan-staging` realm.
