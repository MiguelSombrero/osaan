# Task 03: An accessibility gate

- **Status:** done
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
  osaan-ui page signed out and signed in as `mikko`, at 375 and 1280 px,
  in Chromium. Each page is scanned in its main states: empty and with
  data, with the save dialog open, with the team panel shown, and after a
  failed request where one can be forced.
- The scan uses the WCAG 2.0, 2.1 and 2.2 A and AA rules. No rule is
  turned off and no element is excluded without the PO's approval,
  recorded in this file.
- **A keyboard-only run through the main flows**, with Tab, Shift+Tab,
  Enter, Space, Escape and the arrow keys only: rate and save a skill,
  find employees by skill and add one to the team, create and delete a
  watch, change the language and sign out. At each step the focused
  element is visible and not covered by the sticky header. It runs in
  Chromium, Firefox and WebKit, as the rest of the suite does.
- **Reflow at 320 px:** every page, signed out and as `mikko`, scrolls
  only vertically at a width of 320 px (WCAG 1.4.10).
- The spec runs in the e2e suite that the `osaan-ui-e2e` Testkube workflow
  runs.
- Whatever the scan, the keyboard run and the reflow check find on today's
  pages is fixed here, with the smallest change that passes, as every page
  is redesigned after this task. The rating dots' target size is one.

## Constraints

- Runs after [task 02](02-visual-identity.md), so the palette passes when
  the gate lands.
- From this task on, every page task keeps the gate green and adds its new
  pages and states to the scan.
- **`@axe-core/playwright` is approved** as a devDependency of `e2e/`, at
  the registry's current version (4.14.1 on 2026-12-12). PO, 2026-12-12:
  "Approve".
- **The axe scan runs in Chromium only.** Its results depend on the DOM
  and computed styles, which hardly differ between engines, and one browser
  keeps the in-cluster run short. The keyboard run stays in all three. PO,
  2026-12-12: "Chromium only".
- The widths and reflow at 320 px follow
  [task 01's constraints](01-design-task-skill.md#constraints). The
  criteria axe cannot see are checked in the design tasks, not here.

## Open questions

**None.**

## Acceptance criteria

- [x] The axe spec fails on `dev` before this task's fixes, naming at
      least the rating dots' target size, and passes after them: run with
      `npx playwright test osaan-ui-a11y` in `e2e/` against the cluster,
      and in `make cluster-verify`. Task 02 had removed the dots, so the
      scan named them on the UI from before it, and on `dev` failed on
      three other faults. The PO, 2026-12-13, on whether that run counts:
      "Yes, it counts".
- [x] The keyboard spec completes every flow above without a mouse, and
      fails when a focused element is covered by the header. It passes in
      `make cluster-verify`.
- [x] The reflow check fails when a page is made wider than 320 px, and
      passes for every page in `make cluster-verify`.
- [x] `make verify` is green.
