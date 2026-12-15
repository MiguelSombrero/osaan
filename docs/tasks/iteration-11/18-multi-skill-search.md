# Task 18: Search by several skills at once

- **Status:** needs-refinement
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-4

## Why

[Task 07](07-find-talent.md) built Find talent's layout against today's
search, which takes one skill and returns only that skill for each person.
A manager looks for people who have several skills together, for example
Java 4 and Docker 4, and wants the best match first. The PO split this off
task 07, 2026-12-15: "Split the task."

## Scope

- The search takes several conditions, each a catalogue skill and a minimum
  rating. A person is a result when they meet all of them.
- Each result carries a score, the sum of the person's ratings in the
  conditions, and results come best score first.
- Each result carries the person's ten best skills, which the team panel
  shows for everyone on the team.
- The conditions box takes more than one condition, in the layout task 07
  built: a list of conditions and one field to add a skill.

## Constraints

None yet.

## Open questions

- Is this part of iteration 11, or a task of the next iteration?
- How are ties in the score ordered, and how many conditions are allowed?
  The mockup said five, ordered by surname.

## Acceptance criteria

- [ ] An automated test shows a person who meets only one of two conditions
      is not returned, and that the order is the sum, with `./mvnw test`
      in `microservices`.
- [ ] The e2e test of Find talent searches by two skills, with
      `make cluster-verify`.
- [ ] `make verify` is green.
