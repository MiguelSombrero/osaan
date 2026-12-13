# Task 04: App shell

- **Status:** done
- **Kind:** design
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-4

## Why

Every page sits inside the shell, so its design comes before the pages'.
Today the shell has no layout for a phone: the navigation links, the
language selector and the sign-out button sit in one row at every width.
The signed-in user's name appears nowhere, and there is no menu where a
profile could be reached. Home draws its own navigation and is the only
page with a footer. There is no skip link past the navigation (WCAG
2.4.1).

## Scope

- **One shell for every page**, home included: header, navigation, main
  content and footer as landmarks, with a skip link to the main content.
- **Navigation at the phone width**, in a layout the PO chooses, that
  reaches every link with the keyboard and closes with Escape.
- **The signed-in user's menu**, showing the user's name, the language
  choice and sign-out. [Task 09](09-profile.md) adds the profile link to it.
- **The page header** (title, subtitle, a page action) and **the footer**,
  as every page uses them.
- Manager links appear only for MANAGER or ADMIN, as today.

## Constraints

- [Task 01](01-design-task-skill.md)'s skill runs this task, on
  [task 02](02-visual-identity.md)'s identity, and
  [task 03](03-accessibility-gate.md)'s gate holds it.
- The widths, the criteria axe cannot see, the look at the built page on
  `make preview` and the recorded choice follow
  [task 01's constraints](01-design-task-skill.md#constraints).

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-13: "Let's go with the C"
      (C: a plum top bar with the page title and action in a plum band under
      it; on a phone the links in a bottom bar, with a menu sheet).
- [x] An e2e test at the phone width opens the navigation, follows each
      link and signs out with the keyboard only, and at the desktop width
      finds the user's name in the user menu. It passes in
      `make cluster-verify`.
- [x] A component test proves the manager links stay hidden for a plain
      user. It runs with `npm test` in `ui/osaan-ui`.
- [x] The accessibility gate passes for every page in the new shell.
- [x] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [x] `make verify` is green.
