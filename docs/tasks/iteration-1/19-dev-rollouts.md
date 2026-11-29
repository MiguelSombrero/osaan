# Task 19: A dev rollout replaces pods instead of doubling them

- **Status:** needs-refinement
- **Iteration:** [1](../iteration-1.md)
- **Covers:** DW-7
- **PR:** link, added when the PR opens

## Why

Every deployment uses the default rolling update with 25% surge. With one
replica, a rollout starts the new pod before stopping the old one, so for
each service `make cluster-verify` runs two JVMs and two sidecars at once
(about 400 Mi extra each) while they start, which is when they use the
most CPU and memory.

## Scope

- With one replica, the charts' deployments stop the old pod before
  starting the new one.
- `make cluster-verify` still waits for each rollout to complete before it
  runs the tests.

## Constraints

- Brief downtime of one service during its rollout is acceptable in dev.

## Open questions

- Agenda item 6: both charts, or only the microservices chart?

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` tests that each chart this task
      changes renders a deployment that adds no pod during a rollout
      (`maxSurge: 0`, or `Recreate`).
- [ ] `make cluster-verify COMPONENTS=employee-service` passes, and
      `kubectl get pods -n osaan-dev -w` during it shows the old pod
      terminating before the new one starts.
