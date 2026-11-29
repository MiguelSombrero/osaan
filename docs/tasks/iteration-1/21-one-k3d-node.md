# Task 21: The k3d cluster runs on one node

- **Status:** needs-refinement
- **Iteration:** [1](../iteration-1.md)
- **Covers:** DW-7
- **PR:** link, added when the PR opens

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
  setup.

## Open questions

- Agenda item 3: how a change to `setup-cluster.sh` is verified on the
  shared cluster, and whether recreating the cluster with fresh data is
  acceptable.

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` tests that `setup-cluster.sh`
      creates the cluster without agents.
- [ ] On a cluster set up from the branch, `kubectl get nodes` lists one
      node, `make cluster-status` shows every app Synced and Healthy, and
      `make cluster-verify` passes.
