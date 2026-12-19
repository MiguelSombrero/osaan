# Task 07: Sign-in failure, error and not-found pages

- **Status:** in-progress
- **Kind:** design
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-5

## Why

The admin UI's pages for what is not ordinary are bare MUI alerts and
text inside the shell:

- **Sign-in failed:** when Keycloak's callback fails, the backend sends
  the browser to `?signin=failed`, and `RequireAdmin` shows a red alert
  "Kirjautuminen epäonnistui. Yritä uudelleen." and a sign-in button.
- **Session check failed:** when `/api/user` fails, the same place shows
  the API error alert and a "Yritä uudelleen" button.
- **Something broke:** `ErrorBoundary` shows an alert with a retry
  button, and the top bar and navigation go with it, as the boundary
  wraps the whole shell.
- **Not found:** `NotFoundPage` shows "Sivua ei löytynyt" and one line,
  with no way back. A signed-in user without the ADMIN role sees it on
  every address, so that they cannot tell the admin UI exists.

## Scope

- The four states above restyled to the chosen identity, in a layout the
  PO chooses, with links that are links and buttons that are buttons.
- The not-found page offers a way back to Skills for an admin, and
  nothing that reveals the admin UI to a non-admin.
- What each page says is reviewed as UX copy: what happened and what the
  user can do.

## Constraints

- Iteration 11's [task 01](../iteration-11/01-design-task-skill.md)'s
  skill runs this task, in [task 05](05-app-shell.md)'s shell.
- A non-admin still sees the 404 page on every route, and the backend
  still answers them 404.
- After a failed sign-in the page never signs in by itself, which could
  loop.
- Keycloak's own sign-in page is not in scope, as in
  [iteration 11](../iteration-11.md#tasks).
- **A non-admin's 404 page offers sign-out only**, beside the message:
  nothing that reveals the admin UI and no new configuration. PO,
  2026-12-12: "Sign-out only".
- A page's error is caught inside the shell, so the header and sign-out
  stay, and the outer boundary stays for an error in the shell itself.
  Settled at refinement, 2026-12-12.
- The widths, the criteria axe cannot see, the look at the built page on
  [task 02](02-admin-ui-preview.md)'s preview and the recorded choice
  follow [task 04's constraints](04-accessibility-gate.md#constraints)
  and [iteration 11 task 01's](../iteration-11/01-design-task-skill.md#constraints).

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-19: "Direction A" (osaan-ui's StatusPage: one centred card with an icon, the title, one message and the actions; preference before round one: "Follow osaan-ui's StatusPage").
- [ ] Component tests prove what an admin and a non-admin each see on the
      not-found page, and that the sign-in failure offers sign-in without
      starting it. They run with `npm test` in
      `ui/osaan-admin-ui/frontend`.
- [ ] The e2e test `a user without the admin role sees the 404 page`
      finds the new page's heading, and passes in `make cluster-verify`.
- [ ] The accessibility gate scans the sign-in failure and the not-found
      page, and passes.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
