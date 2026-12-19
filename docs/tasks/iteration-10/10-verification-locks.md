# Task 10: Prevent concurrent commands from changing the same build or cluster

- **Status:** needs-refinement
- **Iteration:** [10](../iteration-10.md)
- **Covers:** DW-6

## Why

[Common failures](../../common-failures.md) records two collisions.
In `maven-build-overlap`, one Maven clean removed the jar another command
was using. In `cluster-import-overlap`, two runs shared k3d's import
container. One import reported both an invalid tar header and success.

[Cluster verification](../../../scripts/cluster-verify.mjs) checks root
auto-sync before building but pauses it only after import. Both callers
can pass that check. Staging rehearsal also pauses the same root.

## Scope

- Protect Maven outputs in each worktree during the conflicting phases
  of `make verify` (including `verify-changed`), `make cluster-verify`,
  `make build-services`, preview preparation and Java mutation testing.
  Builds in separate worktrees can still run together.
- Give one local command at a time control of the shared k3d cluster
  across worktrees. Cover `make cluster-verify`, including tests-only
  runs, `make cluster-reset`, `make staging-rehearsal`, `make setup-cluster`
  and `make delete-cluster`. Acquire before the first shared change,
  including pruning tags. Hold through restoration and cleanup.
- Allow read-only status, planning and skipped cluster runs. A command
  that needs both resources cannot leave one held when the other is busy.

## Constraints

- **Fail immediately on contention.** PO, 2026-12-14: "Stop immediately
  and identify the owner so the agent can do other work". Report the
  resource, command, branch or detached commit and process ID locally.
  Exit nonzero without waiting or starting the conflicting work.
- No measurement window. Reproduce the conflicts with controlled processes.
  The existing two-session limit still applies. The cause of
  `postgres-test-ssl` remains unknown, so separate Docker users may still
  work concurrently.
- Never steal a live owner's lock, kill its processes or undo its work.
  Keep the existing recovery checks for interrupted runs.
- **Cluster creation and deletion are covered** (`make setup-cluster`,
  `make delete-cluster`), through a small wrapper that takes the cluster
  lock around the command, since deleting the cluster during a run destroys
  that run's state. PO, 2026-12-19: "Cover both".
- **A dead owner is recovered only with `make cluster-reset`.** When the
  owner's process is gone and the cluster was left changed (auto-sync still
  paused), the next verification or rehearsal exits nonzero, names the dead
  run and says to run `make cluster-reset`; reset alone may take over the
  dead owner's lock and restore the cluster, as it does today. Where nothing
  was left changed, a later command acquires the lock. PO, 2026-12-19:
  "Refuse until make cluster-reset".
- **An owner is dead** when its process ID no longer exists, or exists with
  another start time, on this machine, the check `make preview` already uses
  for its processes. Where that cannot be told, the lock stays held and the
  message names the owner. Settled at refinement, 2026-12-19.
- **The locks live outside every checkout**, under the user's `.osaan`
  directory beside the preview state: one cluster lock for the machine, and
  one Maven lock for each worktree's path. A Maven `clean` cannot remove
  them, and nothing of the host's paths is written to the repository.
  Settled at refinement, 2026-12-19.
- **A command holds the Maven lock from its first Maven step to its last**,
  not around each step, so a competing run fails at its start and never
  midway. Settled at refinement, 2026-12-19.

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` runs two real child processes with
      stubbed build and cluster commands. A second clean in one worktree
      cannot remove the first build's jar. Two independent worktrees can
      build concurrently.
- [ ] Hold the first command before import and again during restoration.
      Competing verification, reset, rehearsal, setup and delete exit
      nonzero and name the owner while it is still held. Only the owner
      changes the cluster. A status query and a no-cluster run still
      succeed.
- [ ] Test successful completion, failure, interruption and a dead owner.
      After a success, a failure or an interruption that restored the
      cluster, a later eligible command can acquire the resources. After a
      dead owner that left the cluster changed, a later verification exits
      nonzero naming it and saying to run `make cluster-reset`, and reset
      takes over and restores. A failed attempt to acquire both leaves no
      partial claim.
- [ ] `make verify` passes. The PR reports the competing commands' output
      and exit codes without racing two deployments on the shared cluster.
