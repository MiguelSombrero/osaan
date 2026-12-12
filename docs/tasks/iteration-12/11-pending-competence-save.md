# Task 11: Keep the save dialog open while it saves

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-6

## Why

Project review S4. On My skills, the save dialog's Cancel button is
disabled while the save runs, but Escape, a click on the backdrop and the
close button still close it (`Modal` calls `onClose` for each). The user
can then change the selection, and when the save succeeds,
`handleConfirmSave` clears the whole selection, edits made after the
request started included.

## Scope

- The save dialog cannot be closed while its save runs: Escape, the
  backdrop and the close button do nothing until the request ends, as
  Cancel already does.
- A failed save leaves the dialog open with its error and the selection
  intact, as today.

## Constraints

- **Narrowed to keeping the dialog open while it saves**, the simpler of
  the two ways the review named: edits after submission are then
  impossible rather than preserved. The PO approved the review's verdicts on 2026-12-12: "Approve all".
- Only the pending-save behaviour of My skills. If [iteration 11 task
  06](../iteration-11/06-my-skills.md) has redesigned the dialog first,
  the fix goes into its new form.

## Open questions

**None.**

## Acceptance criteria

- [ ] A component test delays the save response and proves that Escape,
      the backdrop and the close button leave the dialog open and the
      selection unchanged until the save ends, and that a failed save keeps
      the selection. It fails on today's code. It runs with `npm test` in
      `ui/osaan-ui`.
- [ ] `make verify` is green.
