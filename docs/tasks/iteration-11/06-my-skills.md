# Task 06: My skills

- **Status:** needs-refinement
- **Kind:** design
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-4

## Why

My skills (`/competences`) is where every user keeps their profile, and
the page every signed-in user is sent to. It has grown with its features:
the profile panel and the skill browser sit side by side from the `lg`
breakpoint and stack below it, a selection bar appears at the bottom, a
save dialog confirms, and notices show above everything. On a phone the
user scrolls past the whole profile before reaching the catalogue.

## Scope

- Browsing and searching the skill catalogue, selecting skills and rating
  them, saving the selection, and reviewing and re-rating one's own
  profile, in a layout the PO chooses.
- The rating input's layout and size, with task 02's way of telling the
  levels apart.
- Notices after a save or a re-rating, announced to a screen reader.

## Constraints

- [Task 01](01-design-task-skill.md)'s skill runs this task, in
  [task 04](04-app-shell.md)'s shell.
- The behaviour stays: what is saved, when the cache refreshes, the
  errors shown.
- The widths, the criteria axe cannot see, the look at the built page on
  `make preview` and the recorded choice follow
  [task 01's constraints](01-design-task-skill.md#constraints).

## Open questions

**None.**

## Acceptance criteria

- [ ] The PO chose a direction, quoted here.
- [ ] The e2e test `a saved competence and its new rating survive a
      reload` and the keyboard flow "rate and save a skill" pass in
      `make cluster-verify`.
- [ ] The component tests in `src/components/competences/__tests__/` pass,
      updated to the new layout, with `npm test` in `ui/osaan-ui`.
- [ ] The accessibility gate passes for My skills in every state it scans.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
