# Task 25: Prometheus scrapes the apps' own metrics

- **Status:** needs-refinement
- **Iteration:** [1](../iteration-1.md)
- **Covers:** none

## Why

No application metrics reach Prometheus in k3d. Both charts,
`charts/osaan-microservice` and `charts/osaan-ui`, put the
`prometheus.io/*` annotations on the Deployment, not on its pod template.
Prometheus discovers pods by their own annotations, and Istio merges an
app's metrics into the sidecar's only when the pod declares them. So the
services' `/actuator/prometheus` and the UIs' `/metrics` are never read:
Prometheus holds no `jvm_*` or Node.js series, and Kiali has no runtime
dashboards for these apps. Found while measuring
[task 15](15-prometheus-footprint.md).

## Scope

- Prometheus holds each app's own metrics, from the endpoint its chart
  names.
- The memory they add to Prometheus is measured.

## Constraints

**None.**

## Open questions

- Should the apps be scraped at all in dev, or should the unused
  annotations and `prometheus` values be removed from both charts?

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` tests that each chart's pod template
      carries what the refinement answer chooses
- [ ] In k3d, Prometheus's series for each app match the refinement answer
