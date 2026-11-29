# Task 26: A deleted skill does not take the whole profile with it

- **Status:** needs-refinement
- **Iteration:** [1](../iteration-1.md)
- **Covers:** none

## Why

`GET /v1/competences` returns 404 for a user's whole profile when one of its
competences refers to a skill that no longer exists.
`CompetenceService.getProfile` looks up each competence's skill in
skill-catalog-service and lets the not-found answer propagate, and the shared
exception handler passes it on as 404. Nothing stops an admin from deleting
a skill that profiles use: skill-catalog-service deletes it without a check,
and `competences.skill_id` has no foreign key.

Found during [task 20](20-jvm-memory.md)'s load test, where a profile read
returned 404 while another request was deleting a skill. That a competence
left behind keeps the profile failing follows from the code; it has not been
reproduced.

## Scope

- A skill that has been deleted, or cannot be deleted, no longer leaves a
  user unable to see the rest of their profile.

## Constraints

- **Delete, then clean up by event.** Deleting a skill stays allowed.
  skill-catalog-service publishes a `SkillDeletedEvent` (in `osaan-core`,
  beside `SkillCreatedEvent`), and competence-profile-service removes the
  competences that refer to it. Decided by the PO at refinement.
- **A read in between leaves the skill out.** Until the event is handled, a
  profile read leaves out a competence whose skill the catalog answers
  with 404. Any other catalog failure still fails the read. Decided by the
  PO at refinement.
- The profile API contract and osaan-ui do not change. Subscriptions in
  competence-matching-service match by skill name and stay as they are.

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=competence-profile-service` runs a test
      showing that, when the catalog answers 404 for one competence's
      skill, `GET /v1/competences` returns 200 with the user's other
      competences
- [ ] `make verify COMPONENTS=skill-catalog-service` runs a test showing
      that deleting a skill publishes a `SkillDeletedEvent`
- [ ] `make verify COMPONENTS=competence-profile-service` runs an
      integration test showing that a `SkillDeletedEvent` received from a
      real RabbitMQ removes every competence of that skill and no other
