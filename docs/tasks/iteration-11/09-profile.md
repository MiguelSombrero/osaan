# Task 09: Profile

- **Status:** in-progress
- **Kind:** design
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-4, DW-5

## Why

A signed-in user cannot see the name, email and roles Osaan holds for
them. The name and email live in `employee-service`, and they are what a
manager sees in Find talent. `employee-service` refreshes them from the
caller's token when the caller reads their own record
(`GET /v1/employees/{keycloakId}`). The roles live in the Keycloak access
token. osaan-ui already has `EMPLOYEE_API_URL` in its configuration but
calls nothing in `employee-service`, and `orval/mapping.ts` maps none of
its operations.

A user who has never saved a competence has no employee record:
`competence-profile-service` creates it on the first save, and
`GET /v1/competences` answers `employee: null` until then.

## Scope

- **A page at `/profile`** with the user's name, email, roles and
  competences, in a layout the PO chooses. Read-only: Keycloak owns the
  name, email and roles, and the page says so. The competences are the
  user's own, from `GET /api/competences/me`, listed best first and not
  editable here (My skills edits them).
- **Roles are private.** Name, email and competences are what the page
  will show to any signed-in user once profiles are public; the roles only
  to the user themselves. Viewing another person's profile is not in this
  task.
- **Reached from the user menu** of [task 04](04-app-shell.md)'s shell.
- **Roles shown in words** the user understands, in Finnish and English,
  read from the access token the BFF holds (`realmRolesFromAccessToken`).
- **A route handler for the user's own record**, `GET /api/employees/me`,
  mapped in `orval/mapping.ts` to `GET /v1/employees/{keycloakId}` with
  the signed-in user's id from the session, so no id is in the browser's
  path. It answers the record and the roles.
- **A user without an employee record** sees the name and email of the
  session and the empty competences state. There is no note about when
  Osaan stores them.

## Constraints

- PO, 2026-12-16, on the page's content: "Users competences, not yet
  editable. Profile pages will be public to anyone so it is the place for
  someone else to see what are the users competences. Name and email are
  also public, but roles is not. Roles should be visible only to user
  itself." Public pages are for "Any signed-in user" and are a later task.
- PO, 2026-12-16, on the no-record note: "Drop the note".

- [Task 01](01-design-task-skill.md)'s skill runs this task.
- Decided before refinement: the profile is minimal, the user's basic
  information, easy to find.
- Keycloak tokens never leave the server, as everywhere in osaan-ui.
- **The name and email come from the employee record**, which is what
  managers see in Find talent, and reading it refreshes it from Keycloak.
  The session's are shown only when there is no record. PO, 2026-12-12:
  "Employee record, else session".
- The widths, the criteria axe cannot see, the look at the built page on
  `make preview` and the recorded choice follow
  [task 01's constraints](01-design-task-skill.md#constraints).

## Open questions

**None.**

## Acceptance criteria

- [x] The PO chose a direction, quoted here. PO, 2026-12-16: "I like the top
      bar of B but otherwise A. Make prototype D with As layout but name and
      email as in B", then "I choose D, go ahead and build it" (D: a plum
      band with the avatar, name and email; below it the private roles on
      the left and the competences, best first, on the right; the skills
      first on a phone).
- [ ] An e2e test signs in as `mikko`, opens the profile from the user
      menu, and finds "Mikko Virtanen", `mikko.virtanen@example.com`, both
      his roles and his competences. It passes in `make cluster-verify`.
- [ ] Route handler tests prove the handler reads the signed-in user's own
      record and answers 401 without a session. A component test proves a
      user without a record sees the session's name and email and the
      empty competences state. They run with `npm test` in `ui/osaan-ui`.
- [ ] The accessibility gate scans the profile and passes.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
