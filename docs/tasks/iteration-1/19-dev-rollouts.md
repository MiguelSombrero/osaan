# Task 19: A dev rollout replaces pods instead of doubling them

- **Status:** done
- **Iteration:** [1](../iteration-1.md)
- **Covers:** DW-7
- **PR:** [#33](https://github.com/MiguelSombrero/osaan/pull/33)

## Why

Every deployment uses the default rolling update with 25% surge. With one
replica, a rollout starts the new pod before stopping the old one, so for
each service `make cluster-verify` runs two JVMs and two sidecars at once
(about 400 Mi extra each) while they start, which is when they use the
most CPU and memory.

## Scope

- With one replica, the deployments of both charts, `osaan-microservice`
  and `osaan-ui`, stop the old pod before starting the new one.
- `make cluster-verify` still waits for each rollout to complete before it
  runs the tests.

## Constraints

- Brief downtime of one service during its rollout is acceptable in dev.
- Both charts change. Decided by the PO at refinement.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=scripts` tests that both charts, for every
      app's values file, render a deployment that adds no pod during a rollout
      (`maxSurge: 0`, or `Recreate`).
- [x] `make cluster-verify COMPONENTS=employee-service,osaan-ui` passes, and
      `kubectl get pods -n osaan-dev -w` during it shows each old pod
      terminating before its new one starts.
