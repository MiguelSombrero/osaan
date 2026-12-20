# Task 29: Stop the page scrolling behind an open modal

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-11

## Why

[Task 25](25-modern-web-guidance-trial.md)'s pass over the guidance's
`dialog` guide found that an open modal in osaan-ui does not contain
scrolling. A real browser run showed it: with a modal open over a tall page,
a touch scroll starting over the backdrop on a Pixel 7 emulation moved the
page behind it from 0 to 400 px, and a mouse wheel over the backdrop did the
same on a desktop viewport. The guide's fix, `overscroll-behavior: contain` on
`dialog:modal` and `dialog::backdrop`, was tried on 2026-12-20 on a throwaway
page in Chromium (wheel, and a touch scroll through a CDP gesture) and did not
stop it: `scrollY` still went to 400. A dialog that is not a scroll container
has nothing to contain. Two fixes did stop it, `scrollY` staying at 0:
`html:has(dialog:modal) { overflow: hidden }`, and a dialog that fills the
viewport and scrolls itself. `overscroll-behavior` and `scrollbar-gutter` are
both flagged by the lint rule of task 25 (not Widely available); `:has()`,
`:modal` and `overflow` pass. The PO took the finding on 2026-12-19: "Take as a task (Recommended)".

## Scope

- Both modals of osaan-ui (`Modal` and the mobile menu in `bottom-nav`) stop
  a scroll that starts over the backdrop from moving the page behind, by one
  rule in `globals.css`: `html:has(dialog:modal) { overflow: hidden }`.

## Constraints

- The PO decided on 2026-12-20: "Lock html scroll (Recommended)". This
  overrides the guide's advice against a scroll lock, because its own fix does
  not work (see Why). The lock covers the page only while a modal dialog is
  open and touches `html` alone, not `body` and not `position: fixed`.
- No lint exception and no `scrollbar-gutter`: both are beyond the Widely
  target. The page behind the blurred backdrop may shift by a scrollbar's
  width on desktop; the PR says whether it was seen.
- The rule is checked in Safari in the iOS Simulator too (touch): a scroll
  over the backdrop does not move the page.
- osaan-ui only: the admin UI's dialogs are MUI's, which lock scroll
  themselves.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test in `e2e/` opens a modal over a tall page, scrolls a wheel over
      the backdrop and the page's `scrollY` does not change: it fails on
      today's code and runs with `make cluster-verify`.
- [ ] In Safari in the iOS Simulator, a touch scroll over an open modal's
      backdrop does not move the page; the PR says what was seen.
- [ ] `npm run lint` still passes in both UIs with no exception added.
- [ ] `make verify` is green.
