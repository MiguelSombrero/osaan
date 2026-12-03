# Task 11: A memory budget for the cluster

- **Status:** needs-refinement
- **Iteration:** [4](../iteration-4.md)
- **Covers:** DW-8

## Why

Measured on 2026-12-02, during iteration 3: the node used 69% of its
13.4 GiB allocatable memory, 43 pods used 5.7 GiB, k3s and the kernel
about 3.8 GiB more, and the declared limits added up to 152% of the node.
On 2026-12-03 it was at 71%. The largest pods are the ArgoCD application
controller (900 Mi), the observability stack (Kiali, Jaeger, Grafana and
Prometheus, about 580 Mi together), Testkube's MongoDB and MinIO, and
Keycloak. Requests were sized one by one in iteration 1
([task 22](../iteration-1/22-honest-scheduling.md)), but nothing checks
the total, and this iteration adds and replaces components. The PO asked
to note it for iteration 4 during iteration 3.

## Scope

- After tasks 01–10, measure each pod and set its request from use.
- Make the observability stack optional if that is decided at refinement.
- A check that adds up the memory requests every Application declares and
  fails over the budget decided at refinement.

## Constraints

- Runs last, on the platform the other tasks leave.
- The node limits from
  [iteration 1 task 22](../iteration-1/22-honest-scheduling.md) stay.

## Open questions

- What is the budget: declared requests at most 75% of allocatable, or
  another limit?
- Does the observability stack stay always on, or become opt-in?

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` fails when the declared memory
      requests exceed the budget
- [ ] `kubectl top node` on a cluster after `make cluster-verify` stays
      within the budget, measured and recorded in the PR
