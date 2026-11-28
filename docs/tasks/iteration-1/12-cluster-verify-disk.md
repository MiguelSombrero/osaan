# Task 12: cluster-verify does not fill Docker's disk

- **Status:** needs-refinement
- **Iteration:** [1](../iteration-1.md)
- **Covers:** none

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

- A `make cluster-verify` run does not leave the images of earlier runs on
  the host.
- A run that is likely to fill the disk says so before it deploys anything.

## Constraints

**None.**

## Open questions

- May a run delete the `osaan-local/*` images of earlier runs, and should it
  also limit the build cache, which other projects on the machine share?
- How much free disk should a run require?

## Acceptance criteria

- [ ] A test in `scripts/*.test.mjs` (`make verify`) fails if a run does not
      remove the images of earlier runs
- [ ] After two `make cluster-verify` runs in a row, `docker images` lists
      `osaan-local/*` images of the latest run only
