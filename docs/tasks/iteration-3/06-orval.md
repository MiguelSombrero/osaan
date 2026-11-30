# Task 06: The User UI generates its API code with Orval

- **Status:** needs-refinement
- **Iteration:** [3](../iteration-3.md)
- **Covers:** DW-4

## Why

The Next.js routes and browser code share hand-written API types and Zod
schemas. The Vitest MSW handlers echo those shapes separately. The four
services already commit their OpenAPI exports, and the admin frontend
generates its API code from them. Several browser routes differ from the
service routes. For example, the UI reads `/api/competences/{employeeId}`
while the service reads `/v1/competences` for the authenticated user.
The unused `employeeApi.createEmployee` wrapper calls a Next.js handler
that forwards to `/v1/admin/employees`, but the employee service advertises
and implements `POST /v1/employees`.

## Scope

- Generate and commit API types and Zod schemas from the exported specs
  for the operations the User UI consumes. Generate browser fetch
  functions, TanStack Query hooks and MSW handlers through an explicit
  mapping from those operations to existing Next.js API routes. Replace
  the duplicate API types, request schemas, hooks and mocks.
- Preserve the Next.js backend-for-frontend, authenticated upstream
  requests, client cache invalidation and localized form validation.
  Adapt generated schemas where the browser's query or form shape
  differs from the upstream contract.
- Use generated MSW handlers in tests, with explicit data overrides for
  assertions. Keep the test boundary at the API its callers use.
- Remove the unused `POST /api/employees` route and client method.
- Add generation and drift detection to the User UI verification gate.
  Select the User UI for verification when an input spec changes.
  Document regeneration alongside the app's test commands.

## Constraints

- Orval and committed generated output follow the
  [architecture decision](../../architecture.md#key-decisions) and
  [iteration 2 task 05](../iteration-2/05-orval.md). Input validation
  relies on [task 08](08-valid-openapi.md).
- The User UI already uses Zod 4. Use Orval's
  [Zod generation](https://orval.dev/docs/guides/zod/) for the request
  schemas and verify compatibility with the app's MSW version.
- The browser continues to call same-origin Next.js APIs. Keycloak tokens
  and service URLs stay on the server.
- Generate the browser API code against the existing Next.js paths using
  an explicit mapping from the service specs. Decided by the PO at
  refinement.
- Drop employee creation from the User UI API. Automatic employee
  provisioning continues through competence-profile-service. Decided by
  the PO at refinement.

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=osaan-ui` generates from validated specs
      and finds no drift. Changing a consumed spec without regenerating
      fails the gate, and the changed-file selector includes the User UI
- [ ] The User UI tests use generated contracts and mocks and still
      exercise localized validation, invalid inputs being rejected before
      forwarding, and cache invalidation on writes. A generated hook and
      its MSW handler use the same existing Next.js API URL
- [ ] `make cluster-verify COMPONENTS=osaan-ui` passes, including skill
      search, profile writes, manager search and subscription writes
- [ ] The generated browser client has no employee-create operation,
      `POST /api/employees` is absent, and `GET /api/employees/search`
      still works
