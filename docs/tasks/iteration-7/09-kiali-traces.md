# Task 09: Kiali finds the mesh's traces

- **Status:** in-progress
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-3

## Why

An iteration 4 finding, not a review finding. The PO moved it here from
iteration 5 when iteration 4 closed. Kiali's Traces tab, for a service or
a workload, shows no traces, although Jaeger has them. The Osaan Services
go through the mesh's waypoint, which names its spans after the Service
(`skill-catalog-svc.osaan-dev.svc.cluster.local`). For a service or a
workload, Kiali 2.35.0 asks Jaeger for that name built from the pods'
`app` label (`skill-catalog-service.osaan-dev.svc.cluster.local`), which
no span carries. Only its Applications view, which builds the name from
the Service, finds them.

## Scope

- Kiali's Traces tab shows the Osaan apps' traces for a service, a
  workload and an application, and the trace links from its graph open
  them.
- Each of the seven Osaan Services is named after its app
  (`skill-catalog-svc` becomes `skill-catalog-service`), and everything
  that calls one follows.
- The apps' own `service.name` stays as it is. Jaeger's names for the
  waypoint's spans follow the Services.

## Constraints

- Rename the Services. The PO decided this on 2026-12-07, asked "Should
  task 09 rename the seven *-svc Services to their app names?": "Yes,
  rename them". It replaces the refinement's "fix it on Kiali's side".
- The trace lookup needs no Kiali setting. `namespace_selector: false`,
  which this task named at first, was tried on k3d: it empties all three
  views, the Applications view included.
- Kiali is given Jaeger's public address (`external_url`), without which
  the graph's "Show in Tracing" link leads nowhere.

## Open questions

**None.**

## Acceptance criteria

- [ ] A scripts test checks that every Osaan app's Service is named as
      the `app` label of its pods, and that every route backend and
      in-cluster app URL of `osaan-dev` names a Service that exists. A
      mismatch would show only in the cluster. Another checks that Kiali's
      trace links go to the host that serves Jaeger.
      `node --test scripts/*.test.mjs`
- [ ] On k3d with ArgoCD pointed at the branch, after an e2e run, Kiali's
      API returns traces for
      `/api/namespaces/osaan-dev/services/skill-catalog-service/traces`
      and `.../workloads/skill-catalog-service-dep/traces`, the Traces tab
      shows them, and both trace links in the graph's panel open the trace
- [ ] On the same deployment, the smoke and e2e workflows pass
- [ ] `make verify` passes
