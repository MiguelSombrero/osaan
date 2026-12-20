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
- A demand for more people than it has competences is refused, with a
  problem that says why.
- Deleting a project deletes its demands.
- A skill deleted from the catalogue does not leave a demand that nobody can
  meet.

## Constraints

- [Iteration 13](../iteration-13.md) is done.
- A manager's own subscriptions in Find talent stay as they are.
- Conditions are catalogue skill ids, never names, and the bounds are those
  of search and subscriptions: one to five conditions, each skill once,
  ratings 1 to 5
  ([iteration 11 task 18](../iteration-11/18-multi-skill-search.md#constraints)).

## Open questions

1. **One to five competences, as in search?** Recommended: yes. A demand
   then takes at most five people. A project with a bigger need has several
   demands.
2. **Does the owner give the number of people, or does it default?**
   Recommended: it defaults to 1, as in examples 1 and 3, and the owner
   raises it.
3. **Does a demand say how much allocation it needs**, such as "Java 4, at
   least 50%"? The request does not mention it. Recommended: no. The teams
   show how much of each person is free
   ([task 02](02-matching-teams.md), question 3).
4. **What happens to a demand whose skill is deleted?** Recommended: the
   whole demand goes, as the PO chose for subscriptions ("Remove the whole
   subscription", 2026-12-16), since dropping one competence would widen
   what was asked for.
5. **Can a demand be edited?** Recommended: no, it is removed and added
   again, as a subscription is.
6. **Is a demand ever fulfilled?** Nothing in the request closes one when
   its people are in the project. Recommended: it stays until the owner
   removes it, and [task 04](04-add-a-matching-team.md) offers to remove it
   when a team is taken in.
7. **Is there a limit on demands per project, and can the same one be added
   twice?** Recommended: at most ten, as a project has ten places, and an
   identical demand is refused.

## Acceptance criteria

- [ ] A test shows the PO's examples 1, 3 and 4 are accepted and example 2
      (one competence, two people) is refused with its own problem, as are
      no competences, six, a repeated skill, a skill the catalogue lacks, a
      rating of 6 and zero people, with `./mvnw test` in `microservices`.
- [ ] A test shows another manager can neither list, add nor remove a
      project's demands, with `./mvnw test` in `microservices`.
- [ ] A test on PostgreSQL and RabbitMQ shows that deleting a project
      removes its demands, and that a `SkillDeletedEvent` removes the
      demands that name the skill, with `./mvnw verify` in `microservices`.
- [ ] `make verify` is green.
