# Task 04: Projects page

- **Status:** in-progress
- **Kind:** design
- **Iteration:** [13](../iteration-13.md)
- **Covers:** DW-1, DW-4

## Why

A manager needs one place to see their projects and start a new one.
osaan-ui has no page for it, and its navigation holds only home, My skills
and, for managers, Find talent.

## Scope

- A Projects page that lists the signed-in manager's own projects, each
  leading to a read-only project page built in this task.
- Creating a project, in the way the PO chooses.
- A link to the page in the top bar, the phone's bottom navigation and the
  footer, for managers only.
- Empty, loading, saving and error states, with each outcome announced.
- The design leaves room for the list to show every project later, without
  building it.

## Constraints

- Iteration 11's [task 01](../iteration-11/01-design-task-skill.md)'s skill
  runs this task: the PO's preferences first, then three directions, then
  the PO's choice.
- The identity, shell, widths and manual checks are those of
  [docs/design.md](../../design.md).
- Follow the [user UI conventions](../../../ui/osaan-ui/CLAUDE.md) for
  manager pages, BFF authorization, generated clients and translations.
  Show outcomes in Finnish and English. Keep the specific project error
  codes through the BFF and translate them locally.
- Both pages require MANAGER or ADMIN. Follow Find talent for sign-in
  and deny other signed-in users with a 404. Unknown projects and those
  owned by another manager show the same not-found page.
- [Task 03](03-employees-and-allocations.md) has merged.
- At `/projects`, sort alphabetically by name. Show the name, occupied
  places out of ten and member names. Leave home unchanged.
- Compare three paired list and detail prototypes with different creation
  flows. Include [task 05’s staffing alternatives](05-project-page.md#constraints).
  Apply [task 01’s field rules](01-projects-and-owners.md#constraints).
  Creation opens `/projects/<id>` immediately. Show the name, description,
  members and allocations there. Editing, staffing and deletion follow
  in task 05. Deletion belongs only on the detail page.

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-21: "Let’s go with A: project rows and a creation dialog."
- [ ] With `make cluster-verify`, Mikko creates a project, lands on its
      detail page and finds it after reloading the list. Clean up through
      the service API. Liisa sees no link and gets a 404 at both routes.
- [ ] With `make cluster-verify`, another manager’s project and an unknown
      ID give the same not-found page. The owner sees the saved details.
- [ ] Component and BFF route tests cover alphabetical order, member names
      and counts, creation, duplicate names and failed loads on both pages,
      with `npm test` in `ui/osaan-ui`.
- [ ] The accessibility gate scans the page empty, with projects and while
      creating one, plus the read-only detail page, at both widths and
      at 320 px in `make cluster-verify`.
- [ ] A keyboard-only e2e run creates a project, with `make cluster-verify`.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
