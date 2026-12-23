# Task 04: Take a matching team into the project

- **Status:** in-progress
- **Kind:** design
- **Iteration:** [14](../iteration-14.md)
- **Covers:** DW-4

## Why

A matching team is worth finding only if the owner can act on it. Without
this, they would read the names off one list and add each person by hand in
another, and halfway through someone may turn out to be booked.

## Scope

- From a team that meets a demand, the owner adds all its people to the
  project in one action and gives each an allocation.
- The project's limits hold as when adding one person: ten places, and 100%
  for each person over all projects.
- When a limit refuses it, the owner sees whom it concerns and why, and
  keeps what they entered.
- Once the team is in, the owner is asked whether to remove the demand.

## Constraints

- [Task 03](03-demands-in-the-ui.md) has merged. A project has one demand
  ([its constraints](03-demands-in-the-ui.md#constraints)). Iteration 11's
  [task 01](../iteration-11/01-design-task-skill.md)'s skill runs this task,
  inside the direction chosen there.
- **Two ways in.** The PO, 2026-12-22: "A and C: affordance for adding one
  person at a time or the whole team, all or nothing". This task adds the
  whole team. [Task 06](06-add-one-person-from-a-team.md) adds one person,
  split off as the PO allowed: "split the tasks if one task grows too much.
  Place them to iteration 14 if you add any".
- **All or nothing.** If anyone is refused, nobody is added, and the refusal
  names everyone it concerns with the reason for each: too little free, or
  already in the project. A team larger than the places left is refused as a
  whole and cannot be submitted from the page.
- The rules of
  [iteration 13 task 03](../iteration-13/03-employees-and-allocations.md)
  are not loosened. The people of a team are locked in one set order, as two
  owners may take overlapping teams at the same moment.
- **No allocation is filled in** (PO, 2026-12-22: "None, show what is
  free"). Each person's free share is beside the field, and nothing is sent
  before every person has a value. 0% is a value.
- **Removing the demand is the suggested answer, and the owner decides**
  (PO, 2026-12-22: "Ask, suggest removing"). Nothing removes it unasked.
- **A removed demand cannot be undone** (PO, 2026-12-23, at the built page:
  "Looks good but remove \"Osaamistarve poistettu.\" text from
  \"Osaamistarve\" card. Also \"kumoa\" button should go. User can add
  Osaamistarve again if she wants"). This replaces the undo of
  [task 03](03-demands-in-the-ui.md). The removal is still announced to
  screen readers.

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-23: "B, dialog"
- [ ] Tests on PostgreSQL show that a team with one person over 100%, one
      with a person already in the project and one that exceeds the ten
      places each add nobody, and that the first two name the person and the
      reason, with `./mvnw verify` in `microservices`.
- [ ] A test on PostgreSQL shows that two owners who take teams with the
      same two people at the same moment, listed in opposite orders and
      together over 100%, end with one team in and no deadlock, with
      `./mvnw verify` in `microservices`.
- [ ] A test shows another manager and an admin get 404 and a plain user
      403, with `./mvnw test` in `microservices`.
- [ ] An e2e test shows `mikko` takes a team of two into a project from a
      demand, accepts removing the demand, and after a reload both people
      are there with their allocations and the demand is gone, with
      `make cluster-verify`.
- [ ] Component tests show a missing allocation stops the submit, a refusal
      keeps what was entered and names the person, and declining keeps the
      demand, with `npm test` in `ui/osaan-ui`.
- [ ] The accessibility gate scans adding a team, a refused one and the
      question about the demand, at both widths and at 320 px, in
      `make cluster-verify`.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
