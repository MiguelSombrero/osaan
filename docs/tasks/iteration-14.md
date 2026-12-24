# Iteration 14 — Project demands and matching teams

Goal: a project says which competences it needs and from how many people at
most, and its owner sees every team of employees who meet that need
together.

Today Osaan answers "who alone has all of these skills". Find talent and
its subscriptions both look for one person who meets every condition. A
project often needs the skills and not one person who has them all: Java
from one, Python from another. [Iteration 13](iteration-13.md) gives
projects an owner, employees and allocations. This one gives them demands.

## Decided before refinement

The PO set the scope on 2026-12-20. These files call a project's
subscription a **demand**, after the PO's "Subscription for the project
context is the demand of competence". Users read "osaamistarve"
in Finnish and "demand" in English.

- **A project has one demand**, with one or more competences at a minimum
  rating and a number of employees. It was "any number" until the PO saw the
  mockups of [task 03](iteration-14/03-demands-in-the-ui.md) on 2026-12-22.
- **The number is the most people who may share the demand.** The PO's
  examples:
  1. "Java 4/5, 1 employee": exactly one person with Java at least 4.
  2. "Java 4/5, 2 employees" is not possible: one competence can only be one
     person. So the number is at most the number of competences.
  3. "Java 4/5 AND python 4/5, 1 employee": one person with both. People
     with only one of them do not show.
  4. "Java 4/5 AND python 4/5 AND scrum 4/5, 3 employees": every combination
     of one, two or three people who meet it together. The people of one
     combination are listed in the same entry.
- **Ratings are never added up.** Each competence is met by one person who
  has it at the minimum alone: two people with Java 2 do not make Java 4.
- **How demands and Find talent relate is open on purpose**: "Find Talent
  page may be the one for creating subscriptions for Projects too, or the
  project subscriptions will live separately from employee subscriptions."
  The PO wants to see different versions.

At refinement, on 2026-12-22, the PO settled what a team is (nobody in it can
be left out, and all are new to the project), dropped mail, and asked for two
ways to take people in: the whole team, or one person at a time. The answers
are in the task files' Constraints.

## Done when

- **DW-1:** The owner of a project saves its demand of one to five
  competences with a number of people from one up to the number of
  competences, changes it and removes it. A demand for more people than
  competences is refused.
- **DW-2:** A demand lists the teams that meet it: each has at most the
  demanded number of people, and each competence is met by one of its
  members alone, and nobody in it can be left out. The PO's four examples
  run as tests.
- **DW-3:** Saving a project's demand and looking at its teams are built to
  a direction the PO chose among versions that place them differently, work
  at both widths and pass the accessibility gate.
- **DW-4:** The owner takes a matching team into the project, within the ten
  places and everyone's 100%.
- **DW-6:** The owner adds one person from a matching team and can narrow the
  demand to what is still missing.
- **DW-7:** Both UIs' e2e tests fail on an uncaught page error, and the PO
  has decided from a trial's findings whether Bombadil stays.
- **DW-8:** Signing out of osaan-ui in one browser leaves the same user's
  sessions in other browsers signed in.
- **DW-9:** In competence-profile-service, editing one's own profile and
  reading other people's competences are separate application services, and
  `microservices/CLAUDE.md` says which ports a service needs.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-14/01-project-demands.md) | Demands of a project | done |
| [02](iteration-14/02-matching-teams.md) | Teams that meet a demand | done |
| [03](iteration-14/03-demands-in-the-ui.md) | Demands and their teams in the user UI | done |
| [04](iteration-14/04-add-a-matching-team.md) | Take a matching team into the project | done |
| [05](iteration-14/05-demand-notifications.md) | Mail about new matching teams | dropped |
| [06](iteration-14/06-add-one-person-from-a-team.md) | Add one person from a team and narrow the demand | done |
| [07](iteration-14/07-bombadil-trial.md) | A trial of Bombadil on the user UI | done |
| [08](iteration-14/08-tokens-per-session.md) | Signing out of osaan-ui ends only that browser's session | done |
| [09](iteration-14/09-split-competence-service.md) | Split CompetenceService and say which ports are required | done |

**Order.** Starts after iteration 13. 01, 02, 03, 04, 06 and 07 follow in
that order, each on the one before. 08 and 09 depend on none of them and can
run beside any. 09 merges before iteration 15 changes the same service.

DW-5, mail when a rating change makes a new team possible, was dropped with
[task 05](iteration-14/05-demand-notifications.md) at refinement.

## Closing notes

The `Done when` criteria were checked on 2026-12-23 and 2026-12-24, last
against `dev` at `2158393c` and the running cluster, every ArgoCD Application
Synced and Healthy. Dev ran `osaan-ui` and `competence-profile-service`
`b62fd75`, `project-service` `abd4764`, `employee-service` and
`competence-matching-service` `8270f1e`, `skill-catalog-service` and
`osaan-admin-ui` `a7d9bd2`, and `osaan-admin-backend` `2158393`.
`osaan-ui-e2e` execution 84 (277 passed, 1 flaky, 326 skipped),
`osaan-admin-ui-e2e` 63 (21 passed) and `cluster-smoke` 84 (10 passed) ran on
those images. `make verify` passed on the closing branch.

- **Seen running:**
  - DW-1: `projects.spec.ts` in execution 84 adds a demand with the keyboard,
    sees its teams and removes it. `DemandsIT` and `DemandControllerTest`
    cover the change and the refusals.
  - DW-2: `TeamMatchingTest` runs the PO's four examples, and the e2e test
    above lists teams from real profiles.
  - DW-3: the accessibility gate's project and demand scenes in execution 84.
    The PO's choice is quoted in [task 03](iteration-14/03-demands-in-the-ui.md).
  - DW-4: `projects.spec.ts` takes a matching team in and keeps both people
    when the demand is removed. `StaffingIT` holds the limits.
  - DW-6: `projects.spec.ts` takes one person from a team in and narrows the
    demand.
  - DW-7: the check failed `osaan-ui-e2e` 81 to 83 (below) and passes in 84.
    The PO's "Remove it" is quoted in [task 07](iteration-14/07-bombadil-trial.md).
  - DW-8: `auth-session-tokens.test.ts` signs one of two sessions out and
    reads the other's tokens.
  - DW-9: `OwnProfileService` and `CompetenceReadService` do not call each
    other, and `microservices/CLAUDE.md` has the rule on ports.
- **Shown by a task's PR only:**
  - DW-7: the exceptions planted in both UIs (PR of task 07).
  - DW-8: two browsers against a real Keycloak, past the access token's
    renewal (PR of task 08).
- **No criterion's wording changed** at close-out.
- No release carries this iteration yet. Staging runs `v2026.12.5`.

Dropped or not taken up:

- Task 05 and DW-5, mail about new teams: dropped by the PO at refinement.
- Bombadil: "Remove it". Its two findings are
  [iteration 15 task 11](iteration-15/11-keep-focus-after-removal.md).
- Six Bombadil runs that ended signed out. Most likely an accidental click on
  Sign out in the phone menu as it slid in; not proven, as the server's log
  was not kept. Dropped: no user reported it and Bombadil is gone.
- `CompetenceRepository.findByEmployeeIdAndSkillId` has no caller but tests.
  Dropped: it costs nothing, and goes when that repository is next changed.
- No test of `competence-profile-service` reads `GET /v1/competences/employees`
  successfully over HTTP. Dropped: `CompetenceReadServiceTest` covers what it
  returns, and if it breaks the project page says the skills are unavailable
  and still works.
- With a demand removed in another tab while the narrowing question is open,
  the message says the demand is as it was. Dropped: it takes one owner in two
  tabs, nothing is lost, and a reload shows the truth.
- The mutation survivors are justified in the tasks' PRs. Dropped.

The findings the checks left:

- The page error check failed `osaan-ui-e2e` 81, 82 and 83 in WebKit, which
  reports a request that a navigation cancels as a page error. A pull
  request's browser tests run in Chromium alone, so it showed only after the
  merge. Fixed in [PR 339](https://github.com/MiguelSombrero/osaan/pull/339).
- `Verify` on `dev` failed once when `eyJ` appeared by chance in a cookie's
  signature. Fixed in [PR 335](https://github.com/MiguelSombrero/osaan/pull/335).
- `saves details and allocation through reloads…` could match the closing
  editor's "40 %" option as well as the saved value. Fixed in the closing PR.
- `the user menu shows the signed-in user's name` failed its first attempt in
  execution 84. Cause not found; in `docs/common-failures.md`.
