# Task 21: Include staging and gateway logs in traces

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-10

## Why

Project review S15. The OpenTelemetry Collector tails dev and Keycloak
pod logs. The trace tool queries staging and ingress logs that the
receiver does not currently collect.

## Scope

- Collect staging app logs and the targeted ingress gateway access logs.
- Verify they appear alongside the matching spans in `make trace`.

## Constraints

- Keep unrelated platform logs out of Loki and stay within the
  Collector's memory allowance.

## Open questions

**None.**

## Acceptance criteria

- [ ] A fixture check compares the rendered log collection rules with
      the deployed staging and gateway pod paths and checks that
      unrelated platform logs stay out. Run `make verify COMPONENTS=scripts`.
- [ ] With Argo CD pointed at the task branch, a request to staging
      yields its spans and matching app and gateway logs in
      `make trace ID=<trace-id> NS=osaan-staging`.
