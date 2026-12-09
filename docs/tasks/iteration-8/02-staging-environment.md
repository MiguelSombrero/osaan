# Task 02: The `osaan-staging` environment

- **Status:** needs-refinement
- **Iteration:** [8](../iteration-8.md)
- **Covers:** DW-2

## Why

Checked on 2026-12-09: everything Osaan deploys is written for one
environment. The ApplicationSets (`argocd/apps/microservices-appset.yaml`,
`ui-appset.yaml`) read chart and values from `dev`, tags from
`osaan-dev-images`, and deploy to `osaan-dev`. The `osaan` AppProject
allows only `osaan-dev`. Postgres, RabbitMQ, Mailpit and the waypoint are
in `environments/osaan-dev/platform/`, Valkey is one Application into
`osaan-dev`, and the secrets are one KSOPS kustomization. The gateway has
listeners for the `*.local` dev hosts only, and the certificate and the
CoreDNS override name only those.

Keycloak runs once, in the `keycloak` namespace, with its database in
`osaan-dev`'s Postgres cluster (`keycloakdb`). The realm's clients allow
redirects to `https://osaan.local/*` and `https://osaan.admin.local/*`.

A release (task 01) has nowhere to run.

## Scope

- `environments/osaan-staging/` with its own app values, platform
  manifests and SOPS secrets, with passwords of its own.
- An AppProject that allows only the `osaan-staging` namespace.
- Its own Postgres cluster, RabbitMQ, Valkey, Mailpit and waypoint.
- Staging hosts on the gateway, in the certificate and in the CoreDNS
  override.
- ApplicationSets that read `environments/osaan-staging/release.yaml` and
  take the chart and values from its version tag, not from `dev`, and the
  images by digest.
- The namespace enforces Pod Security `restricted` and is in the ambient
  mesh, like `osaan-dev`.
- `scripts/memory-budget.mjs` counts staging, and `make verify` stays
  within the 75% budget.

## Constraints

- **A namespace in the k3d cluster first** (PO, 2026-12-06,
  [iteration 8](../iteration-8.md#decided-before-refinement)). The files
  under `environments/osaan-staging/` must not depend on sharing the
  cluster with dev, so the later cloud k3s VM can reuse them.
- **The registry holds what is the same in every environment**
  ([iteration 7 task 11](../iteration-7/11-app-registry.md)): staging
  reads `apps.json`, and its environment facts stay under
  `environments/osaan-staging/`.
- The memory budget is 75% of what the node can allocate (PO). Measured
  on 2026-12-09: 6968 Mi, 51% of 13.4 GiB, before staging.
- Iteration 9 counts on about 1.3 GiB of the budget being left after
  staging.

## Open questions

1. A realm in the shared Keycloak, or a Keycloak of its own (about
   0.6 GiB more).
2. The hostnames.
3. Whether staging's data is seeded like dev's, and whether it is kept
   between promotions.
4. Where the app values come from: dev's values at the version tag with a
   thin staging overlay, or a full copy of their own.

## Acceptance criteria

- [ ] A scripts test fails today and passes after: every app in the
      registry renders a staging Application whose destination is
      `osaan-staging`, whose project allows only that namespace, and whose
      source revision is the version in `release.yaml`.
      `node --test scripts/*.test.mjs`
- [ ] `make verify` passes, and `scripts/memory-budget.mjs` reports staging
      within the 75% budget
- [ ] On k3d with ArgoCD pointed at the branch, every staging Application is
      Synced and Healthy, and a signed-in user reaches both UIs on the
      staging hosts
