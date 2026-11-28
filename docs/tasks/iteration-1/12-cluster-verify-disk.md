# Task 12: cluster-verify does not fill Docker's disk

- **Status:** done
- **Iteration:** [1](../iteration-1.md)
- **Covers:** none
- **PR:** [#19](https://github.com/MiguelSombrero/osaan/pull/19)

## Why

Every `make cluster-verify` run builds `osaan-local/*` images, imports them
into the k3d nodes and leaves the host's copies and the build cache behind.
The nodes share Docker's disk, so it fills up across runs until the kubelet
evicts pods, and the cluster does not recover until space is freed by hand.

Seen while running [task 03](03-container-images.md): 31 images from earlier
runs and the build cache were on a disk that was 90% full, Testkube's
database was evicted mid-run and `make cluster-verify` failed. See
[common failures](../../common-failures.md).

## Scope

- Reclaim Docker disk space occupied by images from earlier verification runs.
- Stop a run when Docker lacks enough free space to build, import, or deploy
  the verification images.

## Constraints

- Remove older `osaan-local/*` tags created by `cluster-verify` from the host
  before checking space for a new build. Keep the latest run's tags and
  protect images used by an active run. The kubelet manages images imported
  into k3d.
- Keep using the shared Docker build cache without pruning it or changing
  its limits.
- Require at least 20% free on the Docker filesystem used by k3d. Check
  before building, before importing into k3d, and before pausing ArgoCD
  auto-sync for deployment. Below that minimum, exit nonzero and report
  the measured free space, the required minimum, and how to free space and
  retry.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=scripts` tests that a run removes older
      verification tags, preserves the current run's tags and unrelated
      tags, and protects tags used by another active run.
- [x] `make verify COMPONENTS=scripts` tests each disk check with simulated
      readings. At 20% free the check passes. Below 20% the run exits
      nonzero before the next step and reports available space, the required
      minimum, and recovery instructions.
- [x] Run `make cluster-verify COMPONENTS=employee-service` twice on the
      implementation branch. Both runs pass, and `docker images` shows only
      the second run's tags among the verification images.
