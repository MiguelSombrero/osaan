# Task 15: Prometheus keeps only what the mesh views use

- **Status:** done
- **Iteration:** [1](../iteration-1.md)
- **Covers:** DW-7
- **PR:** [MiguelSombrero/osaan#25](https://github.com/MiguelSombrero/osaan/pull/25)

## Why

Prometheus is the largest pod in the cluster at about 830 Mi. It holds
about 189,000 series, and the six largest metric families are all
Kubernetes API server and etcd histograms
(`apiserver_request_duration_seconds_bucket` alone is 30,000). Nothing
reads them: Grafana has only the Prometheus data source and no dashboards,
and Kiali reads Istio and workload metrics. Retention is the chart's
default of 15 days on a dev cluster that is rebuilt often.

## Scope

- Prometheus no longer scrapes metrics that Kiali, Grafana and the
  services' own `/actuator/prometheus` and `/metrics` endpoints don't need.
- Retention is 1 day.
- Kiali's graph, workload metrics and Grafana's Prometheus data source show
  the same data as before.

## Constraints

- Values change on today's chart (29.6.0). The chart upgrade stays in
  [iteration 4](../iteration-4.md) item 10.
- **Retention:** Prometheus keeps 1 day, Jaeger 10,000 traces
  ([task 16](16-jaeger-trace-cap.md)). Decided by the PO at refinement.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=scripts` tests that the Prometheus
      application's values set the chosen retention and leave out the
      scrape jobs this task drops.
- [x] With ArgoCD pointed at the branch, Prometheus's series count (from
      `/api/v1/status/tsdb`) and memory (`kubectl top`) are recorded in the
      PR before and after, and Kiali's graph for `osaan-dev` shows traffic
      after an e2e run.
