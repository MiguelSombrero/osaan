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

- Each time a rating is set or changed, up or down, the level and the time
  are kept. Saving the same rating again adds nothing.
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

## Open questions

1. **What happens to the history when a user removes a skill?**
   - **It goes too** (recommended): what a person takes off their profile is
     gone, and adding the skill again starts afresh.
   - **It is kept,** and shows again if they add the skill back. A manager
     could then also see that a skill was removed.
2. **Do quick corrections count?** Someone taps 3, then 4 a minute later.
   Recommended: keep the last rating of each day, so that a slip is not
   shown as growth. The alternative keeps every change.
3. **May every manager see every employee's history?** Recommended: yes, as
   with competences in Find talent. The alternative, only the people in a
   manager's own projects, needs project-service to be asked each time.
4. **Do we tell users that managers see this?** Ratings are the user's own
   estimate, and knowing that a drop is seen may make people avoid lowering
   one. Recommended: yes, in words beside the history
   ([task 10](10-show-skill-growth.md)).
5. **How long is history kept?** Recommended: as long as the competence. A
   handful of rows per skill needs no clean-up.
6. **Should the seed data have a history?** Recommended: yes, a year of
   changes for a few people, growth and decline, in dev only, so that task 10
   can be looked at and tested.

## Acceptance criteria

- [ ] Tests on PostgreSQL show that both ways of saving add an entry with the
      level and time when a rating goes up or down, that the same rating adds
      none, and that existing competences have a first entry after the
      migration, with `./mvnw verify` in `microservices`.
- [ ] Controller and security tests show that the owner, a manager and an
      admin read a history, another plain user gets 403 and no token 401, with
      `./mvnw test` in `microservices`.
- [ ] A test shows that a deleted skill leaves no history behind, with
      `./mvnw verify` in `microservices`.
- [ ] `docs/architecture.md` names the history among what
      competence-profile-service owns.
- [ ] `make verify` is green.
