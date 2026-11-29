# Task 25: Prometheus scrapes the apps' own metrics

- **Status:** done
- **Iteration:** [1](../iteration-1.md)
- **Covers:** none
- **PR:** [MiguelSombrero/osaan#39](https://github.com/MiguelSombrero/osaan/pull/39)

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

- **Scrape the apps.** The `prometheus.io/*` annotations move to each
  chart's pod template, and Istio merges the app's metrics into its
  sidecar's endpoint. That covers the four services'
  `/actuator/prometheus` and osaan-admin-backend's `/metrics`. osaan-ui and
  osaan-admin-ui stay unscraped: neither serves a metrics endpoint, and
  none is added here. Decided by the PO at refinement.
- No keep-list or cap on the apps' series: the series and memory they add
  are recorded in the PR, against DW-7's budget.
- Prometheus's scrape jobs stay as [task 15](15-prometheus-footprint.md)
  left them.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=scripts` tests that each chart renders the
      `prometheus.io/*` annotations on the pod template, and not on the
      Deployment, for the apps whose values enable them, and none for the
      others
- [x] With ArgoCD pointed at the branch, Prometheus holds `jvm_*` series
      for each of the four services and Node.js process series for
      osaan-admin-backend, Kiali's runtime dashboards for them show data,
      and Prometheus's series count and memory before and after are
      recorded in the PR
