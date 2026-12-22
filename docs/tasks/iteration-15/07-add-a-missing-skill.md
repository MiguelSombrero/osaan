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
- An invalid name and a failed request are explained, and the text the user
  typed stays.
- The BFF route with its row in `orval/mapping.ts`. All text in Finnish and
  English.

## Constraints

- [Tasks 04](04-user-added-skills.md) and [05](05-decide-on-added-skills.md)
  have merged, and [task 06](06-admin-review-page.md) too, so that what users
  add can be reviewed.
- The save bar and dialog stay as they are: a skill is on the user's profile
  only once rated and saved.
- The page's layout follows [docs/design.md](../../design.md).

## Open questions

1. **When is adding offered?** The search matches parts of names.
   - **When no skill has exactly that name** (recommended): someone looking
     for "c" also gets "c++" and "docker", and could never add "c" if results
     had to be empty. The offer sits below the results.
   - **Only when nothing is found,** as you described it: simpler, but short
     names cannot be added.
2. **Is the skill added at the click, or when the profile is saved?**
   Recommended: at the click, and it is then selected and ready to rate. If
   the user leaves without saving, it still waits for review with nobody
   having it. Adding on save avoids that, but one save then writes to two
   services and can half fail.
3. **Does adding ask for confirmation?** Recommended: no, but the button shows
   the name it adds, such as "Add “elm”", so that a typo is
   seen.
4. **Who sees the "waiting for approval" mark?** Recommended: everyone who
   sees the skill in the catalogue, and the owner in their own competences,
   but not on the home page or a colleague's profile. It depends on task 04,
   question 1.
5. **Can the user take back or correct a skill they added?** Recommended: no.
   They can remove it from their competences, and an admin fixes or rejects
   the rest.
6. **Can a manager add a missing skill in Find talent?** It has a skill field
   too. Recommended: no, nobody has a skill that is not in the catalogue, so
   there is nobody to find.
7. **What does an employee see after a rejection?** With no notification the
   skill just disappears from their competences. Recommended: accept that now,
   and say when adding that an admin may remove it.

## Acceptance criteria

- [ ] An e2e test signs in as a plain user, searches for a skill that does not
      exist, adds it, rates and saves it, and finds it in their competences
      marked as waiting, with `make e2e-preview`. It leaves no competence or
      skill behind.
- [ ] Component tests cover when the offer shows and when it does not, a skill
      someone else added first, an invalid name and a failed request, with
      `npm test` in `ui/osaan-ui`.
- [ ] A route handler test shows that the browser cannot set the source or the
      approval, with `npm test` in `ui/osaan-ui`.
- [ ] The accessibility gate scans the offer and the added skill at both
      widths, and a keyboard-only e2e run adds and rates a skill, with
      `make e2e-preview`.
- [ ] `make verify` is green.
