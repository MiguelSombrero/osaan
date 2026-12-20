# Task 27: Dynamic viewport units in both UIs

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-11

## Why

[Task 25](25-modern-web-guidance-trial.md)'s pass over the guidance's
`responsive-design` guide found full-height layouts sized with `vh`
(`min-h-screen` is `100vh`). On a phone the address bar is part of that
height while it is shown, so the page is taller than the visible screen. The
dynamic viewport units (`dvh`) are Baseline Widely available. The places:

- osaan-ui: `app/globals.css` (`body`), `components/layout/app-shell.tsx`
  (`min-h-screen`), `app/manager/page.tsx` (`calc(100vh-2rem)`).
- Admin UI: `components/AppShell.tsx` and `components/ErrorBoundary.tsx`
  (`minHeight: '100vh'`).

The PO took the finding on 2026-12-19: "Take as one task for both UIs
(Recommended)".

## Scope

- Each place uses a dynamic viewport unit where it means the visible height.
- The result is checked on a phone-sized viewport in both UIs: no scroll for
  a short page, and the manager page's sticky column keeps its height.

## Constraints

- One task over both UIs, one PR.
- The lint rule of task 25 must pass: `dvh` is inside its target.

## Open questions

**None.**

## Acceptance criteria

- [ ] No `100vh`, `vh` or `min-h-screen` is left in either UI's `src` where
      the height is the visible one: `grep -rnE '100vh|min-h-screen'
      ui/osaan-ui/src ui/osaan-admin-ui/frontend/src` lists none, or each
      remaining one has a reason in a comment.
- [ ] In a browser at a phone's size, a page shorter than the screen does not
      scroll in either UI, checked by an e2e or Playwright test in `e2e/`
      that runs with `make cluster-verify`.
- [ ] `make verify` is green.
