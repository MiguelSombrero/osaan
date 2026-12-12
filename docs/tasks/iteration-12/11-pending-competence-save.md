# Task 11: Preserve unsaved competence selections during a save

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-6

## Why

Project review S4. The competence save dialog can be dismissed while its
request is pending. The success handler clears the current selection,
including edits made after the request started.

## Scope

- Preserve changes to the draft made while an earlier save is pending.
- Keep the saved confirmation and failed-save recovery usable at both
  layout widths.

## Constraints

- Keep the scope to the pending-save behavior in My skills.

## Open questions

- Should the user be able to dismiss the confirmation and continue
  editing while a save runs? Keeping it open is simpler. Allowing
  dismissal requires preserving the edits made after submission.

## Acceptance criteria

- [ ] A component test delays the save response and exercises close,
      Escape and background dismissal as applicable. A successful
      response cannot erase an unsubmitted edit, and a failed response
      leaves the draft recoverable. Run `make verify COMPONENTS=osaan-ui`.
