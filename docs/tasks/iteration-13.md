# Iteration 13 — Projects

Goal: a manager creates projects in osaan-ui and puts employees in them,
each with an allocation, and nobody is ever allocated over 100% across all
projects.

Today Osaan knows people and their skills, but not what they work on. A
manager who finds people in Find talent collects them in "Tiimini", which
lives in the page's memory and is gone on reload. This iteration adds the
Project to the domain. [Iteration 14](iteration-14.md) adds what a project
looks for: competence demands and the teams that meet them.

## Decided before refinement

The PO set the scope on 2026-12-20:

- **A project has one owner, the manager who created it.** Only the owner
  adds and removes employees and deletes the project. Later an owner can
  add more owners, so nothing built now may stand in the way of that.
- **A project holds 0 to 10 employees**, each with an allocation from 0 to
  100%.
- **A person can be in several projects, and their allocations together
  never exceed 100%.** The PO wrote "can NEVER go up to 100%", and the
  examples settle that exactly 100% is allowed: Matti has 80% in project A
  and 20% in project B, Jukka 50% and 50%, and Miika 100% in A alone.
- **osaan-ui gets a Projects page, for managers only**, that lists the
  signed-in manager's own projects. It may show every project later. A page
  for one project shows its details, and the owner adds and removes
  employees there.
- **The pages, and the ways to create a project and add employees to it,
  are design tasks.** Overlap with Find talent is fine for now: the PO wants
  to see different versions before deciding which features live on.
- **The scope may be split over iterations 13 and 14.** Projects and
  allocations stand on their own and come first. Demands need them and come
  second.

## Done when

- **DW-1:** A manager creates a project, finds it in their own list, opens
  it, edits its details and deletes it. Another manager can neither read nor change it, and a
  user who is not a manager reaches no project at all.
- **DW-2:** The owner adds an employee to a project with an allocation from
  0 to 100% in steps of ten, edits it and removes them. An eleventh
  employee is refused.
- **DW-3:** A person's allocations over all projects never exceed 100%,
  also when two managers allocate the same person at the same moment.
- **DW-4:** The Projects page and the project page are each built to a
  direction the PO chose, work at both widths and pass the accessibility
  gate.
- **DW-5:** The projects backend runs in `osaan-dev`, declared in git like
  every other app, and the next release can carry it to staging: the memory
  budget counts it, and the staging rehearsal passes.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-13/01-projects-and-owners.md) | Projects and their owners | in-progress |
| [02](iteration-13/02-project-service-in-the-cluster.md) | The project service in the cluster | refined |
| [03](iteration-13/03-employees-and-allocations.md) | Employees and allocations | refined |
| [04](iteration-13/04-projects-page.md) | Projects page | refined |
| [05](iteration-13/05-project-page.md) | Project page | refined |
| [06](iteration-13/06-save-dialog-escape-test.md) | Find why the save dialog's Escape test fails its first attempt | needs-refinement |
| [07](iteration-13/07-rehearsal-after-edited-migration.md) | Decide what the staging rehearsal does when a migration was edited | needs-refinement |

**Order.** 01 publishes the first project-service image through CI. 02
deploys it before 03 adds allocations. 04 and 05 follow in order so the
list can include the people added in 03.

Tasks 01 and 03 build the rules and their API, and the design tasks build
the pages on them. Task 04 builds the list and read-only detail page.
Task 05 adds editing, staffing and confirmed deletion. A design task still builds whatever else its chosen
design needs, as the PO decided for
[iteration 11](iteration-11.md#decided-before-refinement).

Tasks 06 and 07 come from [iteration 12's closing notes](iteration-12.md#closing-notes) and touch none of the Projects tasks' files:

- **06:** task 28's Escape e2e test (`the save dialog stays open on repeated Escape while the save is pending`) failed its first attempt in `osaan-ui-e2e` executions 56 and 58 with `open after Escape #1` and passed on the retry. Refinement finds the cause; the guess, unchecked, is that Escape is pressed before the dialog renders as non-dismissible.
- **07:** `make staging-rehearsal` cannot pass after a committed Flyway migration was edited in place (competence-profile-service's V1 and V2 were, after `v2026.12.2`): it needs the previous release's tables and the new release's checksum at once, so the next release will hit it. Refinement decides what the rehearsal does when a migration was edited, since `microservices/CLAUDE.md` forbids editing and dev data is disposable.

Not in this iteration:

- Competence demands and matching teams: [iteration 14](iteration-14.md).
- Several owners, and seeing other managers' projects: the PO's "later".
