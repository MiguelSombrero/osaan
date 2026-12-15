# Task 07: Find talent

- **Status:** done
- **Kind:** design
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-4

## Why

Find talent (`/manager`) is the manager's main page: a skill filter and a
selection list in a side column, results in cards, and a team panel that
appears below once employees are selected. Its layout came with the
feature. On a phone, the filter, the selection and the results stack in
one column, and the team panel is far below the results.

## Scope

- The skill condition, the results and the selection of a team, and the
  team panel, in a layout the PO chooses.
- The skill field suggests the skills of the catalogue as the user types,
  and only a catalogue skill can be searched.
- Results come best first. "My selection" is gone: the team panel is the
  one place the selection shows, with one entry per person.
- Empty, loading, no-results and error states.

## Constraints

- [Task 01](01-design-task-skill.md)'s skill runs this task, in
  [task 04](04-app-shell.md)'s shell.
- The page stays for MANAGER and ADMIN only, and a plain user still gets
  a 404.
- The widths, the criteria axe cannot see, the look at the built page on
  `make preview` and the recorded choice follow
  [task 01's constraints](01-design-task-skill.md#constraints).
- **Several conditions at once is not this task.** The PO split it off,
  2026-12-15: "Split the task." Today's search takes one skill and returns
  only that skill for each person, so [task 18](18-multi-skill-search.md)
  brings several conditions joined by AND, the sum as the order, and a
  person's ten best skills. Until it merges the page searches one skill, so
  the conditions box holds one condition and its team entries show the
  skills the search returned. The box's layout is already the chosen one, so
  task 18 only lifts the limit.
  Asked whether this task should show ten skills per person already, the PO
  answered, 2026-12-15: "Leave it in task 18."

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-15: "Split the
      task. I like the B best, but make couple of changes. In selected team,
      show 10 not 5 skills. Also, make few different options about Hakuehdot
      field layouts. The box itself is fine, but the multiple fields makes
      search criterions a bit noisy. Try to simplify the design if you can",
      and for the conditions box, from B1, B2 and B3: "B2"
- [x] The e2e tests `a manager finds employees by skill and minimum
      rating` and `a plain user sees a 404 for /manager`, and the keyboard
      flow "find an employee by skill and add them to the team", pass in
      `make cluster-verify`.
- [x] `src/components/manager/__tests__/` passes, updated to the new
      layout, with `npm test` in `ui/osaan-ui`.
- [x] The accessibility gate passes for Find talent in every state it
      scans.
- [x] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [x] `make verify` is green.
