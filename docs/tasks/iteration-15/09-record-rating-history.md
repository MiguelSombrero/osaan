# Task 09: Record how ratings change

- **Status:** needs-refinement
- **Iteration:** [15](../iteration-15.md)
- **Covers:** DW-8

## Why

A person's growth in a skill cannot be shown, because nothing remembers it. A
new rating overwrites the old one, and `competences` keeps only the time of
the last change. Every change made before this task ships is lost for good, so
it is worth shipping early, before there is a page to show it.

## Scope

- When a rating is set or changed, up or down, the level and the time are
  kept, one entry for each day. Saving the same rating again adds nothing.
- Existing competences start their history with today's rating.
- A user reads the history of their own competences, and a manager that of any
  employee. Any other signed-in user is refused, and nothing they can read
  gives away that a history exists.
- A skill deleted from the catalogue takes its history with it.
- The API with its OpenAPI export committed. No page yet:
  [task 10](10-show-skill-growth.md) builds it.

## Constraints

- **Who sees it.** PO, 2026-12-22: "this history should be visible, but only
  for managers and user itself. Idea is that managers can track employees
  growth or degrowth." An admin counts as a manager, as everywhere in Osaan.
- competence-profile-service owns the history, beside the ratings.
- Ratings are written in two ways today, one competence at a time and several
  at once, and a database trigger keeps the time of the last change for both.
  The history must miss neither.
- The schema change is a new Flyway migration. The release before it must
  still run on the new schema.
- Most seeded ratings have no time, so their first entry cannot claim one.
- [Task 02](02-read-a-colleagues-profile.md)'s read, which any signed-in user
  may call, never carries the history.
- **The last rating of each day is kept** (PO, 2026-12-23: "Last of the day").
  A later change on the same day replaces the earlier one. A day is a day in
  Finnish time. A day that ends at the level of the entry before it is not a
  change, and no read returns it.
- PO, 2026-12-23: the history goes when the user removes the skill, and adding
  it again starts afresh. Otherwise it is kept as long as the competence.
- PO, 2026-12-23: every manager reads every employee's history.
- PO, 2026-12-23: the example data has a year of changes for a few people,
  growth and decline, in dev and local runs and not on staging.
  project-service's `V3__seed_example_projects.sql` and `ExampleProjectsConfig`
  show how. An example's last level is the rating the person has, so a
  competence whose rating was changed since it was seeded gets none.
- PO, 2026-12-23: users are told that managers see it
  ([task 10](10-show-skill-growth.md)).

## Open questions

**None.**

## Acceptance criteria

- [ ] Tests on PostgreSQL show that both ways of saving add an entry with the
      level and time when a rating goes up or down, that the same rating adds
      none, and that existing competences have a first entry after the
      migration, with `./mvnw verify` in `microservices`.
- [ ] Tests on PostgreSQL show that a second change on one day replaces the
      first, that a change just after midnight in Finland is a new day, that a
      day ending at the level before it is not returned, and that removing a
      competence removes its history, with `./mvnw verify` in `microservices`.
- [ ] A test shows that the examples are added for the dev realm and not for
      staging's, with `./mvnw verify` in `microservices`.
- [ ] Controller and security tests show that the owner, a manager and an
      admin read a history, another plain user gets 403 and no token 401, with
      `./mvnw test` in `microservices`.
- [ ] A test shows that a deleted skill leaves no history behind, with
      `./mvnw verify` in `microservices`.
- [ ] `docs/architecture.md` names the history among what
      competence-profile-service owns.
- [ ] `make verify` is green.
