# Task 22: The cluster schedules against the memory it has

- **Status:** needs-refinement
- **Iteration:** [1](../iteration-1.md)
- **Covers:** DW-7
- **PR:** link, added when the PR opens

## Why

Each k3d node reports all of Docker's memory (15.6 GiB) as its own, so the
scheduler counts about three times the real amount, and memory limits on
one node alone add up to 11.4 GiB. Kubernetes never holds a pod back or
evicts one. When memory runs out, the kernel in Docker's VM kills a process
at random, which can be Keycloak or PostgreSQL as easily as a test pod.

## Scope

- The node reports a memory capacity below Docker's, leaving room for
  image builds and Testcontainers.
- The kubelet evicts pods before the VM runs out.
- Every workload's memory request is close to what it uses, so the
  scheduler's total is real.
- Test pods have the lowest priority, so under pressure they are evicted
  or wait before platform and application pods are touched.

## Constraints

- Follows [task 21](21-one-k3d-node.md) and the sizing tasks (13–20, 23),
  whose measured values it uses.

## Open questions

- Agenda item 1: how much memory Docker gets, which sets the node's
  capacity.
- Agenda item 3: how a change to `setup-cluster.sh` is verified on the
  shared cluster.

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` tests that `setup-cluster.sh` caps
      the node's memory and sets kubelet eviction thresholds, and that the
      Testkube workflows use the low-priority class.
- [ ] On a cluster set up from the branch, `kubectl describe node` shows
      the capped capacity, `make cluster-verify` passes, and requested
      memory is within 25% of used memory (`kubectl top`), recorded in the
      PR.
