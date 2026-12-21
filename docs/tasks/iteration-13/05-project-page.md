# Task 05: Project page

- **Status:** in-progress
- **Kind:** design
- **Iteration:** [13](../iteration-13.md)
- **Covers:** DW-1, DW-2, DW-4

## Why

The owner staffs a project on its page: who is in it, how much of each
person it takes, and who to add. Adding needs a way to find a person, and
today Osaan finds people only by skill, in Find talent. employee-service
answers employees by id or Keycloak id and has no list or search by name.

## Scope

- Extend the read-only detail page from task 04 with owner actions.
- The owner adds an employee, changes their allocation in place and
  removes them under [task 03’s rules](03-employees-and-allocations.md#constraints).
  If capacity changes and the save conflicts, refresh availability,
  explain the refusal and retain the entered value.
- The owner edits the name and description under
  [task 01’s rules](01-projects-and-owners.md#constraints).
- The owner deletes the project after a confirmation that says what goes
  with it.
- The limits show before they are hit: places left of ten, and how much of a
  person is free. A refused change explains itself where the owner is
  looking and keeps what they entered.
- What finding a person needs from the backend, if the chosen direction
  needs something that does not exist.
- Empty, full (ten people), loading, saving and error states.

## Constraints

- Iteration 11's [task 01](../iteration-11/01-design-task-skill.md)'s skill
  runs this task. The identity, shell, widths and manual checks are those of
  [docs/design.md](../../design.md).
- **The directions must really differ in how an employee is added.** PO,
  2026-12-20: "I'm not decided yet which features will live on, so I want to
  see different versions", and overlap with Find talent "is OK for now".
- Follow [task 04](04-projects-page.md#constraints) for access checks,
  generated clients, error handling and both languages.
- [Tasks 03](03-employees-and-allocations.md) and
  [04](04-projects-page.md) have merged.
- Compare name search on the project page, skill search there and adding
  from Find talent’s Tiimini tray. Build the chosen flow. Keep Tiimini
  unless that choice replaces it. If selected, name search requires
  manager access in the service and BFF and shows names and emails.
- Build F with name search, editing and confirmed deletion in the title
  band. Use the existing danger colour for deletion. Show skills during
  search, a read-only team skill summary, and each member's skill profile
  on expansion, strongest skill first with the shared rating boxes.
  Skill criteria, demands and subscriptions follow in
  [iteration 14](../iteration-14.md).

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-21: "Yes, let’s go with F. Implement task 05 with this design and leave skill criteria and subscriptions for iteration 14."
- [ ] An e2e test shows `mikko` adds a free person at 60%, is refused 50% for the
      same person in another project with the free share named, removes them
      and deletes both projects, with `make cluster-verify`.
- [ ] With `make cluster-verify`, edit details and an allocation, reload
      and see the changes on the detail page and refreshed list. Cancel
      deletion, then confirm and see the project disappear.
- [ ] With `npm test` in `ui/osaan-ui`, a conflict after availability
      changes shows the new free percentage and preserves the attempted
      value. The editor offers ten-point steps and credits the current
      allocation. If name search is chosen, test access and results with
      `./mvnw test` in `microservices` and the BFF suite.
- [ ] Component and BFF route tests cover adding, a refused allocation, a
      full project, removing and deleting, with `npm test` in `ui/osaan-ui`.
- [ ] The accessibility gate scans the page empty, full, while adding and
      with a refused allocation, at both widths and at 320 px, in
      `make cluster-verify`.
- [ ] A keyboard-only e2e run adds and removes a person, and the focus goes
      to a logical next control after each, with `make cluster-verify`.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
