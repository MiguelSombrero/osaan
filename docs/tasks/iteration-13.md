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
| [01](iteration-13/01-projects-and-owners.md) | Projects and their owners | done |
| [02](iteration-13/02-project-service-in-the-cluster.md) | The project service in the cluster | done |
| [03](iteration-13/03-employees-and-allocations.md) | Employees and allocations | done |
| [04](iteration-13/04-projects-page.md) | Projects page | done |
| [05](iteration-13/05-project-page.md) | Project page | done |
| [06](iteration-13/06-save-dialog-escape-test.md) | Find why the save dialog's Escape test fails its first attempt | done |
| [07](iteration-13/07-rehearsal-after-edited-migration.md) | Decide what the staging rehearsal does when a migration was edited | dropped |

**Order.** 01 publishes the first project-service image through CI. 02
deploys it before 03 adds allocations. 04 and 05 follow in order so the
list can include the people added in 03.

Tasks 01 and 03 build the rules and their API, and the design tasks build
the pages on them. Task 04 builds the list and read-only detail page.
Task 05 adds editing, staffing and confirmed deletion. A design task still builds whatever else its chosen
design needs, as the PO decided for
[iteration 11](iteration-11.md#decided-before-refinement).

Tasks 06 and 07 come from [iteration 12's closing notes](iteration-12.md#closing-notes) and touch none of the Projects tasks' files:

- **06:** Task 28's Escape e2e test failed its first attempt in `osaan-ui-e2e`
  executions 56 and 58 with `open after Escape #1`. The traces cover the
  passing retries. The cause remains open.
- **07:** Changes to competence-profile-service's V1 and V2 after
  `v2026.12.2` make rehearsals across that edit incompatible. Staging now
  runs `v2026.12.4`, whose rehearsal from `v2026.12.3` passed. The PO
  dropped this task and kept the existing append-only migration rule.

Not in this iteration:

- Competence demands and matching teams: [iteration 14](iteration-14.md).
- Several owners, and seeing other managers' projects: the PO's "later".

## Closing notes

The `Done when` criteria were checked on 2026-12-22 against `dev` at
`0c6d4ff9` and the running cluster. `make cluster-status` passed: every
ArgoCD Application Synced and Healthy. Dev ran `osaan-ui` `0c6d4ff`,
`employee-service`, `competence-profile-service` and `osaan-admin-ui`
`414ab75`, `skill-catalog-service` and `competence-matching-service`
`1db9761`, `project-service` `f5d97aa` and `osaan-admin-backend` `6dcd60b`.
`osaan-ui-e2e` execution 67 (238 passed, 262 skipped, none flaky),
`osaan-admin-ui-e2e` 46 (21 passed) and `cluster-smoke` 67 ran on those
images. `./mvnw -pl project-service -am verify` passed, `StaffingIT`'s seven
tests among them, and `scripts/memory-budget.mjs` counted 9,336 Mi of the
10,288 Mi cap. `make verify` was not run at this commit; every task PR passed
`verify-passed` before it merged.

- **Seen running:**
  - DW-1: `projects.spec.ts` in execution 67 creates, edits and deletes a
    project, shows another manager the not-found page and `liisa` no link
    and a 404.
  - DW-2: the same file adds, edits and removes a member.
  - DW-3: `StaffingIT`'s competing requests from two owners, and the e2e
    refusal of a stale 50% after 60% elsewhere.
  - DW-4: the axe scans of both pages at both widths, in execution 67. The
    PO's choices are quoted in tasks 04 and 05.
- **Shown by a task's PR only:**
  - DW-2: the ten-point steps and the eleventh employee (Java and component
    tests, tasks 03 and 05).
  - DW-4: the checks axe cannot see (PRs of tasks 04 and 05).
- **DW-5:** `project-service` runs in `osaan-dev` and the memory budget
  counts it. [v2026.12.5](https://github.com/MiguelSombrero/osaan/pull/305),
  released at `0c6d4ff`, is the first release that carries it.
  `make staging-rehearsal` upgraded staging from `v2026.12.4`,
  `project-service` applying its migrations 0 to 3, rolled back on the new
  schema and passed the staging smoke suite. Marker data, the event sent
  while its consumer was down and the sessions survived. Staging is back on
  `v2026.12.4`; merging the promotion pull request moves it.
- **No criterion's wording changed** at close-out.

Dropped or not taken up:

- Task 07, dropped by the PO: "Drop task 07 because the original blocker
  cleared. Keep the existing written migration rule."
- Several owners and seeing other managers' projects: the PO's "later", not
  findings of this iteration.
- Recovering the allocations held by projects of an owner who lost manager
  access: deferred when task 01 was refined. Dropped: no iteration takes it
  up.

The findings the checks and the tasks left:

- `osaan-ui-e2e` 66 failed four WebKit project tests with 502. A rerun of
  Build 50982248645's failed job rolled `employee-service` during the run;
  execution 67, after the rollout, passed. In `docs/common-failures.md`.
- The same Build's first attempt failed on Maven Central's HTTP 429
  (`maven-central-download`); the rerun passed.
- `another manager's project looks the same as an unknown project` failed its
  first attempt once, in execution 65. Cause not found; in
  `docs/common-failures.md`.
- The admin backend's `a refused refresh removes the session` failed a second
  time, in task 01, so it has its row now, as
  [iteration 12](iteration-12.md#closing-notes) asked.
- The mutation survivors of tasks 01 to 05 are justified in their PRs.
  Dropped.
