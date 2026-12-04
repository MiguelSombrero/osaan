# Task 05: Istio 1.32 in ambient mode, and a mesh that survives a day

- **Status:** in-progress
- **Iteration:** [4](../iteration-4.md)
- **Covers:** DW-4, DW-5

## Why

The mesh runs Istio 1.29.2; 1.32.1 was the latest release at refinement,
and 1.29 leaves support first. Ingress uses Istio's own
`networking.istio.io/v1beta1` `Gateway` and `VirtualService` resources in
eleven files under `environments/osaan-dev/gateway/`, while Istio now documents the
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

- Istio 1.29 → 1.32, one minor version at a time on sidecars, with the
  `upgrade-component` skill.
- On 1.32, ingress and in-mesh routing move to the Kubernetes Gateway API
  (`Gateway`, `HTTPRoute`, `TLSRoute`). Istio provisions the ingress
  gateway from its `Gateway`, so the `istio/gateway` chart Application
  goes.
- On 1.32, the data plane moves to ambient mode: istio-cni and ztunnel,
  and a waypoint for `osaan-dev` that keeps L7 telemetry, tracing and the
  DestinationRules. Sidecar injection, iteration 1 task 18's `Sidecar`
  resource and its test are removed. The route to `keycloak.local` works
  without DNS capture.
- Workload certificates live longer in this local cluster (7 days as a
  starting point, with istiod's maximum raised to match), and
  `make cluster-status` names every workload whose certificate has
  expired and how to recreate it. The common-failures row is updated to
  point at that check.

## Constraints

- **Gateway API and ambient:** both decided by the PO at refinement.
  Upgrade first, then change the API and the data plane, so each step is
  verified on its own.
- **Day-old cluster:** a longer certificate lifetime and a status check,
  both. Decided by the PO at refinement.
- Runs after [task 03](03-bootstrap-only.md), so Istio has one owner
  before it is upgraded.
- The proxies keep their current trace export; [task 10](10-observability.md)
  moves the waypoint's tracing to OTLP.

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` checks a Gateway API route for every
      gateway host, that `osaan-dev` is in ambient mode with a waypoint,
      and that no Istio `Gateway`, `VirtualService` or `Sidecar` is left
- [ ] `make verify COMPONENTS=scripts` tests `cluster-status.mjs`'s
      expired-certificate report against sample output
- [ ] `make cluster-verify` passes the smoke and both e2e workflows after
      each minor version, and again after the move to ambient
- [ ] Kiali's graph API shows L7 (HTTP) edges between the `osaan-dev`
      services after an e2e run in ambient mode
- [ ] `istioctl ztunnel-config certificate` shows the longer lifetime
