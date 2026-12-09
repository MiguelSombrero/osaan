# Task 04: Upgrade and rollback tested on staging

- **Status:** needs-refinement
- **Iteration:** [8](../iteration-8.md)
- **Covers:** DW-4

## Why

Dev cannot test an upgrade. It redeploys on every merge, and its data is
disposable: tasks may wipe the database. Checked on 2026-12-09:

- Each of the four services runs Flyway against the shared database, with
  a history table of its own (`flyway_<service>`), and three of them seed
  data in a `V2__seed_*.sql` migration. Nothing runs a new migration
  against data an older release wrote.
- The app chart's Deployments use `strategy: Recreate`, so a pod of each app
  is down while it is replaced. Nothing checks that RabbitMQ events sent
  meanwhile are delivered.
- Sessions live in Valkey. Nothing checks that a signed-in user stays
  signed in across an upgrade.
- Nothing states that a release's migrations must not break the release
  before it, which a rollback relies on.

## Scope

- Staging runs the previous release with data, is promoted to the new one,
  and a test checks that:
  - the Flyway migrations apply to that data;
  - RabbitMQ events keep flowing during the update;
  - a session started before the update survives it.
- Staging then rolls back to the previous release on the new schema, and
  the smoke suite passes again.
- The rule that a release's migrations must not break the release before
  it is written where whoever writes a migration reads it.

## Constraints

- Promotion and rollback are pull requests
  ([task 03](03-promotion-rollback.md)).
- Dev's data is disposable; staging's is not wiped by this test.

## Open questions

1. Whether the test runs on every promotion or only when a release
   contains migrations.
2. How the test drives the upgrade: by merging and reverting the
   promotion PR, or by syncing staging to the new version itself before
   the merge, as `cluster-verify` does for dev.
3. Where the rule is written down.

## Acceptance criteria

- [ ] The test fails on a release whose migration breaks the previous
      release (shown on a throwaway branch, linked in the PR), and passes
      on the real one
- [ ] `make verify` passes
