# Task 03: Employees and allocations

- **Status:** needs-refinement
- **Iteration:** [13](../iteration-13.md)
- **Covers:** DW-2, DW-3

## Why

A project is its people. The rule that nobody is allocated over 100% spans
projects of different owners, who cannot see each other's projects and may
save at the same moment. Checking the sum first and writing after would let
both through.

## Scope

- The owner adds an employee to a project with an allocation in whole
  percent from 0 to 100, and removes them. Nobody else can.
- A project holds at most ten employees, and a person is in a project once.
- A person's allocations over all projects are at most 100% together, and
  exactly 100% is allowed. This holds for any two requests at the same
  moment, as does the limit of ten.
- A refused change says which rule refused it, as `problem+json`, so that
  the page can explain it.
- Reading a project returns its people with their names and allocations.
- Deleting a project frees its people's allocations.

## Constraints

- [Task 01](01-projects-and-owners.md) has merged.
- The PO's examples are test cases: project A with Miika 100%, Matti 80% and
  Jukka 50%, and project B with Matti 20% and Jukka 50% are all allowed, and
  one more percent for any of the three is refused.
- Employees belong to employee-service. An employee gets a record when they
  first save a competence, and Osaan has no way to delete one, so a project
  never loses a person by itself.

## Open questions

1. **What does an allocation of 0% mean?** The range includes it.
   Recommended: the person is in the project, takes one of the ten places
   and reserves no time. A person who already has 100% elsewhere can then
   still be added at 0%. Is that the intent, or should the lowest be 1%?
2. **Can the owner change an allocation in place?** The request names adding
   and removing. Recommended: yes. Removing and adding again would free the
   person for a moment, when another manager could take them.
3. **Any whole percent, or steps of 5 or 10?** Recommended: any whole
   percent in the API, and the design tasks choose the steps the field
   offers.
4. **What does a manager learn about a person's other projects?** A refusal
   ("only 20% free") already reveals that they are allocated elsewhere.
   Recommended: every manager sees how much of a person is free, and neither
   the names nor the owners of the other projects.
5. **Is a person's free share also served before adding**, so that the page
   can show "20% vapaana" instead of failing on save? Recommended: yes.
6. **Can a manager add themselves?** Recommended: yes, as anyone else with
   an employee record. Owning a project does not put them in it.
7. **Are people told they were added or removed, or can they see their own
   allocations?** Nothing in the request says so. Recommended: not in this
   iteration.

## Acceptance criteria

- [ ] A test shows the PO's two projects can be built exactly as written and
      that one more percent for Miika, Matti or Jukka is refused, with
      `./mvnw test` in `microservices`.
- [ ] A test shows an allocation of -1 or 101, an eleventh employee, the
      same person twice and an unknown employee are each refused with their
      own problem, and that another manager's project is 404, with
      `./mvnw test` in `microservices`.
- [ ] A test on PostgreSQL sends two requests at the same moment that
      together exceed 100% for one person, in projects of two owners, and
      exactly one succeeds. The same holds for two requests for the tenth
      place, with `./mvnw verify` in `microservices`.
- [ ] A test on PostgreSQL shows that deleting a project frees its people's
      allocations, with `./mvnw verify` in `microservices`.
- [ ] `make verify` is green.
