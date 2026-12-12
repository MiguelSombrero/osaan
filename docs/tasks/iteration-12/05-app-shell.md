# Task 05: App shell

- **Status:** needs-refinement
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

## Open questions

- With one page, does the shell keep a navigation at all, or only a
  header with the brand and the user menu until a second page exists?
- Does the user menu show the email beside the name, as `/api/user`
  returns both?
- Does the admin UI show a footer, which osaan-ui's shell has?

## Acceptance criteria

- [ ] The PO chose a direction, quoted here.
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
