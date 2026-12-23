# Task 10: Show the growth of each skill on the profile

- **Status:** needs-refinement
- **Kind:** design
- **Iteration:** [15](../iteration-15.md)
- **Covers:** DW-9

## Why

A profile shows each skill's level today and nothing of how it got there. The
PO's example: someone saves Python 3/5, updates it to 4/5 a year later, and
that step should be visible. Managers want to follow how their people grow or
decline, and users their own progress.

## Scope

- The user's own profile page shows how each skill's level has changed and
  when.
- A manager sees the same on a colleague's profile page. A plain user sees the
  page of [task 03](03-colleague-profile-page.md) unchanged, without a hint
  that there is more.
- Growth and decline are both shown, and told apart without colour alone.
- A skill that has never changed, one with a single change and one with many
  each look right, as do loading and a failed load, which leaves the skills
  themselves in place.
- Phone and desktop widths, and all text in Finnish and English.
- The BFF routes with their rows in `orval/mapping.ts`.

## Constraints

- [Tasks 03](03-colleague-profile-page.md) and
  [09](09-record-rating-history.md) have merged.
- PO, 2026-12-22: "How the growth is showed is a design task. It could be
  diagram or plain text and icons etc."
- The [design-task skill](../../../.claude/skills/design-task/SKILL.md) runs
  this task. The three directions differ in how growth is shown, for example
  a small line or step chart per skill, text with an arrow ("3 → 4, March
  2026"), or a timeline of all changes.
- Whatever a diagram shows can also be read as text, by a screen reader too.
- The BFF checks who may see the history on the server, as the manager routes
  do. Hiding it in the browser is not enough.
- The page keeps the profile layout chosen in
  [iteration 11 task 09](../iteration-11/09-profile.md) and follows
  [docs/design.md](../../design.md).

## Open questions

1. **Always visible, or opened per skill?** Recommended: a short sign on each
   row, such as an arrow with the last change, and the full history when the
   row is opened. The list stays easy to scan with 15 skills or more.
2. **Which period matters?** Recommended: everything, with the latest change
   first or most prominent. The alternative is a choice such as "last 12
   months".
3. **How is decline shown?** Recommended: as neutrally as growth, without red
   or warning words, since lowering a rating is honest.
4. **May a chart library be added?** Recommended: no. A few steps between 1
   and 5 can be drawn as SVG by hand, and osaan-ui has no chart library today.
5. **Does My skills show it too?** Recommended: no, only the profile, as you
   asked. My skills is for editing.
6. **Should managers see growth across people,** for example in Find talent or
   on a project's page? Recommended: not in this task. If you want it, it is
   an idea for iteration 16.

## Acceptance criteria

- [ ] The PO chose a direction, quoted here
- [ ] An e2e test changes a rating as a plain user and finds the change on
      their own profile, a manager finds a seeded change on a colleague's
      profile, and another plain user finds none there, with
      `make e2e-preview`.
- [ ] Route handler tests show that a plain user asking for someone else's
      history is refused before a service is called, with `npm test` in
      `ui/osaan-ui`.
- [ ] Component tests cover growth, decline, no change, many changes and a
      failed load, with `npm test` in `ui/osaan-ui`.
- [ ] The accessibility gate scans the user's own profile and a colleague's as
      a manager, with a history open, at both widths, and passes with
      `make e2e-preview`.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
