# Task 06: CloudNativePG and PostgreSQL 18

- **Status:** needs-refinement
- **Iteration:** [4](../iteration-4.md)
- **Covers:** DW-2, DW-4

## Why

`osaan-db` runs PostgreSQL 17.11 under CrunchyData PGO 5.8. PGO 6.0 is out,
a new major, so staying on CrunchyData is a migration too. Its Patroni
StatefulSet uses the `OnDelete` strategy, which `kubectl rollout status`
cannot follow (see [common failures](../../common-failures.md)), and the
`keycloakuser` credentials it generates live in `osaan-dev`, so External
Secrets copies them to the `keycloak` namespace.
[Iteration 1 task 23](../iteration-1/23-no-pgbackrest.md) removed the
backups and left the choice of operator to this task.

## Scope

- `osaan-db` runs under CloudNativePG at its current version, installed
  from its official Helm chart, with the same two databases and users:
  `osaan-db` for the services and `keycloakdb` for Keycloak.
- PostgreSQL 17 → 18. Compose and the services' Testcontainers images
  (`postgres:17.11-alpine` today) follow.
- The users' passwords come from SOPS secrets; Keycloak's lives in the
  `keycloak` namespace as well. External Secrets, its `SecretStore`, RBAC
  and `ExternalSecret` are removed.
- PGO and its CRDs are removed, with the common-failures row about its
  StatefulSet.
- Still no backups in dev.

## Constraints

- **Operator and version:** CloudNativePG, and PostgreSQL 18 in the same
  task. Decided by the PO at refinement.
- The dev data is rebuilt, not migrated: the services seed it from their
  `data.sql` and Keycloak from its realm.
- Runs after [task 03](03-bootstrap-only.md) and
  [task 04](04-secrets.md).

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` checks the `Cluster` resource:
      databases, roles with SOPS password secrets, PostgreSQL 18 image and
      no backups, and that Compose runs the same PostgreSQL version
- [ ] `(cd microservices && ./mvnw verify)` passes with the services'
      Testcontainers on PostgreSQL 18
- [ ] On a fresh cluster, every service and Keycloak connect, and
      `make cluster-verify` passes the smoke and both e2e workflows
- [ ] PGO, External Secrets and their CRDs are gone from the cluster, and
      `make cluster-status` reports every application Synced and Healthy
