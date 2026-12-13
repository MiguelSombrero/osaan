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

Home is a cover page: it links to the pages where things are done, and
adds nothing itself.

- **Sign-in lands on home:** signing in from home or the top bar stays
  here; a deep link to a protected page still returns there. PO,
  2026-12-13: "when user logs in UI redirects him to the My skills page. I
  want user to stay in the Home page."
- **Signed out:** as before, except that the sign-in button no longer
  names Keycloak. PO, 2026-12-13: "remove "keycloak" from the sign in
  button: user does not care what the technology behind is".
- **Signed in,** in the title band: a greeting by first name and, at the
  right edge, an orange button to My skills with an arrow.
- **Colleagues' recent updates,** for every signed-in user: who rated which
  skill, at what level and when, newest first, without the viewer's own.
  PO, 2026-12-13, on who sees them: "Everyone, with names".
- **The manager's watches** ("Tilauksesi"), for a manager only: the skill,
  its level as segments, the number of people who match it now, and a link
  to Subscriptions. Who they are belongs to
  [task 08](08-subscriptions.md).
- Data the BFF does not serve yet is built in this task, service changes
  included. PO, 2026-12-13: "Yes, build in task". For this design that is
  when a competence was last rated, and the list of recent ratings.

## Constraints

- [Task 01](01-design-task-skill.md)'s skill runs this task, in
  [task 04](04-app-shell.md)'s shell.
- The widths, the criteria axe cannot see, the look at the built page on
  `make preview` and the recorded choice follow
  [task 01's constraints](01-design-task-skill.md#constraints).

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-13: "This is the
      one and with button placement 3."
- [ ] The e2e test `home page offers sign-in with Keycloak` still passes,
      and a new one proves that `mikko`, signed in, sees the chosen
      content rather than the sign-in offer. Both pass in
      `make cluster-verify`.
- [ ] The accessibility gate passes for home, signed out and signed in.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
