# Task 21: Include staging and gateway logs in traces

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-9

## Why

Project review S15. The OpenTelemetry Collector tails dev and Keycloak
pod logs. The trace tool queries staging and ingress logs that the
receiver does not currently collect.

## Scope

- Collect staging app logs and the targeted ingress gateway access logs.
- Verify they appear alongside the matching spans in `make trace`.

## Constraints

- Kept as written. The PO approved the review's verdicts on 2026-12-12: "Approve all".
- Keep unrelated platform logs out of Loki and stay within the
  Collector's memory allowance.
- The test that earns its place checks that the namespaces and
  deployments `scripts/trace.mjs` asks Loki for are among the collected
  paths: two places that must agree, where a mismatch shows only in the
  cluster.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test fails when `scripts/trace.mjs` queries a namespace or
      deployment whose logs the Collector does not collect. It fails on
      today's configuration. Run `make verify COMPONENTS=scripts`.
- [ ] With ArgoCD pointed at the task branch, a request to staging
      yields its spans and matching app and gateway logs in
      `make trace ID=<trace-id> NS=osaan-staging`.
- [ ] `make verify` is green.
