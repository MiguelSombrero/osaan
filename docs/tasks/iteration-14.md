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
| [04](iteration-14/04-add-a-matching-team.md) | Take a matching team into the project | refined |
| [05](iteration-14/05-demand-notifications.md) | Mail about new matching teams | dropped |
| [06](iteration-14/06-add-one-person-from-a-team.md) | Add one person from a team and narrow the demand | refined |
| [07](iteration-14/07-bombadil-trial.md) | A trial of Bombadil on the user UI | refined |
| [08](iteration-14/08-tokens-per-session.md) | Signing out of osaan-ui ends only that browser's session | done |
| [09](iteration-14/09-split-competence-service.md) | Split CompetenceService and say which ports are required | needs-refinement |

**Order.** Starts after iteration 13. 01, 02, 03, 04, 06 and 07 follow in
that order, each on the one before. 08 and 09 depend on none of them and can
run beside any. 09 merges before iteration 15 changes the same service.

DW-5, mail when a rating change makes a new team possible, was dropped with
[task 05](iteration-14/05-demand-notifications.md) at refinement.
