# Task 08: Valid OpenAPI exports from every service

- **Status:** needs-refinement
- **Iteration:** [3](../iteration-3.md)
- **Covers:** DW-4

## Why

All five committed specs from the four services describe successful JSON
responses as `*/*`. Error responses often repeat the success schema,
some documented 204s carry a schema, and some protected endpoints omit
401 or 403. Four specs declare an OAuth2 scheme using fields valid for
HTTP bearer schemes. The employee-service spec omits the auth scheme even
though its production security chain protects `/v1/employees/**`.
The admin Orval config disables validation, and its fetcher handles
ambiguous content types. User UI generation depends on accurate inputs.

## Scope

- Correct the exported security schemes and per-operation security,
  success media types, empty responses and error status, media type and
  schema declarations in all five exports. Preserve the Swagger UI
  Keycloak OAuth2 authorization flow where configured.
- Give the security filter chains a shared ProblemDetail response for 401
  and 403 and document the same contract in each protected operation.
- Keep the existing deterministic springdoc export path. Extend its
  automated checks to reject invalid specs and catch response-contract
  drift with representative controller and security tests.
- Re-enable validation in the admin UI's Orval config, regenerate its
  client and check that success handling, bodyless deletes and errors
  still work. Remove the wildcard workaround if the fixed contract makes
  it redundant.

## Constraints

- Export specs from the running services with the
  [existing Maven integration tests](../iteration-1/07-openapi-export.md).
  Task 08 precedes [task 06](06-orval.md).
- Keep route paths and role requirements stable. Standardize 401 and 403
  on `application/problem+json` and preserve bearer challenges where
  applicable. Decided by the PO at refinement.

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=employee-service,skill-catalog-service,competence-profile-service,competence-matching-service`
      validates all five committed documents, checks export drift and tests
      representative response statuses, media types and body schemas
- [ ] The service tests catch a mislabeled JSON success or ProblemDetail
      and any declared body on a 204. The security tests check both 401
      and 403 bodies and media types and applicable bearer challenges
- [ ] `make verify COMPONENTS=admin-frontend` generates with validation
      enabled and checks for drift and error handling
- [ ] Cluster verification for the four services and the admin frontend
      passes the smoke, User UI and admin UI workflows on the task branch
