# Task 03: BFF path parameters cannot escape their route

- **Status:** needs-refinement
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-1

## Why

Both backends-for-frontend paste a decoded path parameter into the upstream
URL:

- `ui/osaan-ui/src/app/api/subscriptions/[id]/route.ts:10-16` and
  `src/app/api/competences/[employeeId]/[competenceId]/route.ts` build
  `` `${serviceUrl}/v1/…/${id}` ``;
- `ui/osaan-admin-ui/backend/src/routes/adminSkills.js:18` builds
  `` `/v1/admin/skills/${req.params.id}` ``.

Express 5 and Next.js both decode `%2F` and `%3F` in path parameters, and
the outgoing request then resolves `..`. Two reviewers confirmed this by
running each framework's own matcher. For example,
`DELETE /api/v1/admin/skills/..%2F..%2Factuator%2Fhealth` reached the
upstream as `DELETE /v1/actuator/health`, and
`/api/subscriptions/..%2F..%2Fv1%2F…` reaches any path and query on
competence-matching-service.

So any signed-in user can send DELETE or PATCH, with their own token, to any
path on those services, skipping the BFF's allowlist and its request
validation. The impact today is limited, because actuator is on another
port, but it grows with every endpoint.

osaan-ui also generates `DeleteSubscriptionParams`,
`DeleteCompetenceParams` and `UpdateCompetenceRatingParams` and never
uses them. That breaks `ui/osaan-ui/CLAUDE.md`'s rule that route handlers
validate their requests.

## Scope

- Every path parameter in both BFFs is validated before the upstream call:
  osaan-ui with the generated Zod params schemas, the admin backend as a
  UUID. An invalid one answers 400 problem+json and never reaches a
  service.
- The validated value is still `encodeURIComponent`-ed into the URL.

## Constraints

- Task [13](13-admin-bff-proxy.md) later replaces the admin backend's
  routes with one proxy. That proxy keeps this guarantee, and its tests
  keep this task's test case.
- The 400 body follows the contract decided in
  [task 10](10-error-statuses.md) (ProblemDetail). If task 10 has not
  landed yet, use the handler's current 400 shape, and task 10 converts it.

## Open questions

**None.**

## Acceptance criteria

- [ ] Route-handler tests in osaan-ui send an encoded `../` and a non-UUID
      id to `subscriptions/[id]` (DELETE) and `competences/…/[competenceId]`
      (DELETE, PATCH), and assert 400 with no upstream call. They fail
      today. `npm test` in `ui/osaan-ui`
- [ ] A backend test in the admin UI asserts that
      `DELETE /api/v1/admin/skills/..%2F..%2Factuator%2Fhealth` answers 400
      and the stand-in upstream receives nothing. It fails today. `npm test`
      in `ui/osaan-admin-ui/backend`
- [ ] `make verify` passes
