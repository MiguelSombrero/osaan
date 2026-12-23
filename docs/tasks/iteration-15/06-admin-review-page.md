# Task 06: A page for added skills in the admin UI

- **Status:** needs-refinement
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

## Open questions

1. **Is this a design task, with mockups to choose from?** Recommended: no.
   It is the Skills page's table with two more actions, and you look at it on
   `make preview`. Yes, if you want to compare, for example, a table with
   editing in the row against a dialog.
2. **What does a row show besides the name?**
   - Who added it and when: helps to ask the person, but puts a name beside a
     rejection, and the service then has to look names up.
   - How many employees have it: shows what a rejection removes, but lives in
     competence-profile-service, which the admin UI does not call today.

   Recommended: the name and the date it was added, to start with.
3. **How is a name edited?** Recommended: "Approve" and "Reject" on the row,
   and "Edit" opening a dialog with the name and "Approve". The common case
   then stays one click.
4. **Does the navigation show how many are waiting?** Recommended: yes, a
   number beside the link, as nothing else tells an admin there is work.
5. **What does the Skills page show of unapproved skills?** Recommended: they
   are in the list, marked as waiting, so that a search there explains why a
   name is taken. The alternative leaves them out.
6. **What is the page called?** Suggested: "Ehdotetut osaamiset" and
   "Suggested skills".
7. **Approve or reject several at once?** Recommended: not now.

## Acceptance criteria

- [ ] An e2e test adds a skill as a user would, then as `anna` edits its name
      and approves it, and finds it under the new name on the Skills page. A
      second one rejects a skill and finds it gone from the profile of the
      user who had it. Both pass with `make e2e-preview APP=osaan-admin-ui`,
      or in `make cluster-verify` where the preview lacks a service they need.
- [ ] Component tests cover approving, editing and rejecting, a taken name, a
      decision already made, a failed request and the empty list, with
      `npm test` in `ui/osaan-admin-ui/frontend`.
- [ ] The accessibility gate scans the page, the edit and the confirmation at
      both widths and passes, with the same command as the e2e tests.
- [ ] A keyboard-only e2e run approves one skill and rejects another, and the
      focus lands on something useful after each.
- [ ] `make verify` is green.
