# Task 05: App shell

- **Status:** in-progress
- **Kind:** design
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-5

## Why

Every admin UI page sits inside the shell, so its design comes before the
pages'. Today the shell is MUI's admin template: a top bar with
"Osaan Admin", a flag button for the language and a sign-in or sign-out
button, and under it a permanent 260 px drawer that repeats
"Osaan Admin" above a navigation of one link once
[task 01](01-remove-employees-page.md) has removed Employees. It has no
layout for a narrow screen, no skip link past the navigation (WCAG 2.4.1),
and the signed-in admin's name appears nowhere, though `/api/user`
returns it. The language button shows a flag, which names a country
rather than a language.

## Scope

- **One shell for every page**: header, navigation if the chosen
  direction keeps one, main content as landmarks, and a skip link to the
  main content.
- **The signed-in admin's menu**, showing the admin's name, the language
  choice and sign-out.
- **A narrow-screen layout** that reflows at 320 px and reaches every
  control with the keyboard.
- **The page header** (title, a short description, a page action) as
  every page uses it.
- A user without the ADMIN role still sees no navigation, as today.

## Constraints

- Iteration 11's [task 01](../iteration-11/01-design-task-skill.md)'s
  skill runs this task, on [task 03](03-visual-identity.md)'s identity,
  [task 04](04-accessibility-gate.md)'s gate holds it, and the PO looks at
  it on [task 02](02-admin-ui-preview.md)'s preview.
- Decided before refinement ([iteration 12](../iteration-12.md#decided-before-refinement)):
  no profile page, and the user menu shows the admin's name.
- The top bar offers neither sign-in nor sign-out until `/api/user` has
  answered, nor while it answers 503, as `TopBar.test.tsx` proves today.
- Whether a navigation stays with one page, whether the user menu shows
  the email beside the name, and whether there is a footer are for the
  directions to show and the PO to choose; at least one direction has no
  side navigation. Settled at refinement, 2026-12-12.
- **Direction from [task 03](03-visual-identity.md)'s rounds** (PO,
  2026-12-18, "C2 with P1 but minor change: top bar language selection, log
  in/out just like in Osaan UI, so behind the dropdown. No profile selection
  since there is no profile in Admin UI."): a thin plum top bar and a white
  left navigation. The top bar's right edge is one menu button, as in
  osaan-ui's user menu: the admin's name, the language choice and sign-out
  behind it, no profile entry. The top bar carries the Osaan wordmark with
  its orange dot and "Ylläpito" beside it, and the navigation no longer
  repeats it or keeps the admin-panel icon (PO, 2026-12-18, asked whether
  both come in this task: "You may proceed if these come later"). Task 05's
  mockups start from it and still show the PO alternatives.
- The widths, the criteria axe cannot see, the look at the built page on
  [task 02](02-admin-ui-preview.md)'s preview and the recorded choice
  follow [task 04's constraints](04-accessibility-gate.md#constraints)
  and [iteration 11 task 01's](../iteration-11/01-design-task-skill.md#constraints).

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-18: "A, side navigation"
- [ ] A component test proves the user menu shows the signed-in admin's
      name and offers sign-out, and that a user without the ADMIN role
      sees no navigation. It runs with `npm test` in
      `ui/osaan-admin-ui/frontend`.
- [ ] An e2e test at the narrow width reaches the skip link, the
      language choice and sign-out with the keyboard only. It passes in
      `make cluster-verify`.
- [ ] The accessibility gate passes for every page in the new shell.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
