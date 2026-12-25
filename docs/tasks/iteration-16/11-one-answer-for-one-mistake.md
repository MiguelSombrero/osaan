# Task 11: The same mistake gets the same answer

- **Status:** needs-refinement
- **Iteration:** [16](../iteration-16.md)
- **Covers:** DW-8

## Why

The services answer the same mistake differently:

- **A skill the catalog does not have:** 404 without a problem type in
  competence-profile-service, 400 with a general text in
  competence-matching-service, and 404 with a type of its own in
  project-service. My skills has to guess what a 404 meant and look every
  selected skill up again.
- **Something that belongs to someone else:** 403 for a competence, 404 for a
  subscription or a project.
- **The catalog is down:** competence-matching-service answers 503, but its
  export does not say so.
- **An unknown sort:** the catalog's lists sort by any field name. One that does
  not exist may answer 500, where other invalid input answers 400.

## Scope

- An unknown skill is a 404 with one problem type in all three services, which
  lists the ids of the missing skills. osaan-ui's message for it is specific, and
  My skills takes off exactly those skills without looking the others up.
- Changing or removing someone else's competence answers 404, like someone else's
  project.
- A sort by a field the catalog's lists do not have answers 400.
- competence-matching-service's export has the 503.

## Constraints

- PO, 2026-12-25: 404 naming the skills, and 404 for someone else's competence.
  Reading a colleague's rating history without being a manager stays 403.
- PO, 2026-12-25: the unknown sort, a smaller finding of the sweep, is part of
  this task. If its test cannot be made to fail, only that part is dropped.
- osaan-ui's backend passes on only the problem fields it knows, so it needs the
  new one.
- Every error is `application/problem+json` and is tested against the spec
  ([Key decisions](../../architecture.md#key-decisions)).
- A demand whose skill was deleted later is cleaned up when it is read. That
  stays.
- Follows [task 01](01-bounded-dependencies.md), which changes the shared
  handler, and [task 10](10-responses-say-what-they-hold.md), which changes the
  same exports.

## Open questions

**None.**

## Acceptance criteria

- [ ] Tests in the three services show the same 404, type and missing ids for
      an unknown skill, with `./mvnw test` in `microservices`. They fail today.
- [ ] Tests show 404 for changing and for removing someone else's competence,
      with `./mvnw test` in `microservices`. They fail today.
- [ ] A test shows 400 for a sort by an unknown field, with `./mvnw verify` in
      `microservices`. It fails today.
- [ ] A test shows My skills naming and taking off the missing skills from the
      problem alone, with `npm test` in `ui/osaan-ui`. It fails today.
- [ ] `make verify` is green.
