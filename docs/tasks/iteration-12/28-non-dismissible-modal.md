# Task 28: Keep a non-dismissible dialog open on repeated Escape

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-11

## Why

[Task 25](25-modern-web-guidance-trial.md)'s pass over the guidance's
`dialog` guide found that osaan-ui's `Modal` keeps a dialog open while
something is under way (`dismissible={false}`, the save dialog of
[task 11](11-pending-competence-save.md)) only by cancelling the `cancel`
event. In Chromium, a real browser run showed this fails on repeated
Escape: the first two presses fire a cancelable `cancel` that the code
prevents, and on the third the event is not cancelable, so the dialog closes
and the app's `onClose` runs while the save is still going. The platform's
control is `closedby="none"`, which Chrome and Firefox honour. Safari ignores
it, so the current `cancel` handler stays the guard there. The PO took the
finding on 2026-12-19: "Take as a task (Recommended)".

## Scope

- A `Modal` that is not dismissible stays open through any number of Escape
  presses in Chromium (where `closedby="none"` holds it), and its close
  button and backdrop still do nothing.
- A dismissible `Modal` closes with Escape, the close button and the backdrop
  as it does now.

## Constraints

- The `cancel` handler stays, as the guard in browsers that ignore
  `closedby`.
- A dismissible `Modal` sets no `closedby`: its default for a modal dialog is
  what it does today.
- Checked 2026-12-20 on a throwaway page in Chromium 1260 headless: after a
  click, Escape #1 is cancelled and #2 closes the dialog; with
  `closedby="none"` five presses leave it open. So the e2e test fails today.
  It clicks before it presses Escape, as the Save click does in the app.
- Only Chromium is tested; Firefox and Safari are not claimed.
- osaan-ui only: the admin UI's dialogs are MUI's.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test in `e2e/` holds the competence save pending (a delayed
      response), presses Escape three times and the save dialog is still open:
      it fails on today's code and runs with `make cluster-verify`.
- [ ] The existing `Modal` tests still pass with `npm test` in `ui/osaan-ui`
      (a dismissible dialog closes on Escape, the close button and the
      backdrop).
- [ ] `make verify` is green.
