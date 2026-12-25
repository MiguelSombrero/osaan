# Task 01: A hung dependency holds a request for seconds, not longer

- **Status:** needs-refinement
- **Iteration:** [16](../iteration-16.md)
- **Covers:** DW-1

## Why

[Iteration 6 task 16](../iteration-6/16-bounded-calls.md) gave every
service-to-service call 2 s to connect and 5 s to read, so that a hung service
could not tie up its callers. Three gaps are left:

- **The wait for a free connection has no limit.** The services with
  httpclient5 on their classpath (competence-profile, competence-matching and
  skill-catalog) share 5 connections per target host, its default. In the
  sweep's trial, 25 parallel calls to a server that never answers ended in
  batches at 5, 10, 15, 20 and 25 s. 25 is also the number of request threads.
- **Valkey has no command timeout in skill-catalog-service.** In the trial one
  lookup against a silent Valkey blocked for 60 s. Both UIs use 2 s.
- **A dependency's 5xx has two meanings.** `GlobalControllerExceptionHandler`
  answers 503 only when a service did not answer. project-service's clients
  turn a 5xx into 503 themselves, and the other services answer 500 for it.

## Scope

- With a dependency that never answers, every parallel request to its caller
  ends within the connect and read timeouts plus a short wait for a connection.
- A Valkey that does not answer fails a catalog lookup in about 2 s.
- A 5xx from a called service is a 503 in every service, decided in one place
  in `osaan-core`.

Not in this task: retries and circuit breakers on more calls, and a shared
client library. The clients stay in their services.

## Constraints

- PO, 2026-12-25: a request waits at most 1 s for a free connection, and each
  service has 25 connections per host it calls, one for each request thread.
- Set once, in `osaan-core`'s shared defaults or configuration, as the
  timeouts are.
- project-service answers 503 for any refusal by the catalog, which
  `SkillCatalogClientTest` tests on purpose. That stays.
- A 5xx answered as 503 needs the 503 in the OpenAPI export of each operation
  that can give it.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test sends more than five parallel calls to a stand-in that never
      answers, and all end within 9 s, with `./mvnw verify` in
      `microservices`. It fails today.
- [ ] A test of skill-catalog-service shows that a lookup against a Valkey that
      does not answer fails within 3 s, with `./mvnw verify` in
      `microservices`. It fails today.
- [ ] A test shows that a called service's 500, 502 and 503 are answered as
      503, with `./mvnw test` in `microservices`. It fails today.
- [ ] `make verify` is green.
