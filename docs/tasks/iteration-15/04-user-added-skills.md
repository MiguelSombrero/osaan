# Task 04: User-added skills in the catalogue

- **Status:** needs-refinement
- **Iteration:** [15](../iteration-15.md)
- **Covers:** DW-3

## Why

Only an admin can add a skill (`POST /v1/admin/skills`). An employee whose
skill is missing cannot put it on their profile. The catalogue also knows
nothing about a skill but its name, so it could not tell an added one from a
reviewed one.

## Scope

- A skill keeps its source, admin or user, and whether it is approved.
- Any signed-in user adds a skill. It starts unapproved, whatever the request
  says. One an admin adds is approved from the start, as are all existing
  skills.
- A user-added skill keeps who added it, so that a later notification can
  reach them.
- A name the catalogue already has is refused with 409, whatever its case, and
  also when two people add it at the same moment.
- Reads of the catalogue include unapproved skills and say whether each is
  approved. The time a user added a skill is kept, for the review.
- The user's own profile (`GET /v1/competences`) says which of its skills are
  waiting.
- The API with its OpenAPI export committed. The review follows in
  [task 05](05-decide-on-added-skills.md), the pages in
  [06](06-admin-review-page.md) and [07](07-add-a-missing-skill.md).

## Constraints

- skill-catalog-service owns the source, the approval and the decision.
- The schema change is a new Flyway migration. The release before it must
  still run on the new schema, so new columns have defaults that make its
  inserts valid.
- Valkey keeps a skill for up to an hour, so an entry written before this
  change has neither new field. It must not be read as unapproved.
- No notification to the user in this iteration (PO, 2026-12-22: "not for
  now").
- **An unapproved skill shows everywhere** (PO, 2026-12-23):
  anyone finds and rates it, and Find talent, subscriptions and demands use it
  as any other. Only My skills marks it as waiting, in the catalogue and in
  the user's own competences. Home, profiles, Find talent and projects show it
  without the mark.
- **A rejection is not remembered** (PO, 2026-12-23): the skill is deleted, and
  the same name can be added again.
- PO, 2026-12-23: of who added a skill only their Keycloak user id is kept.
- No read returns the id of who added a skill.
- PO, 2026-12-23: a person has at most 20 skills waiting at a time. One more is
  refused with a problem type of its own.
- PO, 2026-12-23: a user's skill name follows the admin's rules, 1 to 50
  characters.
- PO, 2026-12-23: an admin who adds a name that is already waiting gets 409
  with a problem type of its own, so that the admin UI can point to the review.
- competence-profile-service may run before or after the catalogue it reads is
  updated. A skill that comes without the approval is read as approved.

## Open questions

**None.**

## Acceptance criteria

- [ ] Controller and security tests show that a plain user adds a skill, that
      it is unapproved with source user even when the request claims
      otherwise, that an admin's is approved with source admin, and that no
      token answers 401, with `./mvnw test` in `microservices`.
- [ ] Tests on PostgreSQL show that existing skills are approved after the
      migration, and that of two requests at the same moment for one name one
      succeeds and the other gets 409, with `./mvnw verify` in
      `microservices`.
- [ ] A test on Valkey shows that an entry cached without the new fields is
      not read as unapproved, with `./mvnw verify` in `microservices`.
- [ ] Tests show that the catalogue's search and reads by id and name return an
      unapproved skill marked as such, and that the user's own profile marks it
      too and reads a skill without the field as approved, with
      `./mvnw verify` in `microservices`.
- [ ] Tests show that the 21st waiting skill of one person is refused, and that
      an admin adding a waiting name gets its own problem type, with
      `./mvnw verify` in `microservices`.
- [ ] `docs/architecture.md` says that users add skills and admins approve
      them.
- [ ] `make verify` is green.
