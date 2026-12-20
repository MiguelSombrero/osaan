# Task 07: Decide what the staging rehearsal does when a migration was edited

- **Status:** needs-refinement
- **Iteration:** [13](../iteration-13.md)
- **Covers:** DW-5

## Why

`make staging-rehearsal` rehearses a promotion: it writes marker data with the
previous release running, points staging at the new release, then back. For
competence-profile-service, the next release cannot pass it.

- Commit `a9f0c012` (2026-12-14, iteration 11 task 05) folded the rating time
  into that service's `V1__create_competences.sql` and
  `V2__seed_competences.sql` and deleted `V3` and `V4`, after `v2026.12.2`
  (2026-12-11) was released. It followed the PO's review of PR 228: in
  development, edit the migration files and recreate the database.
- Staging's database, read on 2026-12-20, holds that service's history as
  baseline `0`, `1` with checksum `348196895` and `2` with checksum
  `1435267042`, the files of `v2026.12.2`, so its tables are the old ones.
- The new release's image carries the edited files, so Flyway refuses to
  start it on those checksums: `waitForRelease` for the target can never
  finish. The rehearsal needs the previous release's tables to write its
  marker data, and the new release's tables to start the new image, at the
  same time.
- [`microservices/CLAUDE.md`](../../../microservices/CLAUDE.md) forbids editing
  a committed migration, "not even a comment", and says a release's
  migrations must not break the release before it. The edit broke both for a
  release that had shipped.

The next release will hit this, and with it [DW-5](../iteration-13.md#done-when),
which needs the rehearsal to pass for the release that carries the project
service ([task 02](02-project-service-in-the-cluster.md)).

## Scope

- When a service's migration was edited since the release staging runs, the
  rehearsal and the release process do something defined and documented,
  instead of ending in a pod that never starts.
- Whatever is chosen, a rehearsal still ends with staging put back as it was,
  its database restored from the dump.
- What the rule is for editing a committed migration is stated once and kept
  by a check, or is stated as changed.

## Constraints

**None.**

## Open questions

- **What does the rehearsal do when a migration's checksum differs from
  staging's history?** Options: (a) it drops that service's tables before the
  rehearsal and the previous release recreates them, so the marker data and
  the check still run on the old schema (the new image then migrates a fresh
  database, not an upgrade); (b) it stops with a message that names the
  service and the migrations, and the release process says what the operator
  does; (c) it is skipped for that service with a stated reason in the PR; (d)
  the release process requires recreating staging's tables first, and the
  rehearsal only checks that this was done.
- **Is editing a committed migration allowed while Osaan has only seeded
  data?** Options: (a) no: add a migration, as `microservices/CLAUDE.md`
  says, and the edit of `V1` and `V2` is repaired or accepted once; (b) yes
  before a release names the service, and `microservices/CLAUDE.md` says so
  and what then happens at the release.
- **Is there a check that fails a PR which edits a migration a release
  contains?** Options: (a) yes, in `make verify`, against the latest release's
  files; (b) no, the rule in `microservices/CLAUDE.md` is enough.
- **Is staging's database recreated before the next release, whatever the
  rehearsal does?** It holds only what the rehearsal and the smoke suite wrote.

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
