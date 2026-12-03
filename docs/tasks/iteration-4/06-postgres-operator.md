# Task 06: PostgreSQL operator

- **Status:** needs-refinement
- **Iteration:** [4](../iteration-4.md)
- **Covers:** DW-4

## Why

`osaan-db` runs PostgreSQL 17.11 under CrunchyData PGO 5.8. PGO 6.0 is out,
a new major, so staying on CrunchyData is a migration too. Its Patroni
StatefulSet uses the `OnDelete` strategy, which `kubectl rollout status`
cannot follow (see [common failures](../../common-failures.md)), and the
`keycloakuser` credentials it generates live in `osaan-dev`, so External
Secrets copies them to the `keycloak` namespace.
[Iteration 1 task 23](../iteration-1/23-no-pgbackrest.md) removed the
backups and left the choice of operator to this task. CloudNativePG 1.30
is the alternative named at planning.

## Scope

- `osaan-db` runs under the chosen operator, at its current version, with
  the same two databases and users: `osaan-db` for the services and
  `keycloakdb` for Keycloak.
- PostgreSQL major version as decided at refinement, with
  `docker-compose.yaml` following.
- Keycloak gets its database credentials as [task 04](04-secrets.md)
  decides.
- Still no backups in dev.

## Constraints

- Runs after [task 03](03-bootstrap-only.md) and
  [task 04](04-secrets.md).
- The dev data is rebuilt, not migrated: the services seed it from their
  `data.sql` and Keycloak from its realm import. (Proposed; confirmed in
  the operator question.)

## Open questions

- CloudNativePG, or CrunchyData PGO 6?
- PostgreSQL 17 → 18 in the same task?

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` checks the database resource:
      databases, users, PostgreSQL image and no backups, and that Compose
      runs the same PostgreSQL version
- [ ] On a fresh cluster, every service and Keycloak connect, and
      `make cluster-verify` passes the smoke and both e2e workflows
- [ ] `make cluster-status` reports the database application Healthy, and
      the old operator and its CRDs are gone from the cluster
