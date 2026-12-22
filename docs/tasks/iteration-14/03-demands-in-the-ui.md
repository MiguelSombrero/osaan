# Task 03: Demands and their teams in the user UI

- **Status:** needs-refinement
- **Kind:** design
- **Iteration:** [14](../iteration-14.md)
- **Covers:** DW-1, DW-3

## Why

A demand is close to a subscription in Find talent: conditions, a saved
list, and matches to look at. Whether the two belong on one page is
undecided, and the PO wants to compare versions before choosing. A list of
teams is also new: every result in Osaan today is one person.

## Scope

- The owner adds a demand to a project, sees the project's demands and
  removes one, where the chosen direction puts it.
- The owner sees the teams that meet a demand. Each team is one entry with
  its people, who covers which competence and how much of each is free.
- The number of people cannot be set higher than the number of competences,
  and the page makes the reason clear.
- The Projects page and the project page show a project's demands as far as
  the chosen direction asks.
- Empty, no-team, more-than-50-teams, ten-demands, loading, saving and error
  states.
- Taking people in from a team follows in [task 04](04-add-a-matching-team.md)
  and [task 06](06-add-one-person-from-a-team.md). The mockups show where it
  goes.

## Constraints

- Iteration 11's [task 01](../iteration-11/01-design-task-skill.md)'s skill
  runs this task. The identity, shell, widths and manual checks are those of
  [docs/design.md](../../design.md).
- [Tasks 01](01-project-demands.md) and [02](02-matching-teams.md) have
  merged.
- **The three directions differ in where demands live.** PO, 2026-12-20:
  "Find Talent page may be the one for creating subscriptions for Projects
  too, or the project subscriptions will live separately from employee
  subscriptions." The PO confirmed them on 2026-12-22 ("Project, Find
  talent, both"):
  - **On the project page:** demands are a section of the project, with
    their teams beside them. Find talent does not change.
  - **In Find talent:** its conditions box gets a number of people and a
    project to save to, and the results list shows teams.
  - **Both:** a demand starts on the project page and opens Find talent with
    its conditions loaded, as a subscription's link does today.
- The project page they start from is the one built in
  [iteration 13 task 05](../iteration-13/05-project-page.md).
- The directions are clickable mockups with the seed data: add a demand,
  open its teams and take one in. Only the chosen one is built (PO,
  2026-12-22: "Yes, clickable mockups").
- Users read "osaamistarve" in Finnish and "demand" in English (PO,
  2026-12-22). "Tilaus" and "subscription" stay a manager's saved search,
  which sends mail. A demand sends none, and no text suggests it does.
- Find talent looks for teams only if the PO picks a direction that needs
  it. That task then also builds what it needs from the backend.
- **The awkward cases explain themselves** (PO, 2026-12-22: "Explain both").
  When no team meets a demand, the page says so and names the competences
  nobody outside the project has at the minimum. When each competence has someone and still no
  team is small enough, it says that more people are needed. A team larger
  than the places left shows, marked as not fitting.
- Overlap with Find talent "is OK for now" (PO, 2026-12-20). A manager's own
  subscriptions keep working whatever is chosen.
- Follow [iteration 13 task 04](../iteration-13/04-projects-page.md#constraints)
  for access checks, generated clients, error handling and both languages.

## Open questions

**None.**

## Acceptance criteria

- [ ] The PO chose a direction, quoted here
- [ ] An e2e test shows `mikko` adds a demand for Java 4, Python 4 and Scrum
      4 with at most three people to a new project, sees Petri and Sari,
      Emilia and Sari, and Jari and Sari as three entries in that order, and
      removes the demand, with `make cluster-verify`.
- [ ] Component tests show the number of people starts at 1, stops at the
      number of competences and follows when a competence is removed, with
      `npm test` in `ui/osaan-ui`.
- [ ] Component and BFF route tests cover adding, each refusal's text,
      removing, no team with and without a missing competence, more than 50
      teams, a team that does not fit and a failed load, with `npm test` in
      `ui/osaan-ui`.
- [ ] The e2e tests of Find talent's own search and subscriptions still
      pass, with `make cluster-verify`.
- [ ] The accessibility gate scans a demand with teams, one with none and
      one being added, at both widths and at 320 px, in
      `make cluster-verify`.
- [ ] A keyboard-only e2e run adds a demand and opens its teams, with
      `make cluster-verify`.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
