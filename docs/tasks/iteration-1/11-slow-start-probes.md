# Task 11: A slow start does not get a service killed

- **Status:** done
- **Iteration:** [1](../iteration-1.md)
- **Covers:** none
- **PR:** [#17](https://github.com/MiguelSombrero/osaan/pull/17)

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

- Keep this task in iteration 1 and run it early so the remaining backend
  tasks can rely on cluster verification.
- The shared chart gives all four services a two-minute startup allowance
  using the Actuator liveness endpoint. Keep the existing liveness probe
  period, timeout and failure threshold once startup succeeds.
- Keep the 500m CPU limit.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=scripts` renders the shared chart for all
      four services and checks the startup probe's endpoint, management
      port and two-minute budget, and the steady-state liveness settings.
      A change to the shared chart selects this check in PR verification.
- [x] In k3d, a branch service started with a temporary delay beyond the
      old liveness budget becomes Ready within the new allowance without
      restarting. Restore the normal start command after the check.
- [x] `make cluster-verify COMPONENTS=employee-service,skill-catalog-service,competence-profile-service,competence-matching-service`
      passes.
