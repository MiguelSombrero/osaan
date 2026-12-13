# Task 05: Home

- **Status:** in-progress
- **Kind:** design
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-4

## Why

Home is the first page a user sees, and today it shows the same marketing
hero whether or not the user is signed in: a headline, a sign-in or "go to
my skills" button, and three feature cards. A signed-in user gains nothing
from it but one link.

## Scope

- **Signed out:** what Osaan is and how to sign in.
- **Signed in:** what the user sees first, built from data the BFF already
  serves, such as the user's own profile and, for a manager, the watches.
  The directions decide what that is.
- Data the BFF does not serve yet is built in this task, service changes
  included. PO, 2026-12-13: "Yes, build in task".

## Constraints

- [Task 01](01-design-task-skill.md)'s skill runs this task, in
  [task 04](04-app-shell.md)'s shell.
- The widths, the criteria axe cannot see, the look at the built page on
  `make preview` and the recorded choice follow
  [task 01's constraints](01-design-task-skill.md#constraints).

## Open questions

**None.**

## Acceptance criteria

- [ ] The PO chose a direction, quoted here.
- [ ] The e2e test `home page offers sign-in with Keycloak` still passes,
      and a new one proves that `mikko`, signed in, sees the chosen
      content rather than the sign-in offer. Both pass in
      `make cluster-verify`.
- [ ] The accessibility gate passes for home, signed out and signed in.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
