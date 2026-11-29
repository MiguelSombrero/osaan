# Task 28: A test starts only the containers it asks for

- **Status:** done
- **Iteration:** [1](../iteration-1.md)
- **Covers:** none
- **PR:** [#44](https://github.com/MiguelSombrero/osaan/pull/44)

## Why

In skill-catalog-service, competence-profile-service and
competence-matching-service, every integration test starts PostgreSQL and
RabbitMQ, also when it imports only `TestcontainersConfiguration`. All 13
`*IT` classes of the three services did so on 2026-11-29. Test runs pay for
containers they do not use, and a test can pass thanks to a container it
never asked for.

Each application class has its own
`@ComponentScan("com.github.miguelsombrero.osaan")`. That replaces the scan
`@SpringBootApplication` declares, together with its filter that skips
`@TestConfiguration` classes, so the test configurations are picked up
without an `@Import`. In a throwaway run with
`@SpringBootApplication(scanBasePackages = …)` instead, every backend test
passed and RabbitMQ started only for the messaging tests. Found while
running iteration 1's tests.

## Scope

- A test context gets a test container only where the test imports its
  configuration.
- The services still find `osaan-core`'s shared beans as before.

## Constraints

- All four services change, employee-service too, so they stay alike and
  the problem does not appear there later. It gets no new test: it has no
  symptom to check. Decided by the PO at refinement.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify` runs, in each of the three services with a RabbitMQ
      configuration, an integration test that imports only
      `TestcontainersConfiguration` and asserts that its context has no
      RabbitMQ container; the assertion fails today
- [x] `make cluster-verify` passes for all four services
