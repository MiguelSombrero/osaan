# Task 23: PostgreSQL runs without pgBackRest in dev

- **Status:** done
- **Iteration:** [1](../iteration-1.md)
- **Covers:** DW-7
- **PR:** [#37](https://github.com/MiguelSombrero/osaan/pull/37)

## Why

`osaan-db` configures a pgBackRest repository. PGO runs a repo-host pod
for it (pgBackRest plus an Istio sidecar, about 60 Mi), a pgBackRest
sidecar in the database pod and a 1 Gi volume. Nobody restores from these
backups: the dev database holds seeded test data. PGO 5.8.9 makes
`spec.backups` optional.

## Scope

- `osaan-db` runs without backups, without the repo-host pod and its
  volume.
- The database, its users and every service's data work as before.

## Constraints

- Dev only. Choosing between CrunchyData and CloudNativePG stays in
  [iteration 4](../iteration-4.md) item 6.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=scripts` tests that the `PostgresCluster`
      manifest declares no backups.
- [x] With ArgoCD pointed at the branch, no `osaan-db-repo-host` pod runs,
      `make cluster-verify` passes, and the memory recovered is recorded in
      the PR.
