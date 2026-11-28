# Task 11: A slow start does not get a service killed

- **Status:** needs-refinement
- **Iteration:** [1](../iteration-1.md)
- **Covers:** none

## Why

The microservice chart has a liveness probe that starts after 30 s, repeats
every 10 s and fails the container after three failures, and it has no
startup probe. A service therefore has about 60 s to answer. At the 500m
CPU limit the services start in 20–40 s on an idle machine, so on a loaded
one the kubelet kills them while they are still starting, and they never
come up.

Seen while running [task 02](02-spring-upgrade.md): on an overloaded Mac,
service pods crash-looped with exit 137 and `make cluster-verify` failed.
Pods running the images from `dev` were killed the same way. See
[common failures](../../common-failures.md).

## Scope

- A service that is still starting is not restarted by its liveness probe
  within a startup allowance.
- A service that stops responding after it has started is still restarted
  about as fast as today.

## Constraints

**None.**

## Open questions

- How long may a start take before the pod is restarted?
- Is the 500m CPU limit part of this task, or left as it is?
- Does this belong here or in [iteration 4](../iteration-4.md) task 1,
  which restructures the charts?

## Acceptance criteria

- [ ] A test in `scripts/*.test.mjs` (`make verify`) fails if the
      microservice chart renders a deployment without a startup probe
- [ ] `make cluster-verify` passes for all four services
