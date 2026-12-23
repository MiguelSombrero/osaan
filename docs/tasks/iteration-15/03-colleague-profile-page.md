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

## Open questions

1. **Reuse the chosen profile layout, or design again?** Recommended: reuse.
   Without the roles card only the skills card is left, so three mockups
   would differ little. The alternative makes this a design task.
2. **What is the link: the name, or the whole row?** Recommended: the name
   alone, as you asked. It reads well in a screen reader's list of links, and
   leaves the skill free to link somewhere later.
3. **Do names elsewhere link too?** Find talent's results and a project's
   people show names to managers. Recommended: yes, both, in this task, since
   the page is the same. The risk is that leaving Find talent loses "Tiimini",
   which lives in the page's memory, so a link there would open a new tab or
   wait.
4. **What happens when a person opens their own address,** for example from a
   shared link? Recommended: they see the page as colleagues see it, with a
   link to their own profile. The alternative is to redirect to `/profile`.
5. **Is there a way back?** Recommended: the browser's back button alone, as
   the page can be reached from several places.

## Acceptance criteria

- [ ] An e2e test signs in as a plain user, opens a colleague's profile from a
      name on the home page and finds their name, email and competences and no
      roles, with `make e2e-preview`.
- [ ] Component tests cover no competences, an unknown person and a failed
      load, with `npm test` in `ui/osaan-ui`.
- [ ] The accessibility gate scans the page at both widths and passes, with
      `make e2e-preview`.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
