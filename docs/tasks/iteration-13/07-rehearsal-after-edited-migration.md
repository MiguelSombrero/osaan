# Task 07: Decide what the staging rehearsal does when a migration was edited

- **Status:** dropped
- **Iteration:** [13](../iteration-13.md)
- **Covers:** DW-5

## Why

`make staging-rehearsal` writes marker data on the previous release, checks
it on the target and rolls back. An edit to a migration already applied by
the previous release can stop the target at Flyway validation.

- Commit `a9f0c012` (2026-12-14, iteration 11 task 05) folded the rating time
  into that service's `V1__create_competences.sql` and
  `V2__seed_competences.sql` and deleted `V3` and `V4`, after `v2026.12.2`
  (2026-12-11) was released. It followed the PO's review of PR 228: in
  development, edit the migration files and recreate the database.
- Staging's database, when first checked on 2026-12-20, held baseline `0`,
  version `1` with checksum `348196895` and version `2` with checksum
  `1435267042` from `v2026.12.2`. An image carrying the edited files cannot
  start against that history.
- [`microservices/CLAUDE.md`](../../../microservices/CLAUDE.md) forbids editing
  a committed migration, "not even a comment", and says a release's
  migrations must not break the release before it. The edit broke both for a
  release that had shipped.

Staging now runs `v2026.12.4`. Its [promotion rehearsal](https://github.com/MiguelSombrero/osaan/pull/286)
passed from `v2026.12.3` and back, and both releases contain the same
competence-profile migrations. The current dev branch preserves the
migrations in `v2026.12.4` and adds project-service migrations. The earlier
checksum conflict therefore applies to rehearsals across the historical
edit. [DW-5](../iteration-13.md#done-when) still requires rehearsing the
release that first carries project-service.

## Scope

The original scope covered how rehearsal and release handle edits to applied
migrations. The PO dropped it once the promotion rehearsal passed and staging
moved past the incompatible migration history.

## Constraints

- PO decision: "Drop task 07 because the original blocker cleared. Keep
  the existing written migration rule."
- Keep the append-only migration rule in
  [microservices/CLAUDE.md](../../../microservices/CLAUDE.md). The project
  release still needs the ordinary staging rehearsal for DW-5.

## Open questions

**None.**

## Acceptance criteria

- [ ] A rehearsal test with a service whose migration checksum differs from
      the history in staging's database shows the chosen behaviour: today it
      fails because the target never becomes ready. Run
      `node --test scripts/staging-rehearsal.test.mjs`.
- [ ] The release instructions in `README.md` say what the operator does in
      that case.
- [ ] `make staging-rehearsal` between two releases that differ by an
      edited migration ends as the chosen behaviour says, and staging is
      back at its release with its database as before. The PR names the
      two releases and the result.
- [ ] If a check on edited migrations is chosen, it fails on the edit of
      `V1` and `V2` of `a9f0c012` and passes on a new migration. Run
      `make verify COMPONENTS=scripts`.
