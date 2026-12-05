# Task 04: Admin UI: confirmed deletes, recovery from an expired sign-in, 404 for non-admins

- **Status:** needs-refinement
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-1

## Why

Four defects in the admin UI each lose data or leave the admin stuck:

- **One click deletes a skill everywhere.**
  `frontend/src/skill/components/SkillList.tsx:89-96` calls
  `remove.mutate` on the trash icon, with no confirmation, and does not
  disable the button while the delete runs. skill-catalog then publishes
  `SkillDeletedEvent`, and every profile loses its rating of that skill. A
  misclick on Java wipes Java from 7 profiles, and a double click sends two
  deletes.
- **An expired sign-in looks like a valid one.** `backend/src/routes/login.js:25`
  answers `/api/user` from `req.oidc.isAuthenticated()`, which in
  express-openid-connect 3.4 only checks for ID-token claims. After
  Keycloak's 30-minute idle timeout, `backend/src/middleware/token.js`
  fails to refresh and every API call answers 401. The frontend has no
  global 401 handling, so it keeps showing "Kirjaudu sisään jatkaaksesi"
  ("Sign in to continue") next to a sign-out button, and only signing out by
  hand recovers.
- **A non-admin gets a blank page.** The BFF only checks for a session
  (`backend/src/middleware/auth.js:9-12`), and `RequireRole.tsx:25-27`
  renders `null`. The same happens when `/api/user` fails. The e2e test "a
  user without the admin role is refused the skills page" pins the blank
  page.
- **An empty page can trap the admin.** `SkillList.tsx:45` shows "Ei
  osaamisia" ("No skills"), with no table or pagination, whenever the
  current page is empty. Deleting the last skill on page 2, or opening
  `?page=99`, traps the admin there.

## Scope

- Deleting a skill asks for confirmation in a dialog. The dialog names the
  skill and says that every profile loses it. The button is disabled while
  the delete is pending.
- `/api/user` reports signed out when the tokens can no longer be renewed.
  A 401 from any API call sends the user to sign in again.
- A signed-in user without the ADMIN role sees a 404 page on every route,
  and every `/api/*` call except sign-in and sign-out answers them 404.
  A failed `/api/user` shows a translated error with a retry, never a blank
  page.
- The empty state shows only when there are no skills at all. A page past
  the end moves to the last page that has skills.
- All new texts are in the Finnish and English locales.

## Constraints

- **404, not "no access".** Decided by the PO at refinement: "Show 404 not
  found page when user does not have right to see the page. Reasoning: we
  don't want user even know that this page exists if she has no right to
  see it." The BFF answers 404 problem+json, and the SPA renders the same
  404 page it shows for an unknown route. skill-catalog-service keeps
  answering 403: the rule is for what a browser user sees.
- The ADMIN check sits in the BFF, using the roles in the access token, so
  it holds even if the SPA is bypassed. skill-catalog's own
  `hasRole("ADMIN")` stays.
- The e2e test for a user without the role changes to expect the 404 page.

## Open questions

**None.**

## Acceptance criteria

- [ ] Frontend tests: the trash icon opens a dialog naming the skill;
      cancel sends no request; confirm sends one DELETE even on a double
      click. Deleting the last row on page 2 shows page 1's skills. They
      fail today. `npm test` in `ui/osaan-admin-ui/frontend`
- [ ] Backend tests: after a failed refresh, `/api/user` reports
      `authenticated: false`; a signed-in non-admin gets 404 from
      `/api/v1/skills` and the upstream receives nothing. They fail today.
      `npm test` in `ui/osaan-admin-ui/backend`
- [ ] A frontend test: a 401 from a skills query sends the user to sign in.
      `npm test` in `ui/osaan-admin-ui/frontend`
- [ ] `make cluster-verify COMPONENTS=osaan-admin-ui,osaan-admin-backend`
      passes the admin e2e workflow, whose non-admin test now expects the
      404 page
