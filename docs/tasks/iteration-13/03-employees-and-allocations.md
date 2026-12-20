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

- The owner adds an employee to a project with an allocation in
  ten-point steps from 0 to 100%, edits it in place and removes them. Nobody else can.
- A project holds at most ten employees, and a person is in a project once.
- A person's allocations over all projects are at most 100% together, and
  exactly 100% is allowed. This holds for any two requests at the same
  moment, as does the limit of ten.
- A refused change identifies the rule with a stable problem code. The UI
  can translate it without parsing service text.
- Reading a project returns its people with their names and allocations.
  Supply member names and counts for the owner list without a separate
  request per project.
- Deleting a project frees its people's allocations.

## Constraints

- [Task 02](02-project-service-in-the-cluster.md) has merged.
  [Task 01](01-projects-and-owners.md#constraints) governs owner access
  and deletion.
- The PO's examples are test cases: project A with Miika 100%, Matti 80% and
  Jukka 50%, and project B with Matti 20% and Jukka 50% are all allowed, and
  a further 10% in a third project is refused for each of them.
- Employees belong to employee-service. An employee gets a record when they
  first save a competence, and Osaan has no way to delete one, so a project
  never loses a person by itself.
- Accept only 0, 10, …, 100 in both API and UI. A 0% member takes a
  place even if fully allocated elsewhere. Allow the owner to join like
  any employee. Ownership alone adds nobody. No employee notifications
  or personal allocation view.
- Managers can query free percentage before saving. Return only aggregate
  availability across all projects, never other projects or owners. The
  maximum on edit is the current allocation plus free capacity. Recheck
  on write. Reject overbooking with 409 and let the UI obtain fresh
  availability without losing the input.
- Seed once locally and in dev using existing employee IDs. Mikko owns A
  with Jari 100%, Kaisa 80% and Timo 50%. Sari owns B with Kaisa 20% and
  Timo 50%. Keep these projects out of staging, whose realm assigns
  different subjects. Do not recreate deleted examples on restart.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test shows the PO's two projects can be built exactly as written and
      that each is refused 10% in another project with a capacity error, with
      `./mvnw test` in `microservices`.
- [ ] `./mvnw test` in `microservices` covers self-assignment, a fully
      allocated person joining at 0% and counting toward ten, and manager-only
      availability without project details. A plain user gets 403 and an
      unrelated manager or admin gets 404 on every project write.
- [ ] A test shows an allocation of -10, 5, 10.5 or 110, an eleventh employee, the
      same person twice and an unknown employee are each refused with their
      corresponding problem code, with
      `./mvnw test` in `microservices`.
- [ ] A test on PostgreSQL sends two requests at the same moment that
      together exceed 100% for one person, in projects of two owners, and
      exactly one succeeds. The same holds for two requests for the tenth
      place. Exercise competing increases as well as additions, with
      `./mvnw verify` in `microservices`.
- [ ] `./mvnw verify` in `microservices` checks that the owner list
      reports names and counts for empty and staffed projects, including
      0% members, with a batched employee lookup.
- [ ] An employee-service outage while validating a new member returns
      a retryable failure and leaves membership unchanged. A missing employee
      gets a distinct response. Run `./mvnw verify` in `microservices`.
- [ ] PostgreSQL tests with `./mvnw verify` in `microservices` check the
      seeded rosters per owner and the absence of examples with staging
      settings. Editing down, removing and deleting immediately release the
      correct capacity. A rejected increase preserves the old allocation.
- [ ] `make verify` is green.
