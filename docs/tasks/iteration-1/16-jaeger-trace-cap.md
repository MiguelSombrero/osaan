# Task 16: Jaeger keeps a bounded number of traces

- **Status:** done
- **Iteration:** [1](../iteration-1.md)
- **Covers:** DW-7
- **PR:** [MiguelSombrero/osaan#36](https://github.com/MiguelSombrero/osaan/pull/36)

## Why

Jaeger's built-in all-in-one configuration keeps up to 100,000 traces in
memory, while istiod samples 100% of requests. Jaeger used 360 Mi after a day
with that cap.

## Scope

- Jaeger's in-memory store keeps at most 10,000 traces.
- Its pod has a memory limit that fits that cap.
- Sampling stays at 100%, so every e2e request is still traced.

## Constraints

- Values change on today's chart (4.7.0). The chart upgrade and the move
  from Zipkin to OTLP stay in [iteration 4](../iteration-4.md) item 10.
- The cap is decided with Prometheus's retention in
  [task 15](15-prometheus-footprint.md).

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=scripts` tests that the Jaeger application's
      values set the trace cap and a memory limit.
- [x] With ArgoCD pointed at the branch, Jaeger shows traces from an e2e
      run, and its memory after two `make cluster-verify` runs is recorded
      in the PR and below the limit.
