# Task 09: Profile

- **Status:** needs-refinement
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

- **A page at `/profile`** with the user's name, email and roles, in a
  layout the PO chooses. Read-only: Keycloak owns the data, and the page
  says so.
- **Reached from the user menu** of [task 04](04-app-shell.md)'s shell.
- **Roles shown in words** the user understands, in Finnish and English,
  read from the access token the BFF holds (`realmRolesFromAccessToken`).
- Data source and the missing-record case: agenda item 7.

## Constraints

- [Task 01](01-design-task-skill.md)'s skill runs this task.
- Decided before refinement: the profile is minimal, the user's basic
  information, easy to find.
- Keycloak tokens never leave the server, as everywhere in osaan-ui.

## Open questions

- Where the name and email come from, and what a user without an employee
  record sees (agenda item 7).

## Acceptance criteria

- [ ] The PO chose a direction, quoted here.
- [ ] An e2e test signs in as `mikko`, opens the profile from the user
      menu, and finds "Mikko Virtanen", `mikko.virtanen@example.com` and
      both his roles. It passes in `make cluster-verify`.
- [ ] Route handler tests prove the handler reads the signed-in user's own
      record and answers 401 without a session. They run with `npm test`
      in `ui/osaan-ui`.
- [ ] The accessibility gate scans the profile and passes.
- [ ] `make verify` is green.
