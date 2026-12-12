# Task 07: Find talent

- **Status:** needs-refinement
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

- The skill filter, the results and the selection of a team, and the team
  panel's view of the team's skills, in a layout the PO chooses.
- Empty, loading, no-results and error states.

## Constraints

- [Task 01](01-design-task-skill.md)'s skill runs this task, in
  [task 04](04-app-shell.md)'s shell.
- The page stays for MANAGER and ADMIN only, and a plain user still gets
  a 404.
- The widths, the criteria axe cannot see, the look at the built page on
  `make preview` and the recorded choice follow
  [task 01's constraints](01-design-task-skill.md#constraints).

## Open questions

**None.**

## Acceptance criteria

- [ ] The PO chose a direction, quoted here.
- [ ] The e2e tests `a manager finds employees by skill and minimum
      rating` and `a plain user sees a 404 for /manager`, and the keyboard
      flow "find employees and add one to the team", pass in
      `make cluster-verify`.
- [ ] `src/components/manager/__tests__/` passes, updated to the new
      layout, with `npm test` in `ui/osaan-ui`.
- [ ] The accessibility gate passes for Find talent in every state it
      scans.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
