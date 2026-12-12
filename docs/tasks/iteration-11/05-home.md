# Task 05: Home

- **Status:** needs-refinement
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
- Data the BFF does not serve yet becomes a new task, as the iteration
  decided.

## Constraints

- [Task 01](01-design-task-skill.md)'s skill runs this task, in
  [task 04](04-app-shell.md)'s shell.

## Open questions

- The two widths (agenda item 1).

## Acceptance criteria

- [ ] The PO chose a direction, quoted here.
- [ ] The e2e test `home page offers sign-in with Keycloak` still passes,
      and a new one proves that `mikko`, signed in, sees the chosen
      content rather than the sign-in offer. Both pass in
      `make cluster-verify`.
- [ ] The accessibility gate passes for home, signed out and signed in.
- [ ] `make verify` is green.
