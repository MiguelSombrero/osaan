# Task 16: Service calls bounded in time and batched

- **Status:** needs-refinement
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-3

## Why

**No timeouts.**
- `competence-profile-service/…/infrastructure/client/CompetenceIntegration.java:34-47`
  builds its RestClient with no timeouts.
- The repository sets no `spring.http.clients.*` timeout, and httpclient5
  has no response timeout by default.
- osaan-ui's `src/lib/server-api.ts:35` calls `fetch` with no `signal`, so
  it waits up to undici's 300 s default.
- Each service has 25 Tomcat threads (`osaan-defaults.yaml:10-12`). So a
  hung skill-catalog or employee-service ties up competence-profile, and
  osaan-ui requests hang with it.

**The resilience setup does little.**
- `resilience4j.timelimiter.competence` (`application.yaml:49-52`) is dead:
  no `@TimeLimiter` uses it, and a TimeLimiter only applies to async
  methods.
- Only `getEmployees` has a retry and a circuit breaker. The breaker
  records only `InternalServerError`, so a refused connection or a hang
  never opens it.
- Its fallback returns `List.of()`, so when employee-service is down, a
  manager's search answers 200 with no results, which looks like "nobody
  knows Java".

**N+1 calls.** `CompetenceService.java:85-89` (`getProfile`) makes one
sequential `GET /v1/skills/{id}` per competence. `saveCompetences` makes
one catalog call and one database query per item, and search calls
employee-service even when nothing matched. A 10-competence profile costs
11 sequential HTTP calls per page view.

## Scope

- Every service-to-service call has a connect timeout and a read timeout.
  So does every osaan-ui call to a service. A timeout surfaces as 503, per
  [task 10](10-error-statuses.md)'s mapping.
- The circuit breaker counts refused connections and timeouts. When it is
  open, the call fails visibly (503), and never returns an empty result.
  The dead TimeLimiter configuration is gone.
- Reading a profile fetches its skills with one batched catalog call.
  Saving looks up the employee's existing competences with one query.
  Search skips employee-service when nothing matched.

## Constraints

- The batch lookup is a new skill-catalog operation in its committed
  OpenAPI export (for example `GET /v1/skills?ids=…`), following its
  existing paging and ProblemDetail style. An unknown id is left out,
  matching how a profile read already leaves out a competence whose skill
  was deleted ([architecture](../../architecture.md), "A deleted skill is
  cleaned up by event").
- Timeout values are set once, in osaan-core's shared defaults and in
  `server-api.ts`, and can be overridden by environment variables. Suggested
  values: 2 s to connect, 5 s to read.
- Follows tasks [09](09-exact-skill-search.md) and
  [11](11-competence-notifications.md), which change the same client and
  service.

## Open questions

**None.**

## Acceptance criteria

- [ ] An IT in competence-profile-service, against a stand-in skill-catalog
      that never answers, asserts that a profile read fails with 503 within
      the read timeout. It fails today (it hangs).
      `(cd microservices && ./mvnw -pl competence-profile-service -am verify)`
- [ ] An IT: with employee-service unreachable and the breaker open, a
      search answers 503, not 200 with an empty list. A profile with 10
      competences makes one catalog request. They fail today. Same command
- [ ] A test of `fetchWithAuth`: a service that never answers gives a
      timeout error within the configured time. It fails today. `npm test`
      in `ui/osaan-ui`
- [ ] `make cluster-verify` passes the smoke and both e2e workflows
