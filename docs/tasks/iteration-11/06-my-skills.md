# Task 06: My skills

- **Status:** in-progress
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

- [x] The PO chose a direction, quoted here. PO, 2026-12-15: "I like the A
      best, but I noticed that Osaamisesi has changed a little: before it
      showed immediately what the skill would change when you hovered over
      skill. Now you have to click the skill and it opens new accordion or
      panel to select rating. Can the previous functionality be restored, or
      is it problematic for accessibility? If not, I want exactly the same
      functionality but in left side panel"
- [ ] The e2e test `a saved competence and its new rating survive a
      reload` and the keyboard flow "rate and save a skill" pass in
      `make cluster-verify`.
- [ ] The component tests in `src/components/competences/__tests__/` pass,
      updated to the new layout, with `npm test` in `ui/osaan-ui`.
- [ ] The accessibility gate passes for My skills in every state it scans.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
