# Task 21: The k3d cluster runs on one node

- **Status:** done
- **Iteration:** [1](../iteration-1.md)
- **Covers:** DW-7
- **PR:** [#31](https://github.com/MiguelSombrero/osaan/pull/31)

## Why

`setup-cluster.sh` creates a server and two agents. Nothing in the stack
needs more than one node. The extra two cost about 600 Mi of k3s and
containerd overhead, one node-exporter and one load balancer pod each, and
`make cluster-verify` imports every image three times, onto a disk that
[task 12](12-cluster-verify-disk.md) had to protect.

## Scope

- A new cluster has one node.
- Everything that runs today runs on it, and `make cluster-verify` imports
  each image once.

## Constraints

- Follows [task 14](14-operators-without-olm.md); both change cluster
  setup, and this task is verified the way task 14 decides for setup
  changes: a fresh cluster, after asking the PO.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=scripts` tests that `setup-cluster.sh`
      creates the cluster without agents.
- [x] On a cluster set up from the branch, `kubectl get nodes` lists one
      node, `make cluster-status` shows every app Synced and Healthy, and
      `make cluster-verify` passes.
