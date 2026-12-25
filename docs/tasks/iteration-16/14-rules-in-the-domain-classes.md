# Task 14: Competence and Subscription keep their own rules

- **Status:** needs-refinement
- **Iteration:** [16](../iteration-16.md)
- **Covers:** DW-10

## Why

`Competence` and `Subscription` are plain holders of data with setters. Their
rules live elsewhere: a rating's range in the request type and the database, a
subscription's one to five conditions on different skills in
`ManageSubscriptionsService`. Any new code path can make an invalid one, and
fails only at the database or not at all.
[The conventions](../../../microservices/CLAUDE.md) want business logic in the
domain layer, where project-service has it.

## Scope

- No `Competence` with a rating outside 1 to 5 can be made or changed into one.
- No `Subscription` can be made without one to five conditions on different
  skills, each with a minimum of 1 to 5.
- The application services no longer repeat these rules.

Not in this task: any change in what the APIs answer, and the other entities.

## Constraints

- PO, 2026-12-25: this smaller finding of the sweep is a task.
- The checks of the request types stay: they are in the OpenAPI exports.
- Follows [tasks 02](02-publish-without-holding-the-request.md),
  [04](04-rating-changes-that-overlap.md) and
  [11](11-one-answer-for-one-mistake.md), which change the same services.

## Open questions

**None.**

## Acceptance criteria

- [ ] Tests of `Competence` and `Subscription` without Spring show each rule
      refusing what breaks it, with `./mvnw test` in `microservices`. They fail
      today.
- [ ] The controller tests of both services pass unchanged, with `./mvnw test`
      in `microservices`.
- [ ] `make verify` is green.
