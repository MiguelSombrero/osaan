# Task 01: A project has its own maximum of people

- **Status:** needs-refinement
- **Iteration:** [17](../iteration-17.md)
- **Covers:** DW-1

## Why

Every project holds at most ten people, whatever its size. The number is fixed
in project-service (`Project.MAX_MEMBERS`), in its API's limits, and in
osaan-ui, which reads it from the generated client and writes "/ 10 paikkaa" in
its texts. A small project looks almost empty, and a large one cannot be
staffed.

## Scope

- A project has a maximum number of people, a whole number from 3 to 20. The
  manager gives it when creating the project.
- The owner changes it in the same place as the name and description.
- Adding a person or a team beyond the project's maximum is refused, also when
  two additions happen at the same moment.
- Every place that shows or uses the limit follows the project's own number: the
  Projects page, the member list, the add dialog, and the teams that do not fit.
- Projects that exist already get a maximum.
- An invalid number is explained at the field, in Finnish and English, and keeps
  what was entered.

## Constraints

- PO, 2027-01-02: "Tämä luku annettaisiin projektia luodessa ja se on väliltä
  3-20. Tiedon voi muuttaa samalla tavalla kuin nimen ja kuvauksen projektin
  sivulta".
- [Task 02](02-project-settings-page.md) moves the editing to a page of its own.
  Until then the number is in today's edit dialog.
- project-service enforces the limit. osaan-ui only shows it earlier.
- The images of osaan-ui and project-service are not deployed at the same
  moment. The PR says what a short mismatch does.

## Open questions

1. What happens when the owner sets the maximum below the number of people
   already in the project? Proposal: refuse it and say how many people are in.
2. What does the field hold when a new project is created? Proposal: 10, as
   today. The alternative is an empty field that must be filled.
3. Do existing projects get 10? Proposal: yes, in the dev and staging databases
   alike.
4. How is the number entered: a number field, a list of 3 to 20, or the
   plus and minus buttons the demand uses for its people? Proposal: plus and
   minus, as the demand already does it.

## Acceptance criteria

- [ ] Tests show that 3 and 20 are accepted and 2, 21 and a fraction refused, on
      creating and on editing, with `./mvnw test` in `microservices`.
- [ ] A test shows that a project with a maximum of 3 refuses a fourth person,
      and that of two people added to its last place at the same moment one gets
      in, with `./mvnw verify` in `microservices`.
- [ ] Component tests show the project's own maximum in the list, the member
      list and a team that does not fit, and the error at the field for a number
      outside the limits, with `npm test` in `ui/osaan-ui`.
- [ ] An e2e test creates a project for 3 people, fills it, raises the maximum
      and adds a fourth, with `make e2e-preview ARGS=tests/projects.spec.ts`.
- [ ] `make verify` is green.
