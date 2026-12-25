# Task 07: Rating controls name their skill, and paging keeps the focus

- **Status:** needs-refinement
- **Iteration:** [16](../iteration-16.md)
- **Covers:** DW-5

## Why

Two accessibility faults on My skills that the accessibility gate does not
catch:

- **Controls without the skill's name.** Every row's rating group is called
  "Update rating" and every remove button "Remove skill". A screen reader user
  who tabs through ten skills cannot tell which one a button removes. The
  rating control for a new skill is called "Minimum rating", a name meant for
  searches. [docs/design.md](../../design.md) asks for the item in the name.
- **Paging drops the focus.** Opening a catalogue page that is not in the cache
  replaces the list and its paging buttons with a spinner, so a keyboard user
  starts again from the top of the page each time. The search field's clear
  button also disappears while it has the focus.

## Scope

- Every rating group and remove button on My skills names its skill, and the
  current rating can be read from the buttons.
- Paging the catalogue keeps the list in place until the next page is there,
  and the focus on the button that was pressed.
- Clearing the search moves the focus to the search field.

## Constraints

- The offer to add a missing skill must not act on the previous search's
  results while the next ones load.
- Texts in both languages. The key `removeNamed` exists.
- [Iteration 15 task 11](../iteration-15/11-keep-focus-after-removal.md) covers
  two other lost focuses and changes the same page, so this follows it.
- On the last page the focus stays on "Next", which says that it is unavailable
  (`aria-disabled`), as [docs/design.md](../../design.md) has it for the admin
  UI's paging.

## Open questions

**None.**

## Acceptance criteria

- [ ] Tests find the rating group and the remove button of each skill by the
      skill's name, with `npm test` in `ui/osaan-ui`. They fail today.
- [ ] A browser test pages the catalogue forward with the keyboard twice
      without the focus leaving the paging buttons, with `make e2e-preview`. It
      fails today.
- [ ] A test shows that clearing the search leaves the focus in the field, with
      `npm test` in `ui/osaan-ui`. It fails today.
- [ ] `make verify` is green.
