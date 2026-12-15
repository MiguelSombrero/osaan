# Task 19: Remove the Subscriptions page

- **Status:** needs-refinement
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-4

## Why

[Task 08](08-subscriptions.md) moves the subscriptions into Find talent,
where a subscription is a saved search. The separate `/subscriptions` page
then does the same twice, and every place that leads to it, and every test
that visits it, is dead weight. The PO split this off task 08, 2026-12-15:
"Dropping Subscriptions page and all the references to it can be created as
a separate task."

## Scope

- The `/subscriptions` page and its layout go, with the components, strings
  and tests only it used. The skill field that Find talent's conditions box
  borrows from `components/subscriptions` moves to where it is used.
- The navigation (top bar, bottom bar, menu sheet and footer) loses the
  "Tilaukset" link. `requireManagerPage` no longer names `/subscriptions`.
- Home's subscription rows link to `/manager?subscription=<id>`, which task
  08 builds, and the card's own link leads to Find talent.
- The e2e tests, accessibility-gate states and style checks that visit
  `/subscriptions` go, or move to Find talent where task 08 does not
  already cover them.
- The BFF routes `/api/subscriptions` (and `/api/subscriptions/<id>`), the
  generated client and the competence-matching-service stay: Find talent
  and home save and read subscriptions through them. Only the page
  `/subscriptions` goes.

## Constraints

- Runs right after [task 08](08-subscriptions.md), which it needs.
- The page stays reachable for no one: nothing may link to it.

## Open questions

- What does the page address `/subscriptions` answer afterwards: a 404 like
  any unknown page, or a redirect to Find talent for anyone who kept the
  address? The recommendation is a 404: nothing links to it and a redirect
  is code to keep for a bookmark. This is only about the page. The BFF's
  `/api/subscriptions` and the subscription service stay, as Find talent
  saves and reads subscriptions through them.

## Acceptance criteria

- [ ] The unit test of the navigation links shows a manager's links are
      Home, My skills and Find talent, with `npm test` in `ui/osaan-ui`, and
      home's tests show a subscription row linking to
      `/manager?subscription=<id>`.
- [ ] The e2e test `a manager reaches a subscription from home` and a test
      that `/subscriptions` is not a page any more pass in
      `make cluster-verify`.
- [ ] The accessibility gate no longer scans `/subscriptions` and passes for
      every other page, in `make cluster-verify`.
- [ ] `make verify` is green.
