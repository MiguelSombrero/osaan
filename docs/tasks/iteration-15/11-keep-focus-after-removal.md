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

## Open questions

- Where does the focus go after each of the two?

## Acceptance criteria

- [ ] With the keyboard, neither removal leaves the focus on the page, shown by
      an automated test of each (`make e2e-preview` or `npm test`).
- [ ] `make verify` is green.
