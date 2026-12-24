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

## Scope

- An unknown skill has one status and one problem type in all three services,
  and osaan-ui's message for it is specific.
- Someone else's competence is answered like someone else's project.
- competence-matching-service's export has the 503.

## Constraints

- Every error is `application/problem+json` and is tested against the spec
  ([Key decisions](../../architecture.md#key-decisions)).
- A demand whose skill was deleted later is cleaned up when it is read. That
  stays.
- Follows [task 01](01-bounded-dependencies.md), which changes the shared
  handler, and [task 10](10-responses-say-what-they-hold.md), which changes the
  same exports.

## Open questions

- Which status does an unknown skill get? Suggested: 404 with one shared problem
  type, which two of the three services nearly do today.
- Is someone else's competence 404? Suggested: yes, as it tells nothing about
  what exists.

## Acceptance criteria

- [ ] Tests in the three services show the same status and type for an unknown
      skill, with `./mvnw test` in `microservices`. They fail today.
- [ ] A test shows the agreed status for someone else's competence, with
      `./mvnw test` in `microservices`.
- [ ] A test shows My skills naming the problem from its type, with `npm test`
      in `ui/osaan-ui`. It fails today.
- [ ] `make verify` is green.
