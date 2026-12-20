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
- The result is looked at in Safari in the iOS Simulator in both UIs, before
  and after: a page shorter than the screen scrolls with the address bar
  shown today and does not after. The manager page's sticky column
  (`md` and up, so not on a phone) keeps its height.

## Constraints

- One task over both UIs, one PR.
- The lint rule of task 25 must pass: `dvh` is inside its target (checked
  2026-12-20: it passes `css/use-baseline` at `widely`).
- No test is added. In a desktop browser, which Playwright drives, `vh` and
  `dvh` are the same, so a test cannot fail today, and one that asserts the
  `dvh` value only restates the CSS. The PO decided: "iOS Simulator check
  (Recommended)", on 2026-12-20. The check is run, not committed; its
  screenshots stay in the scratchpad.
- The before run uses a build of `origin/dev`, the after run the branch, one
  `make preview` at a time (one per machine).

## Open questions

**None.**

## Acceptance criteria

- [ ] No `100vh`, `vh` or `min-h-screen` is left in either UI's `src` where
      the height is the visible one: `grep -rnE '100vh|min-h-screen'
      ui/osaan-ui/src ui/osaan-admin-ui/frontend/src` lists none, or each
      remaining one has a reason in a comment.
- [ ] In Safari in the iOS Simulator, with the address bar shown, a page
      shorter than the screen scrolls on `origin/dev` and does not on the
      branch, in osaan-ui and in the admin UI; the PR says what was seen.
- [ ] `make verify` is green.
