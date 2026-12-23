# Task 03: A colleague's profile page, opened from home

- **Status:** needs-refinement
- **Iteration:** [15](../iteration-15.md)
- **Covers:** DW-2

## Why

"Colleagues' latest updates" names people as plain text. A reader who gets
curious about a colleague's new skill cannot see what else they know. Only
`/profile` exists, and it shows the signed-in user.

## Scope

- A page for one colleague's profile: name and email in the title band and
  the competences below, best first. No roles card, and no links to edit or
  choose skills.
- Each name in "Colleagues' latest updates" is a link to that person's page.
- Names among a project's people and in Find talent's results link there too.
  From home a manager reaches only the people of the latest seven updates.
- Loading, no competences, unknown person and failed load each have their own
  state, in Finnish and English.
- `/profile` stays the user's own page, roles included.

## Constraints

- [Task 02](02-read-a-colleagues-profile.md) has merged.
- The page takes the profile layout the PO chose in
  [iteration 11 task 09](../iteration-11/09-profile.md), and its header and
  skills card.
- [docs/design.md](../../design.md) binds the page, and its Profile rule is
  brought up to date.
- PO, 2026-12-23: the layout is reused as it is, without new mockups.
- The name alone is the link, not the row, as the PO set the scope.
- PO, 2026-12-23: Find talent's links open in a new tab, because its search
  and "Tiimini" live only in the open page. The link says so, to a screen
  reader too.
- PO, 2026-12-23: a person who opens their own address sees the page as
  colleagues see it, with a link to `/profile`.
- PO, 2026-12-23: no back link; the browser's back button is enough.

## Open questions

**None.**

## Acceptance criteria

- [ ] An e2e test signs in as a plain user, opens a colleague's profile from a
      name on the home page and finds their name, email and competences and no
      roles, with `make e2e-preview`.
- [ ] An e2e test opens a profile as a manager from a project's people and from
      Find talent, where the search and the team are still there afterwards,
      with `make e2e-preview`.
- [ ] Component tests cover no competences, an unknown person, a failed load
      and the user's own address, with `npm test` in `ui/osaan-ui`.
- [ ] The accessibility gate scans the page at both widths and passes, with
      `make e2e-preview`.
- [ ] `make verify` is green.
