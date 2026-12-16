# Task 10: Sign-in, error and not-found pages

- **Status:** in-progress
- **Kind:** design
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-4

## Why

The pages a user meets when something is not ordinary sit outside the
shell and keep the old identity:

- `auth/signin` shows a spinner and "redirecting" while it sends the
  browser to Keycloak.
- `auth/error` is a card with a message and two buttons, each wrapped in
  a link, which nests two interactive controls.
- `auth/unavailable` says the sign-in service does not answer.

osaan-ui has no `not-found` page. A plain user who opens `/manager` gets
Next's default 404 page, in English only and without the app's look.

## Scope

- The three auth pages restyled to the chosen identity, in a layout the
  PO chooses, with links that are links and buttons that are buttons.
- **A `not-found` page** in Finnish and English, with a way back home,
  shown for an unknown address and for a manager page a plain user opens.
- What each page says is reviewed as UX copy: what happened and what the
  user can do.

## Constraints

- [Task 01](01-design-task-skill.md)'s skill runs this task.
- A manager page still answers 404 to a plain user.
- Keycloak's own sign-in page is not in scope ([not taken up](../iteration-11.md#tasks)).
- The widths, the criteria axe cannot see, the look at the built page on
  `make preview` and the recorded choice follow
  [task 01's constraints](01-design-task-skill.md#constraints).

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-16: "A: Card"
- [ ] The e2e test `a plain user sees a 404 for /manager` finds the new
      page's Finnish heading and its link home, and passes in
      `make cluster-verify`.
- [ ] The accessibility gate scans `auth/error`, `auth/unavailable` and
      the not-found page, and passes.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
