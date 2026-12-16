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
- Home's code says "subscription" where it says "watch" (the component,
  its i18n keys, its tests), as the one word [task 08](08-subscriptions.md#constraints)
  chose for what the user reads.
- The e2e tests, accessibility-gate states and style checks that visit
  `/subscriptions` go, or move to Find talent where task 08 does not
  already cover them. The READMEs and `CLAUDE.md` files that name the page
  stop naming it.
- The BFF routes `/api/subscriptions` (and `/api/subscriptions/<id>`), the
  generated client and the competence-matching-service stay: Find talent
  and home save and read subscriptions through them. Only the page
  `/subscriptions` goes.

## Constraints

- Runs right after [task 08](08-subscriptions.md), which it needs, and
  before [task 18](18-multi-skill-search.md).
- **The address answers 404 afterwards, like any unknown page.** The PO
  chose, 2026-12-16, "404 like any unknown page". Nothing links to it, and
  no redirect is kept for a bookmark. No test guards it: the rule that a
  removed thing is not tested for stays held ([How we work](../README.md#how-we-work),
  step 5), so the 404 is looked at on the built app instead.

## Open questions

**None.**

## Acceptance criteria

- [ ] The unit test of the navigation links shows a manager's links are
      Home, My skills and Find talent, with `npm test` in `ui/osaan-ui`, and
      home's tests show a subscription row linking to
      `/manager?subscription=<id>`.
- [ ] The e2e test `a manager reaches a subscription from home`, which
      follows the row to Find talent with that subscription loaded, passes
      in `make cluster-verify`.
- [ ] The accessibility gate no longer scans `/subscriptions` and passes for
      every other page, in `make cluster-verify`.
- [ ] `/subscriptions` answers 404 with the not-found page for a signed-in
      manager, checked on the built app with `make preview`, and the PR says
      how.
- [ ] `make verify` is green.
