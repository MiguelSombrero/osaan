# Task 04: An accessibility gate

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-4

## Why

Nothing tests the admin UI's accessibility. Its Vitest tests find
elements by role and name, which catches a missing name, but jsdom
computes no styles, so contrast, target size, focus and reflow are seen
only in a real browser. One fault is visible in the code today: the
navigation is a permanent 260 px drawer at every width, so nothing reflows
at 320 px (WCAG 1.4.10).

[Iteration 11 task 03](../iteration-11/03-accessibility-gate.md) adds
`@axe-core/playwright` to `e2e/` and a gate for osaan-ui. The admin UI's
suite (`playwright.admin.config.ts`, the `osaan-admin-ui-e2e` workflow)
has none. Without one, the shell and page tasks after this one could break
AA without anyone noticing.

## Scope

- **An axe spec in the admin suite** that scans every admin UI page and
  state, at 375 and 1280 px, in Chromium: Skills as `anna` with skills,
  after a search with no match, with the delete dialog open and after a
  refused create (an existing name); the 404 page as `liisa` and at an
  unknown address as `anna`; and the sign-in failure (`?signin=failed`,
  signed out).
- The scan uses the WCAG 2.0, 2.1 and 2.2 A and AA rules. No rule is
  turned off and no element is excluded without the PO's approval,
  recorded in this file.
- **A keyboard-only run** through the skill flows, with Tab, Shift+Tab,
  Enter, Space, Escape and the arrow keys only: add a skill, find it with
  the search, sort and page the list, delete one after cancelling once,
  change the language and sign out. At each step the focused element is
  visible.
- **Reflow at 320 px**: every page scrolls only vertically.
- Whatever the scan, the keyboard run and the reflow check find on
  today's pages is fixed here with the smallest change that passes.

## Constraints

- Runs after [task 03](03-visual-identity.md), so the theme passes when
  the gate lands.
- Reuses iteration 11's `@axe-core/playwright` in `e2e/` and the helpers
  its gate adds, rather than a second copy.
- The admin suite runs in Chromium only today, so the scan and the
  keyboard run do too.
- From this task on, every page task keeps the gate green and adds its
  new pages and states to the scan.
- **The widths are 375 and 1280 px**, for the mockups, the built pages and
  this gate, and every page reflows at 320 px, as in iteration 11. This
  binds tasks 03 and 05 to 07. PO, 2026-12-12: "375 + 1280, reflow 320".
- **The reflow fix lands here, as the smallest change that passes**: the
  drawer collapses below a breakpoint, MUI's responsive drawer, and
  [task 05](05-app-shell.md) redesigns it. PO, 2026-12-12: "Smallest fix
  in 04".
- **The keyboard run stays in Chromium**, with the rest of the admin
  suite. PO, 2026-12-12: "Chromium only".
- The criteria axe cannot see are checked in the design tasks, as
  [iteration 11 task 01](../iteration-11/01-design-task-skill.md#constraints)
  decided.

## Open questions

**None.**

## Acceptance criteria

- [ ] The axe spec passes for every page and state above, and fails on a
      planted fault (a button without a name) before it is removed: run
      with `npx playwright test --config playwright.admin.config.ts` in
      `e2e/` against the cluster, and in `make cluster-verify`.
- [ ] The keyboard spec completes every flow above without a mouse, and
      fails when the focused element has no visible indicator. It passes
      in `make cluster-verify`.
- [ ] The reflow check fails on today's permanent drawer at 320 px and
      passes after this task's fix, in `make cluster-verify`.
- [ ] `make verify` is green.
