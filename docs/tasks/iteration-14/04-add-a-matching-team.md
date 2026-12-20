# Task 04: Take a matching team into the project

- **Status:** needs-refinement
- **Kind:** design
- **Iteration:** [14](../iteration-14.md)
- **Covers:** DW-4

## Why

A matching team is worth finding only if the owner can act on it. Without
this, they would read the names off one list and add each person by hand in
another, and halfway through someone may turn out to be booked.

## Scope

- From a team that meets a demand, the owner adds its people to the project
  and gives each an allocation.
- The project's limits hold as when adding one person: ten places, and 100%
  for each person over all projects.
- When a limit refuses it, the owner sees whom it concerns and why.
- What happens to the demand afterwards, as the PO chooses.

## Constraints

- Iteration 11's [task 01](../iteration-11/01-design-task-skill.md)'s skill
  runs this task, inside the direction chosen in
  [task 03](03-demands-in-the-ui.md).
- The rules of
  [iteration 13 task 03](../iteration-13/03-employees-and-allocations.md)
  are not loosened.

## Open questions

1. **Is this a task of its own?** Recommended: yes, as it changes the
   backend too. The alternative is for task 03 to link each person to
   iteration 13's way of adding one, which needs no new backend, and to drop
   this task.
2. **All or nothing?** If one of three people is booked meanwhile,
   recommended: nobody is added and the page says who was refused, since
   part of a team does not meet the demand.
3. **What allocation is suggested?** Recommended: none, the owner enters
   each person's, with their free share beside the field. The alternative
   fills in everything that is free.
4. **Does the demand go once its team is in?** Recommended: the owner is
   asked, with removing it as the suggested answer.
5. **Are teams shown that do not fit the places left?** Recommended: yes,
   marked so, as the owner may free a place.

## Acceptance criteria

- [ ] The PO chose a direction, quoted here
- [ ] A test on PostgreSQL shows that a team with one person over 100% adds
      nobody, and that a team that exceeds the ten places adds nobody, with
      `./mvnw verify` in `microservices`.
- [ ] An e2e test shows `mikko` takes a team of two into a project from a
      demand, and both are there with their allocations after a reload, with
      `make cluster-verify`.
- [ ] The accessibility gate scans adding a team and a refused one, at both
      widths and at 320 px, in `make cluster-verify`.
- [ ] `make verify` is green.
