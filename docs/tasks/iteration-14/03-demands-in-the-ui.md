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
  its people and who covers which competence.
- The number of people cannot be set higher than the number of competences,
  and the page makes the reason clear.
- The Projects page and the project page show a project's demands as far as
  the chosen direction asks.
- Empty, no-team, too-many-teams, loading, saving and error states.

## Constraints

- Iteration 11's [task 01](../iteration-11/01-design-task-skill.md)'s skill
  runs this task. The identity, shell, widths and manual checks are those of
  [docs/design.md](../../design.md).
- **The three directions differ in where demands live.** PO, 2026-12-20:
  "Find Talent page may be the one for creating subscriptions for Projects
  too, or the project subscriptions will live separately from employee
  subscriptions."
- Overlap with Find talent "is OK for now" (PO, 2026-12-20). A manager's own
  subscriptions keep working whatever is chosen.
- [Tasks 01](01-project-demands.md) and [02](02-matching-teams.md) have
  merged.

## Open questions

1. **Are these the right three directions?** Recommended:
   - **On the project page:** demands are a section of the project, with
     their teams beside them. Find talent does not change.
   - **In Find talent:** its conditions box gets a number of people and a
     project to save to, and the results list shows teams.
   - **Both:** a demand starts on the project page and opens Find talent
     with its conditions loaded, as a subscription's link does today.
2. **What do users call it?** On 2026-12-15 the PO settled on one word,
   "tilaus" and "subscription", for a manager's saved search. A project's
   need is a different thing, so using the same word may confuse.
   Recommended: "osaamistarve" in Finnish and "demand" in English.
3. **Mockups or working versions?** The design-task skill shows directions
   as mockups and builds only the chosen one. Is that enough to decide where
   the feature lives? Recommended: yes, with mockups that can be clicked
   through.
4. **Should Find talent's search look for teams even without a project?**
   Recommended: no, unless the PO picks the second direction.
5. **What does the owner see when no team meets a demand?** Recommended: a
   plain statement, and which competences nobody has at the minimum, so
   that the owner knows what to lower.

## Acceptance criteria

- [ ] The PO chose a direction, quoted here
- [ ] An e2e test shows `mikko` adds a demand for Java 4, Python 4 and Scrum
      4 with at most three people to a project, sees the teams of the seed
      data that [task 02](02-matching-teams.md) agreed, and removes the
      demand, with `make cluster-verify`.
- [ ] Component tests show the number of people stops at the number of
      competences and follows when a competence is removed, with `npm test`
      in `ui/osaan-ui`.
- [ ] The e2e tests of Find talent's own search and subscriptions still
      pass, with `make cluster-verify`.
- [ ] The accessibility gate scans a demand with teams, one with none and
      one being added, at both widths and at 320 px, in
      `make cluster-verify`.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
