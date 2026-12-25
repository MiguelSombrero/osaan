# Task 13: Renovate updates staging's platform images with dev's

- **Status:** needs-refinement
- **Iteration:** [16](../iteration-16.md)
- **Covers:** DW-9

## Why

Renovate reads the image versions under `environments/osaan-dev/` only.
Staging has its own PostgreSQL, RabbitMQ and Mailpit, and its own Keycloak realm
sync job. They have the same versions as dev today, but the next update moves
dev alone. Staging then falls behind unseen, and a release is rehearsed on
another platform than the one dev ran it on.

## Scope

- Renovate reads every image version in staging's platform and realm sync
  manifests that it reads in dev's.
- One pull request updates an image in both environments.

Not in this task: the apps' own images in staging, which a release sets.

## Constraints

- PO, 2026-12-25: this smaller finding of the sweep is a task.
- Keep the existing groups and schedule.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test runs the real Renovate and finds staging's PostgreSQL, RabbitMQ,
      Mailpit and realm sync images among the dependencies it reads, with
      `node --test scripts/renovate.test.mjs`. It fails today.
- [ ] A change under `environments/osaan-staging/platform/` or its
      `keycloak-realm/` selects the `renovate` component, shown by a test with
      `node --test scripts/verify.test.mjs`. It fails today.
- [ ] `make verify` is green.
