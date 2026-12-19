# Task 06: Skills

- **Status:** in-progress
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
- If add and search become separate, the search keeps its `?query=` in
  the URL, as every list state does.
- The delete confirmation keeps naming its effect on profiles and gives
  no count: the API serves none. A direction that needs one writes it as
  a new task, as the iteration decided. Settled at refinement,
  2026-12-12.
- **Direction from [task 03](03-visual-identity.md)'s rounds** (PO,
  2026-12-18: "I like the skill search and list as it is now in option C,
  use that. Only thing I want prototyping in skill list is the pagination.
  I want clear previous and next buttons: aim for clarity and accessibility."):
  the page title, one card with the field and "Lisää", and one card with
  the table (brand-soft header, 56 px rows). Pagination is a named
  "Edellinen" button, "Sivu 2 / 6" and a named "Seuraava" button, each at
  least 44 px tall, with "Rivejä sivulla" as a labelled selector and the
  range ("11–20 / 54"); an unavailable button is greyed, not hidden. Task 06's
  mockups start from it and still show the PO alternatives.
- The widths, the criteria axe cannot see, the look at the built page on
  [task 02](02-admin-ui-preview.md)'s preview and the recorded choice
  follow [task 04's constraints](04-accessibility-gate.md#constraints)
  and [iteration 11 task 01's](../iteration-11/01-design-task-skill.md#constraints).

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-19: "Direction 1" (message under the field: one shared field with "Lisää", every outcome in one spot under it, the table and the Edellinen / Sivu 2 / 6 / Seuraava pagination as in C).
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
