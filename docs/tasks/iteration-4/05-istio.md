# Task 05: Istio 1.32 and a mesh that survives a day

- **Status:** needs-refinement
- **Iteration:** [4](../iteration-4.md)
- **Covers:** DW-4, DW-5

## Why

The mesh runs Istio 1.29.2; 1.32.1 was the latest release at refinement,
and 1.29 leaves support first. Ingress uses Istio's own
`networking.istio.io/v1beta1` `Gateway` and `VirtualService` resources in
eleven files under `manifests/gateway/`, while Istio now documents the
Kubernetes Gateway API as its preferred way to configure traffic. Every
`osaan-dev` pod carries a sidecar (64 Mi requested each), narrowed by
[iteration 1 task 18](../iteration-1/18-sidecar-scope.md)'s `Sidecar`
resource. The services rely on the mesh for L7 telemetry, tracing and the
charts' DestinationRules, and on DNS capture and a `ServiceEntry` to
reach `keycloak.local` through the gateway.

When iteration 2 closed, every sidecar's 24-hour workload certificate had
expired without renewal, probably while the Mac slept, and the gateway
answered 503 until the pods were recreated. It happened again during
iteration 3 (see [common failures](../../common-failures.md)).

## Scope

- Istio 1.29 → 1.32, one minor version at a time, with the
  `upgrade-component` skill.
- Ingress and mesh routing on the API decided at refinement.
- Sidecar or ambient data plane, as decided at refinement. With ambient,
  `osaan-dev` gets a waypoint that keeps L7 telemetry, tracing and
  DestinationRules, and iteration 1 task 18's `Sidecar` resource and its
  test are removed.
- A cluster older than a day keeps answering, or tells which pods to
  recreate, as decided at refinement. The common-failures row goes when
  its cause does.

## Constraints

- Runs after [task 03](03-bootstrap-only.md), so Istio has one owner
  before it is upgraded.
- Proxies keep exporting traces as they do now; the move to OTLP is in
  [task 10](10-observability.md).

## Open questions

- Kubernetes Gateway API or Istio `Gateway` and `VirtualService`?
- Ambient mode with a waypoint for `osaan-dev`, or sidecars?
- A longer workload certificate lifetime for the local cluster, a check in
  `make cluster-status` that names the pods to recreate, or both?

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` checks the routing resources for
      every gateway host and the data-plane mode of `osaan-dev`
- [ ] `make cluster-verify` passes the smoke and both e2e workflows after
      each minor version
- [ ] Kiali's graph API shows L7 (HTTP) edges between the `osaan-dev`
      services after an e2e run
- [ ] The day-old cluster behaviour decided at refinement is shown on the
      branch, with a test in `make verify COMPONENTS=scripts`
