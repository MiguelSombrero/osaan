# Task 29: Contain scrolling inside an open modal

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-11

## Why

[Task 25](25-modern-web-guidance-trial.md)'s pass over the guidance's
`dialog` guide found that an open modal in osaan-ui does not contain
scrolling. A real browser run showed it: with a modal open over a tall page,
a touch scroll starting over the backdrop on a Pixel 7 emulation moved the
page behind it from 0 to 400 px, and a mouse wheel over the backdrop did the
same on a desktop viewport. The guide's fix is `overscroll-behavior: contain`
on `dialog:modal` and on `dialog::backdrop` (with `overflow: hidden` there).
`overscroll-behavior` is not Baseline Widely available, so the lint rule of
task 25 flags it: the fix needs an `allowProperties` entry for
`overscroll-behavior` in both UIs' lint configs and so goes beyond the Widely
target on purpose. The guide treats it as progressive enhancement, since a
browser that ignores it only loses the containment. The PO took the finding
on 2026-12-19: "Take as a task (Recommended)".

## Scope

- Both modals of osaan-ui (`Modal` and the mobile menu in `bottom-nav`) stop
  a scroll that starts over the backdrop or at the end of their own content
  from moving the page behind.
- The lint rule allows `overscroll-behavior`, and only it, as an exception to
  the Baseline target.

## Constraints

- The exception goes in both UIs' lint configs, as the task 25 rule is in
  both, with a comment saying why.
- No scroll lock on `html` or `body` (`overflow: hidden`, `position: fixed`):
  the guide forbids it.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test in `e2e/` opens a modal over a tall page, scrolls over the
      backdrop on a touch viewport and the page's `scrollY` does not change:
      it fails on today's code and runs with `make cluster-verify`.
- [ ] `npm run lint` passes in `ui/osaan-ui` and `ui/osaan-admin-ui/frontend`
      with the exception, and still fails on another property beyond the
      target.
- [ ] `make verify` is green.
