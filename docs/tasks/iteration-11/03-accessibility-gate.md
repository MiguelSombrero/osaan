# Task 03: An accessibility gate

- **Status:** needs-refinement
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-3

## Why

The PO set WCAG 2.2 AA as the minimum, proven by tests, but nothing tests
accessibility today. Vitest's jsdom computes no styles, so it cannot see
contrast, target size or focus. Only a real browser can. Without a gate,
each page task could break AA without anyone noticing, and every later
design task needs one to be held against. Some faults are visible in the
code today:

- The rating dots are 12 and 16 px. WCAG 2.5.8 asks for 24 px targets or
  enough space around them.
- The "Profiili tallennettu" notice on My skills is not announced to a
  screen reader (4.1.3).
- The navigation header is sticky, and nothing keeps a focused element
  from being hidden under it (2.4.11).
- `auth/error` wraps a `<button>` in a link, which nests two interactive
  controls.

## Scope

- **`@axe-core/playwright`** in `e2e/`, and a spec that scans every
  osaan-ui page signed out and signed in as `mikko`, at both widths. Each
  page is scanned in its main states: empty and with data, with the save
  dialog open, with the team panel shown, and after a failed request where
  one can be forced.
- The scan uses the WCAG 2.0, 2.1 and 2.2 A and AA rules. No rule is
  turned off and no element is excluded without the PO's approval,
  recorded in this file.
- **A keyboard-only run through the main flows**, with Tab, Shift+Tab,
  Enter, Space, Escape and the arrow keys only: rate and save a skill,
  find employees by skill and add one to the team, create and delete a
  watch, change the language and sign out. At each step the focused
  element is visible and not covered by the sticky header.
- The spec runs in the e2e suite that the `osaan-ui-e2e` Testkube workflow
  runs.
- Whatever the scan and the keyboard run find on today's pages is fixed
  here, so the gate is green when it lands.
- The criteria axe cannot see are checked by hand (agenda item 2 decides
  where): focus not obscured (2.4.11), target size (2.5.8), status messages
  (4.1.3), headings and landmarks.

## Constraints

- Runs after [task 02](02-visual-identity.md), so the palette passes when
  the gate lands.
- From this task on, every page task keeps the gate green and adds its new
  pages and states to the scan.

## Open questions

- Approval of `@axe-core/playwright` as a new dependency (agenda item 5).
- Which browsers the scan runs in (agenda item 6).
- The two widths, and whether reflow at 320 px is checked (agenda item 1).
- Where the criteria axe cannot see are checked (agenda item 2).

## Acceptance criteria

- [ ] The axe spec fails on `dev` before this task's fixes, naming at
      least the rating dots' target size, and passes after them, with
      `npx playwright test osaan-ui-a11y` in `e2e/` against the cluster.
- [ ] The keyboard spec completes every flow above without a mouse, and
      fails when a focused element is covered by the header. It passes in
      `make cluster-verify`.
- [ ] The `osaan-ui-e2e` Testkube workflow runs both specs, as
      `make cluster-verify` shows.
- [ ] `make verify` is green.
