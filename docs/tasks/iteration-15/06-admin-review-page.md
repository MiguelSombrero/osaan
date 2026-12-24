# Task 06: A page for added skills in the admin UI

- **Status:** in-progress
- **Kind:** design
- **Iteration:** [15](../iteration-15.md)
- **Covers:** DW-4, DW-5

## Why

The admin UI has one page, Skills, which lists the catalogue and adds and
deletes. Admins need to see what users have added and decide on it.

## Scope

- A page of its own, with a link in the left navigation, that lists the skills
  waiting for a decision.
- From it an admin approves a skill, edits its name and approves it, or
  rejects it.
- The link in the navigation shows how many skills are waiting.
- The Skills page lists waiting skills too, marked. Adding a name that is
  already waiting points to this page.
- Rejecting asks for confirmation and says that the skill is removed from all
  employees.
- The outcome is announced and the skill leaves the list. A name that is
  taken, a decision another admin already made and a failed request are each
  explained.
- Empty and loading states, and all text in Finnish and English.

## Constraints

- [Task 05](05-decide-on-added-skills.md) has merged.
- The identity, widths, page size controls and outcome messages follow
  [docs/design.md](../../design.md#admin-ui) and the Skills page.
- Only admins see the page, as every admin page. Anyone else gets the 404
  page.
- PO, 2026-12-23, on whether this is a design task: "Yes, three mockups". The
  [design-task skill](../../../.claude/skills/design-task/SKILL.md) runs it. The
  directions differ in how a name is edited, for example in the row or in a
  dialog. Approving a name as it is takes one click in each.
- PO, 2026-12-23: a row shows the name and the date it was added, not who
  added it nor how many employees have it.
- PO, 2026-12-23: the page is called "Ehdotetut osaamiset" and "Suggested
  skills".
- PO, 2026-12-23: skills are approved and rejected one at a time.
- `make preview APP=osaan-admin-ui` runs skill-catalog-service alone, so its
  browser tests cannot see an employee's profile. That a rejected skill leaves
  every profile is held by [task 05](05-decide-on-added-skills.md)'s event and
  competence-profile-service's own test of receiving it.

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-24: "B, dialog"
  (B edits the name in a small dialog; approving as it is takes one click.)
- [ ] An e2e test adds a skill through the users' endpoint, then as `anna`
      finds it marked on the Skills page, edits its name and approves it, and
      finds it there under the new name without the mark. A second one rejects
      a skill and finds it gone from both pages. Both pass with `make
      e2e-preview APP=osaan-admin-ui`.
- [ ] Component tests cover approving, editing and rejecting, the number in
      the navigation, a taken name, adding a waiting name, a decision already
      made, a failed request and the empty list, with `npm test` in
      `ui/osaan-admin-ui/frontend`.
- [ ] The accessibility gate scans the page, the edit and the confirmation at
      both widths and passes, with the same command as the e2e tests.
- [ ] A keyboard-only e2e run approves one skill and rejects another, and the
      focus lands on something useful after each.
- [ ] `make verify` is green.
