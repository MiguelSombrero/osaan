# Task 06: Skills

- **Status:** needs-refinement
- **Kind:** design
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-5

## Why

Skills is the admin UI's one page: an admin adds a skill to the catalogue,
finds one and deletes one, and a delete removes the skill from every
profile. It grew from MUI defaults:

- One field is both the new skill's name and the search: what is typed
  filters the list and is what "Lisää" adds. An admin cannot search
  without filling the add form, and the field's label says only
  "Osaamisen nimi".
- A centred heading sits over an empty `subtitle1`, which MUI renders as
  an empty `<h6>` heading.
- Every row's delete button is named "Poista", so a screen reader user
  hears the same name on every row and must find the skill from the row.
- After a create the field empties, with no message that the skill was
  added. The delete dialog closes with none either (WCAG 4.1.3).
- The table sorts by name and pages through the catalogue, with MUI's
  pagination at its foot.

## Scope

- Adding a skill, finding one, sorting and paging the list, and deleting
  one after a confirmation, in a layout the PO chooses.
- Whether the add and the search stay one field, as the directions
  propose and the PO chooses.
- Status messages after a create and a delete, announced to a screen
  reader, and errors (a name that exists, a failed request) shown where
  the admin is looking.
- A delete button named after its skill.

## Constraints

- Iteration 11's [task 01](../iteration-11/01-design-task-skill.md)'s
  skill runs this task, in [task 05](05-app-shell.md)'s shell.
- The behaviour stays: the search, sort, page and page size live in the
  URL (`useSkillSearchParams`), a create or delete invalidates every
  skills list query, a delete is confirmed first, and a page past the end
  moves to the last page.
- The name rules stay: required, trimmed, at most 50 characters.

## Open questions

- If add and search become separate, does the search keep its `?query=`
  in the URL, and does a created skill clear it, as today?
- Does a delete's confirmation keep naming the effect on profiles ("poistetaan
  kaikilta profiileilta"), and should it say how many profiles hold the
  skill? The API does not serve that count today, so it would be a new
  task.

## Acceptance criteria

- [ ] The PO chose a direction, quoted here.
- [ ] The e2e test `a skill can be created, found with the search and
      deleted` passes, updated to the new layout, in
      `make cluster-verify`.
- [ ] The component tests in `src/skill/components/__tests__/` and
      `src/pages/__tests__/` prove the status messages after a create and
      a delete and the delete button's name. They run with `npm test` in
      `ui/osaan-admin-ui/frontend`.
- [ ] The accessibility gate passes for Skills in every state it scans,
      and the keyboard run's skill flows pass.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
