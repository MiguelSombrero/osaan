# Task 18: Istio sidecars hold only the config they use

- **Status:** needs-refinement
- **Iteration:** [1](../iteration-1.md)
- **Covers:** DW-7
- **PR:** link, added when the PR opens

## Why

The 13 sidecars in `osaan-dev` use about 820 Mi, about 63 Mi each. With no
`Sidecar` resource, each proxy gets listeners and clusters for every
service in the mesh, including ArgoCD, Testkube, OLM and the observability
stack, none of which `osaan-dev` calls.

## Scope

- A `Sidecar` resource limits `osaan-dev`'s proxies to the hosts its
  workloads call.
- Every call that works today still works, including Keycloak through its
  mesh egress, Jaeger, Valkey, PostgreSQL, RabbitMQ and Mailhog.

## Constraints

- Sidecar mode stays. Ambient mode is decided with the Istio upgrade in
  [iteration 4](../iteration-4.md) item 5, and this resource is removed
  then if ambient is chosen.

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` tests that the `Sidecar` resource
      exists for `osaan-dev` and lists the namespaces its workloads call.
- [ ] With ArgoCD pointed at the branch, `make cluster-verify` passes,
      `istioctl proxy-config cluster` on a service pod no longer lists
      `argocd` or `testkube` hosts, and the sidecars' total memory is
      recorded in the PR before and after.
