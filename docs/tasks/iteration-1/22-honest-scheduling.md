# Task 22: The cluster schedules against the memory it has

- **Status:** done
- **Iteration:** [1](../iteration-1.md)
- **Covers:** DW-7
- **PR:** [#42](https://github.com/MiguelSombrero/osaan/pull/42)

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
- The root README's cluster prerequisites say how much memory Docker needs.

## Constraints

- Follows [task 21](21-one-k3d-node.md) and the sizing tasks (13–20, 23),
  whose measured values it uses.
- **Docker memory:** Docker Desktop gets 20 GB, set by the PO. The node's
  capacity leaves about 3 GiB of it for image builds and Testcontainers.
  Decided by the PO at refinement.
- Verified the way [task 14](14-operators-without-olm.md) decides for
  setup changes: a fresh cluster, after asking the PO.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=scripts` tests that `setup-cluster.sh` caps
      the node's memory and sets kubelet eviction thresholds, and that the
      Testkube workflows use the low-priority class.
- [x] On a cluster set up from the branch, `kubectl describe node` shows
      the capped capacity, `make cluster-verify` passes, and requested
      memory is within 25% of used memory (`kubectl top`), recorded in the
      PR.
