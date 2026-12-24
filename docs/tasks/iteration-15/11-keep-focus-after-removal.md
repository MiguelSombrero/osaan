# Task 11: Keep the focus after deselecting a skill and deleting a project

- **Status:** needs-refinement
- **Iteration:** [15](../iteration-15.md)
- **Covers:** DW-10

## Why

In osaan-ui two removals drop the keyboard focus to the page, so a keyboard or
screen reader user starts again from the top:

- On My skills, removing a selected skill with the X on its card.
- Confirming Delete project, which opens the project list.

The [Bombadil trial](../iteration-14/07-bombadil-trial.md) found both, each was
reproduced with the keyboard against a production build, and no test catches
either.

## Scope

After each of the two removals the focus is on something in the page that makes
sense to carry on from.

Not in this task: other removals, which already move the focus.

## Constraints

- PO, 2026-12-23: both findings are a "Task in iteration 15".
- PO, 2026-12-24: after a selected skill is removed with the X, the focus is on
  the same card's checkbox, which stays in the list and is now unchecked.
- PO, 2026-12-24: after a project is deleted, the focus is on the heading of
  the project list ("My projects"), as adding or removing a project member
  focuses the roster's heading. It is there also when the list is empty, still
  loading or failed to load.
- Opening the project list in any other way moves the focus as it does today.

## Open questions

**None.**

## Acceptance criteria

- [ ] An automated test removes a selected skill with the X, using the keyboard,
      and finds the focus on that card's checkbox (`npm test` in `ui/osaan-ui`
      or `make e2e-preview`).
- [ ] An e2e test deletes a project with the keyboard and finds the focus on the
      project list's heading, in sight, with `make e2e-preview`.
- [ ] `make verify` is green.
