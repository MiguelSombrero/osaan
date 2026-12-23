# Task 07: Add a missing skill on My skills

- **Status:** needs-refinement
- **Iteration:** [15](../iteration-15.md)
- **Covers:** DW-3

## Why

When the search on My skills finds nothing, the page says "No skills found"
and suggests changing the search. An employee whose skill is missing from the
catalogue stops there.

## Scope

- When the catalogue does not have the searched skill, the page offers to add
  it under the name searched for.
- The added skill can be rated and saved like any other, without searching
  again.
- The user sees that the skill waits for an admin's approval, both when adding
  it and later in their own competences.
- If someone else adds the same skill first, the user gets that skill instead
  of an error.
- An invalid name, 20 skills already waiting and a failed request are
  explained, and the text the user typed stays.
- The BFF route with its row in `orval/mapping.ts`. All text in Finnish and
  English.

## Constraints

- [Tasks 04](04-user-added-skills.md) and [05](05-decide-on-added-skills.md)
  have merged, and [task 06](06-admin-review-page.md) too, so that what users
  add can be reviewed.
- The save bar and dialog stay as they are: a skill is on the user's profile
  only once rated and saved.
- The page's layout follows [docs/design.md](../../design.md).
- PO, 2026-12-23: adding is offered whenever no skill has exactly the searched
  name, below the results if there are any. The search matches parts of names,
  so "c" finds "docker" and could otherwise never be added. The results are in
  pages, so an exact match may be on another page than the one shown.
- PO, 2026-12-23: the skill is created at the click, and is then selected and
  ready to rate. If the user leaves without saving, it still waits for review.
- PO, 2026-12-23: no confirmation. The button shows the name it adds, such as
  "Add “elm”".
- PO, 2026-12-23: the mark shows on My skills only
  ([task 04](04-user-added-skills.md#constraints)).
- PO, 2026-12-23: a user cannot take back or rename a skill they added, only
  remove it from their own competences. Skills are not added from Find talent.
- PO, 2026-12-23: when adding, the page says that an admin may remove the
  skill. Nothing tells the user after a rejection.
- The e2e test's user cannot delete a skill from the catalogue. The test adds
  one in Chromium only, with a prefix of its own that the admin suite's
  clean-up also removes, so that leftovers in dev stay below the limit of 20.

## Open questions

**None.**

## Acceptance criteria

- [ ] An e2e test signs in as a plain user, searches for a skill that does not
      exist, adds it, rates and saves it, and finds it in their competences
      marked as waiting, with `make e2e-preview`. It leaves no competence
      behind.
- [ ] Component tests cover when the offer shows and when it does not, a skill
      someone else added first, an exact match on another page, an invalid
      name, the limit of waiting skills and a failed request, with
      `npm test` in `ui/osaan-ui`.
- [ ] A route handler test shows that the browser cannot set the source or the
      approval, with `npm test` in `ui/osaan-ui`.
- [ ] The accessibility gate scans the offer and the added skill at both
      widths, and a keyboard-only e2e run adds and rates a skill, with
      `make e2e-preview`.
- [ ] `make verify` is green.
