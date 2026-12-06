# Task 09: Kiali finds the mesh's traces

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-3

## Why

An iteration 4 finding, not a review finding. The PO moved it here from
iteration 5 when iteration 4 closed. Kiali's Traces tab, for a service or
a workload, shows no traces, although Jaeger has them. The Osaan spans
carry `service.name` (for example `skill-catalog-service`). With its
default `namespace_selector`, Kiali queries Jaeger for
`<app>.<namespace>` (`skill-catalog-service.osaan-dev`), which no span
carries. Kiali reaches Jaeger over gRPC
(`argocd/apps/istio-addons-app.yaml`, `external_services.tracing`), and
that connection works.

## Scope

- Kiali's Traces tab shows the Osaan services' traces, and the trace
  links from its graph open them.
- Jaeger's own service names stay as they are, so the Jaeger UI, Grafana
  and the e2e trace checks keep working.

## Constraints

- Fix it on Kiali's side (`namespace_selector: false`, or the setting
  that the running Kiali version's docs name), not by renaming every
  service's `service.name`. Read the docs for the pinned Kiali version.

## Open questions

**None.**

## Acceptance criteria

- [ ] A scripts test checks that every Osaan app's tracing service name
      (from `spring.application.name`, `tracing.js` or osaan-ui's
      instrumentation) equals the `app` label its Deployment renders with,
      the key Kiali looks traces up by. A mismatch would show only as an
      empty Traces tab. `node --test scripts/*.test.mjs`
- [ ] On k3d with ArgoCD pointed at the branch, after an e2e run, Kiali's
      API
      (`/api/namespaces/osaan-dev/services/skill-catalog-service/traces`)
      returns traces, and the Traces tab shows them
- [ ] `make verify` passes
