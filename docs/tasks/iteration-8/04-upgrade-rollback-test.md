# Task 04: Upgrade and rollback tested on staging

- **Status:** done
- **Iteration:** [8](../iteration-8.md)
- **Covers:** DW-4

## Why

Dev cannot test an upgrade. It redeploys on every merge, and its data is
disposable: tasks may wipe the database. Checked on 2026-12-09:

- Each of the four services runs Flyway against the shared database, with
  a history table of its own (`flyway_<service>`), and three of them seed
  data in a `V2__seed_*.sql` migration. Nothing runs a new migration
  against data an older release wrote.
- The app chart's Deployments use `strategy: Recreate`, so a pod of each
  app is down while it is replaced. The consumers bind durable queues
  through consumer groups, but nothing checks that events sent during the
  update are delivered.
- Sessions live in Valkey. Nothing checks that a signed-in user stays
  signed in across an upgrade.
- Nothing states that a release's migrations must not break the release
  before it, which a rollback relies on.

## Scope

- **A rehearsal.** A make target, run on a promotion PR's branch before
  its merge:
  1. It pauses staging's auto-sync.
  2. With the previous release running, it writes data and starts a
     session.
  3. It syncs staging to the PR's version, and checks that the Flyway
     migrations applied to that data, that RabbitMQ events sent during the
     update arrived, and that the session survived.
  4. It syncs back to the previous release on the new schema and runs the
     smoke suite.
  5. It restores auto-sync however the run ends.

  Merging the PR then promotes for real.
- **The promotion PR** that the release workflow opens says to run the
  rehearsal and report its result before merging.
- **The rule.** `microservices/CLAUDE.md` says that a release's migrations
  must not break the release before it, next to its Flyway rule.

## Constraints

- **The rehearsal runs on every promotion.** Decided by the PO at
  refinement on 2026-12-09 ("Every promotion"). Events and sessions can
  break without any migration. Rejected: running it only for releases
  with migrations.
- **It rehearses before the merge.** Decided by the PO at refinement on
  2026-12-09 ("Rehearse before merge"). It moves staging the way
  `cluster-verify` moves dev, so a broken upgrade never stays on staging.
  Rejected: merging the PR and then its revert, which leaves a broken
  upgrade on staging and costs two PRs.
- **The rule goes where a migration's author reads it:**
  `microservices/CLAUDE.md`, beside "Never edit a committed Flyway
  migration".
- Staging's data is seeded once and kept
  ([task 02](02-staging-environment.md)), and the rehearsal does not wipe
  it.
- Promotion and rollback are pull requests
  ([task 03](03-promotion-rollback.md)).

## Open questions

**None.**

## Acceptance criteria

- [x] A scripts test fails today and passes after: the rehearsal restores
      staging's auto-sync and version however a step fails.
      `node --test scripts/*.test.mjs`
      Seen: `scripts/staging-rehearsal.test.mjs` failed with a missing module
      before the script existed; 577 scripts tests pass now. It makes each
      step throw in turn, each check report a problem, the way back fail to
      roll out and each restore fail, and asserts that auto-sync, the
      ApplicationSet's read, the previous release and the TestTriggers are
      back, and the database too when a migration ran.
- [x] The rehearsal fails on a version whose migration breaks the previous
      release, shown with a locally built image on a throwaway branch and
      linked in the PR. It passes on a real promotion.
      Seen on 2026-12-11, staging on v2026.12.2. A real promotion:
      v2026.12.1 to v2026.12.2 passed (no migration in it; event, data and
      session checks, the way back and `staging-smoke` passed). Three
      breaking versions, each the v2026.12.2 competence-profile-service
      image rebuilt `FROM` the one on the k3d node with one more migration,
      failed and left staging as it was, database and all: one that renames
      `competences.rating` (the update's data check answered 502), one that
      deletes V1 from Flyway's history (the history check), and one that
      changes V2's checksum, which passed the whole update and failed on the
      way back, where the previous release crash-looped on the new schema.
      The runs' output is in the PR.
- [x] `make verify` passes
      Seen: `make verify COMPONENTS=scripts,release` locally (the services
      and UIs are untouched and run in CI on the pull request).
