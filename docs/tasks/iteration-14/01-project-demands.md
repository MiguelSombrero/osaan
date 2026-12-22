# Task 01: Demands of a project

- **Status:** needs-refinement
- **Iteration:** [14](../iteration-14.md)
- **Covers:** DW-1

## Why

A project can hold people but cannot say whom it still needs. Today's
subscription comes close and does not fit: it belongs to a manager and not
to a project, and it asks for one person who meets every condition.

## Scope

- The owner adds a demand to their project: catalogue skills with a minimum
  rating each, and the most people who may share them.
- The owner lists a project's demands, with the skills' current names, and
  removes one. Nobody else can do either.
- Each broken rule is refused with a problem code of its own, as the
  project's other rules are.
- Deleting a project deletes its demands.
- A skill deleted from the catalogue does not leave a demand that nobody can
  meet.
- The API with its OpenAPI export committed. No page yet:
  [task 03](03-demands-in-the-ui.md) builds it.

## Constraints

- [Iteration 13](../iteration-13.md) is done.
- project-service owns demands, beside the projects they go with. It gets
  skill names from skill-catalog-service with the caller's token.
- A manager's own subscriptions in Find talent stay as they are.
- The PO accepted these rules, 2026-12-22 ("All as listed"):
  - One to five competences, each a catalogue skill id once, with a minimum
    rating from 1 to 5, as in search and subscriptions
    ([iteration 11 task 18](../iteration-11/18-multi-skill-search.md#constraints)).
  - The number of people is 1 when the request leaves it out, and at most
    the number of competences.
  - A demand says nothing about allocation.
  - It is not edited: the owner removes it and adds another.
    [Task 06](06-add-one-person-from-a-team.md) replaces one the same way.
  - At most ten demands per project. One with the same competences, ratings
    and number of people as another is refused, whatever the order of the
    competences. Both rules hold for two requests at the same moment.
- **A demand with a deleted skill goes as a whole when the project's demands
  are next read.** The PO chose, 2026-12-22, "Remove when next read" over an
  event, so project-service needs no RabbitMQ connection. Only the
  catalogue's answer that the skill is gone removes a demand. When the
  catalogue cannot be reached, the read answers 503 and removes nothing.
- A demand stays until the owner removes it. Nothing marks it fulfilled.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test shows the PO's examples 1, 3 and 4 are accepted and example 2
      (one competence, two people) is refused with its own problem code, as
      are no competences, six, a repeated skill, a skill the catalogue
      lacks, ratings of 0 and 6, zero people, an eleventh demand and an
      identical one with its competences in another order, with
      `./mvnw test` in `microservices`.
- [ ] A test shows a demand without a number of people gets 1, with
      `./mvnw test` in `microservices`.
- [ ] A test shows another manager and an admin get 404 on listing, adding
      and removing a project's demands, and a plain user 403, with
      `./mvnw test` in `microservices`.
- [ ] Tests on PostgreSQL show that deleting a project removes its demands,
      and that of two requests at the same moment for the tenth place, or
      for the same demand, one succeeds, with `./mvnw verify` in
      `microservices`.
- [ ] A test on PostgreSQL shows that listing removes a demand whose skill
      the catalogue no longer has and keeps the others, and that a catalogue
      outage answers 503 and removes none, with `./mvnw verify` in
      `microservices`.
- [ ] `docs/architecture.md` names project-service as the owner of demands
      and lists its call to skill-catalog-service.
- [ ] `make verify` is green.
