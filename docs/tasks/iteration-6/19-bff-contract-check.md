# Task 19: osaan-ui's calls to the services checked against their specs

- **Status:** needs-refinement
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-4

## Why

The browser contract is guarded from end to end: the controller, the
export test, the committed spec, then the Orval drift check
([architecture](../../architecture.md), Key decisions). osaan-ui's route
handlers then call the services with hand-written paths and query names.
For example, `src/app/api/employees/search/route.ts:20-24` builds
`skillName` and `rating` by hand. Their tests mock `fetchWithAuth` and
compare against a hard-coded path, so nothing checks those calls against
the spec.

Example: competence-profile renames `rating` to `minRating`. The export
updates and `generate:client` regenerates, and type-check and tests all
pass. The BFF keeps sending `rating`, which the service ignores, so the
manager search returns everyone regardless of rating, and no check fails.

## Scope

- Every osaan-ui call to a service uses the operation's path, method and
  parameter names from the service's committed spec, and a mismatch fails
  `make verify`.

## Constraints

- **osaan-ui only.** The admin backend becomes a pass-through proxy in
  [task 13](13-admin-bff-proxy.md), so the admin UI's browser contract is
  its service contract, already guarded.
- The preferred way is a server-side Orval target, generated from the
  services' specs, whose typed functions the route handlers call. A test
  that matches each handler's upstream call against the committed spec is
  the fallback if the generated client cannot fit `fetchWithAuth`'s token
  handling. Either one is a check that two places agree, which no cheaper
  check catches.
- Follows [task 14](14-osaan-ui-bff.md), which changes the routes.

## Open questions

**None.**

## Acceptance criteria

- [ ] Renaming a query parameter in a committed service spec (tried on the
      branch, then reverted) makes `make verify COMPONENTS=osaan-ui` fail,
      naming the route handler's call. Today it passes
- [ ] Every route handler's upstream call goes through the checked contract.
      `npm test` and `npm run generate:client` with no drift, in
      `ui/osaan-ui`
- [ ] `make cluster-verify` passes the osaan-ui e2e workflow
