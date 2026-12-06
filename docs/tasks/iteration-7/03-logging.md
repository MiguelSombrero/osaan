# Task 03: Logging that helps

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-3

## Why

Review findings MS-18 and PL-27, checked on 2026-12-06:

- **Every error logged twice, 4xx at ERROR.** osaan-core's
  `ControllerTraceLoggerAspect` logs every exception a controller throws at
  ERROR with its stack trace: a 404 for an unknown id, a 400 for a blank
  name. `GlobalControllerExceptionHandler` then logs the same exception
  again. Iteration 6 task 10 already made the handler log a 5xx with its
  stack and a 4xx as a warning without one. So the aspect is what remains
  of MS-18. In Loki, a user typing a wrong URL looks like an incident.
- **TRACE and DEBUG in the cluster.** `environments/osaan-dev/values`
  sets `LOGGING_LEVEL_APPLICATION: TRACE` for skill-catalog-service and
  `DEBUG` for the other three services. At TRACE the aspect logs every
  controller's arguments and results, which include JWTs and users' names
  and emails.

## Scope

- A controller exception is logged once, by the exception handler: a 5xx
  at ERROR with its stack trace, and a 4xx at WARN without one.
- `ControllerTraceLoggerAspect` is deleted. No log line carries method
  arguments or results.
- Every Osaan service runs at INFO in `osaan-dev`.

## Constraints
- **The aspect is deleted.** Decided by the PO at refinement on 2026-12-06
  ("Delete it"). The exception handler logs each error once, and Jaeger's
  traces already show each request.

## Open questions

**None.**

## Acceptance criteria

- [ ] An osaan-core test with an output capture: a controller's 404 writes
      one WARN line and no stack trace, and a 500 writes one ERROR line
      with the stack. It fails today. `./mvnw -pl osaan-core test`
- [ ] On k3d, a request for an unknown skill id leaves one WARN line in
      Loki for that request
- [ ] `make verify` passes, and `make cluster-verify` passes the smoke and
      both e2e workflows
