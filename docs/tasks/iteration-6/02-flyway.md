# Task 02: Flyway migrations per service, seeds applied once

- **Status:** in-progress
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-2

## Why

`osaan-core/src/main/resources/osaan-defaults.yaml:71-73` sets
`spring.sql.init.mode: always`, so every service runs its `schema.sql` and
`data.sql` on every start, in k3d too.

The competence seed in
`competence-profile-service/src/main/resources/data.sql` ends each insert
with `ON CONFLICT (id) DO NOTHING`. PostgreSQL only skips a conflict on the
named target, and `schema.sql:10` adds a unique index on
`(employee_id, skill_id)`. So when a user deletes a seeded competence and
adds the same skill again (it gets a new id), the next restart hits that
index. Startup fails and the pod crash-loops. Seed rows that users or
admins delete also come back on restart: skills, and with them the
competences that `SkillDeletedEvent` removed.

Nothing is versioned. `employee-service/src/main/resources/schema.sql:11`
already carries a hand-written `ALTER TABLE … ADD COLUMN IF NOT EXISTS`, and
every later column change would need idempotent DDL run on every boot.
Every service also runs `CREATE EXTENSION IF NOT EXISTS pgcrypto`, which
PostgreSQL 18 does not need for `gen_random_uuid()`. Queried columns lack
indexes, and required ones lack `NOT NULL`:

- search and `deleteBySkillId` filter on `competences.skill_id`;
- matching runs `UPPER(skill) = UPPER(?) AND rating <= ?`;
- `competences.employee_id`, `skill_id`, `rating` and `subscriptions.rating`
  are nullable while the Java fields are primitives.

## Scope

- Each of the four services runs Flyway with its own history table in the
  shared `public` schema. Today's `schema.sql` becomes its `V1`, with
  `NOT NULL` on the required columns, the missing indexes, and no
  `pgcrypto`.
- The seeds become a versioned migration of their own, applied once. k3d
  and the Compose `local` profile keep the same test data, and `CLAUDE.md`'s
  seeded users and skill matrix stay true.
- `spring.sql.init` and every `schema.sql` and `data.sql` are gone.
- The services' test setups (Testcontainers ITs) run the same migrations.

## Constraints

- **Flyway per service, own history table.** Decided by the PO at
  refinement ("Flyway per service"). Adds `spring-boot-starter-flyway`, at
  the version Spring Boot 4.2's parent manages. Read Boot's Flyway docs for
  that version: Boot 4 split its auto-configuration into modules. Each
  service sets `spring.flyway.table` (for example
  `flyway_employee_service`), so the four histories share `public` without
  seeing each other.
- **No data migration.** The iteration-wide rule ([iteration 6](../iteration-6.md)):
  the osaan-dev database is reset once when this lands, so `V1` runs on an
  empty schema. No `baseline-on-migrate`.
- A schema per service with its own role was offered and not chosen.
- **Implementation note (baseline).** The four histories share `public`, so
  every service but the first one to start finds tables that are not its own
  and Flyway refuses them without a baseline (seen on k3d: three of four
  services crash-looped). `osaan-defaults.yaml` therefore sets
  `baseline-on-migrate` with `baseline-version: 0`: version 0 sits before `V1`,
  so nothing is skipped and an old database still fails on `V1`. This departs
  from "no baseline-on-migrate" in the letter, not in the intent; the PO
  confirms it in review.
- The migrations are plain SQL under `db/migration`. No Java migrations.

## Open questions

**None.**

## Acceptance criteria

- [x] `./mvnw -pl competence-profile-service -am verify` in `microservices`:
      a repository IT applies the migrations,
      deletes a seeded competence, saves the same skill again under a new
      id, then runs Flyway again: it starts cleanly and the user's row is
      kept. It fails today against `data.sql`
- [ ] Every service's ITs pass on the migrations
      (`(cd microservices && ./mvnw verify)`), and `make verify` passes
- [ ] On k3d, after the database reset, `make cluster-verify` passes the
      smoke and both e2e workflows. A second rollout of every service
      leaves each `flyway_*` history table unchanged
