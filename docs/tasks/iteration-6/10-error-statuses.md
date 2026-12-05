# Task 10: Errors keep their status and meaning end to end

- **Status:** needs-refinement
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-3

## Why

**osaan-ui throws the status away.**
- `ui/osaan-ui/src/lib/server-api.ts:40-43` (`fetchWithAuth`) throws a
  plain `Error` on any non-2xx. It reads `message` from the body, while the
  services answer with a ProblemDetail (`title`, `detail`).
- Seven route handlers copy the same catch block, which answers 500 with
  `{error, details}`, and `orval/mapping.ts` declares only 400 and 500.
- `src/api/fetcher.ts` then shows "API error: Internal Server Error" to the
  user.
- Failed deletes and rating changes in
  `src/components/competences/competence-profile-panel.tsx` show nothing
  at all.
- Retries: the QueryClient retries 4xx three times, about 7 s, before
  showing an error.

**osaan-core hides or leaks.**
- `GlobalControllerExceptionHandler.java:29-46` turns every downstream
  `HttpClientErrorException`, 401 and 403 included, into 400.
- It puts `ex.getMessage()` in every 500's `detail`. That can be a SQL
  statement and constraint name, an entity dump, or an internal URL with a
  response body.
- `AdminSkillController.java:37` has no `@Valid` and `SkillDto` no
  constraints, so `{"name":""}` reaches `SkillName` and becomes 500.
- A duplicate skill name, a duplicate employee email, a competence POST
  listing the same skill twice, and two concurrent saves of one skill all
  answer 500 instead of 400 or 409.

**What the user sees:**
- A token revoked in Keycloak: the service answers 401, the BFF 500, and
  the user is never sent to sign in.
- A competence deleted in another tab: 500 instead of 404.
- A failed save: English technical text in a Finnish UI.

## Scope

- osaan-ui:
  - `fetchWithAuth` raises an error that carries the service's status and
    ProblemDetail.
  - One shared route helper (validation, call, error mapping) replaces the
    seven copied catch blocks:
    - 4xx passes through;
    - a 401 becomes the BFF's sign-in response;
    - a 5xx, an unreachable service or a timeout becomes 502 or 503.
  - The mapping declares the real statuses, and the client is regenerated.
  - The UI shows a translated message per status, never server text,
    including for failed deletes and rating changes.
  - Queries retry only on 5xx and 503.
- osaan-core:
  - A 500 carries a fixed text, and its stack trace is logged on the
    server.
  - No downstream message reaches `detail`.
  - A downstream 401 or 403 is not turned into 400.
  - Invalid input answers 400 and an integrity conflict 409, documented in
    the exports.
- skill-catalog validates the create request (non-blank, at most 50
  characters), matching the admin UI's form.
- competence-profile-service de-duplicates a POST's skills, and saves
  one competence per employee and skill without a 500 under concurrency.

## Constraints

- **ProblemDetail to the browser.** Decided by the PO at refinement
  ("ProblemDetail"). osaan-ui's routes answer `application/problem+json`
  with the real status, the same contract the services and the admin
  backend use. The `{error, details}` body is gone.
- The `osaan-ui/CLAUDE.md` conventions apply: route handlers validate with
  the generated schemas, and tests assert on the Finnish text.
- Task [03](03-bff-path-parameters.md) lands first. Its 400s move to this
  contract here, if they were written before it.

## Open questions

**None.**

## Acceptance criteria

- [ ] Route-handler tests in osaan-ui: a service 404 answers 404, a 401
      answers the sign-in response, an unreachable service answers 503,
      each as problem+json. `auth-failures.test.ts`'s test pinning 500 is
      replaced. They fail today. `npm test` in `ui/osaan-ui`
- [ ] A component test: a failed competence delete shows the translated
      Finnish error. It fails today. `npm test` in `ui/osaan-ui`
- [ ] Service tests: `POST /v1/admin/skills {"name":""}` answers 400; a
      duplicate skill answers 409; a 500's body contains none of the
      exception's message; a downstream 403 is not answered as 400. They
      fail today. `(cd microservices && ./mvnw verify)`
- [ ] An IT: a competence POST listing one skill twice saves one row and
      answers 2xx. It fails today. Same command
- [ ] `make cluster-verify` passes the osaan-ui e2e workflow
