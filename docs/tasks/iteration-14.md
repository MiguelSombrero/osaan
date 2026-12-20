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
context is the demand of competence". The word users read is an open question
of [task 03](iteration-14/03-demands-in-the-ui.md).

- **A project has any number of demands**, each with one or more
  competences at a minimum rating and a number of employees.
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

## Done when

- **DW-1:** The owner of a project adds a demand of one to five competences
  with a number of people from one up to the number of competences, and
  removes it. A demand for more people than competences is refused.
- **DW-2:** A demand lists the teams that meet it: each has at most the
  demanded number of people, and each competence is met by one of its
  members alone. The PO's four examples run as tests.
- **DW-3:** Adding demands to a project and looking at their teams are built
  to a direction the PO chose among versions that place them differently,
  work at both widths and pass the accessibility gate.
- **DW-4:** The owner takes a matching team into the project, within the ten
  places and everyone's 100%.
- **DW-5:** The owner is mailed when a rating change makes a new team
  possible for a demand, once per change.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-14/01-project-demands.md) | Demands of a project | needs-refinement |
| [02](iteration-14/02-matching-teams.md) | Teams that meet a demand | needs-refinement |
| [03](iteration-14/03-demands-in-the-ui.md) | Demands and their teams in the user UI | needs-refinement |
| [04](iteration-14/04-add-a-matching-team.md) | Take a matching team into the project | needs-refinement |
| [05](iteration-14/05-demand-notifications.md) | Mail about new matching teams | needs-refinement |

**Order.** Starts after iteration 13. 01 and 02 are independent and go
first, then 03, then 04. 05 needs 01 and 02, and the PO may drop it: the
request does not ask for mail, only the word "subscription" suggests it.
