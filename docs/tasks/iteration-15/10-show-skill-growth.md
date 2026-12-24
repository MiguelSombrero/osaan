# Task 10: Show the growth of each skill on the profile

- **Status:** in-progress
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
- The user reads beside their own history that managers see it too.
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
- PO, 2026-12-23: each row shows a short sign of the last change, and the full
  history opens per skill. The directions explore how both look.
- PO, 2026-12-23: the whole history is shown, without a period to choose.
- PO, 2026-12-23: decline is shown as neutrally as growth, without red or
  warning words.
- PO, 2026-12-23: no chart library. What is drawn is SVG made by hand.
- PO, 2026-12-23: only the profile shows it, not My skills. Growth across
  several people is not in this iteration.
- PO, 2026-12-23: the user's own profile says beside the history that managers
  see it too.
- The history keeps [one entry a day](09-record-rating-history.md#constraints),
  so the e2e test changes a rating last set on an earlier day and sets it back,
  which leaves no change to see.
- PO, 2026-12-24, on the mockup's row arrow: "Change this arrow to be vertical
  up when employee has at least two increases row and vertical down when at
  least two decreases. And like this 90 degrees when only one change in row".

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-24: "C it is but add
  light hover effect in Osaamiset list. No need for prototype, just build it"
  (C is the climbing vine, shown as a mockup.)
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
- [ ] `make verify` is green.
