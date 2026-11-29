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

**None.**

## Open questions

- Should deleting a skill that profiles use be refused, remove those
  competences, or be allowed while the competences stay?
- If competences of a deleted skill can remain, what should a profile show
  for them: leave them out, or list them as deleted so the user can remove
  them?

## Acceptance criteria

- [ ] After a skill on a profile is deleted, or its deletion is refused,
      `GET /v1/competences` returns 200 with the user's other competences,
      shown by a test run by
      `make verify COMPONENTS=competence-profile-service`
- [ ] The deleted skill is handled the way refinement decides
