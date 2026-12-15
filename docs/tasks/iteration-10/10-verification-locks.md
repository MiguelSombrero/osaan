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
  runs, `make cluster-reset` and `make staging-rehearsal`. Acquire before
  the first shared change, including pruning tags. Hold through restoration
  and cleanup.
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

## Open questions

- Should this also cover cluster creation and deletion, or leave those
  manual operations outside the first change?
- If a process disappears and ownership cannot be verified, what evidence
  should permit recovery without an operator?

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` runs two real child processes with
      stubbed build and cluster commands. A second clean in one worktree
      cannot remove the first build's jar. Two independent worktrees can
      build concurrently.
- [ ] Hold the first command before import and again during restoration.
      Competing verification, reset and rehearsal exit nonzero and name
      the owner while it is still held. Only the owner changes the
      cluster. A status query and a no-cluster run still succeed.
- [ ] Test successful completion, failure, interruption and a dead owner.
      A later eligible command can acquire the resources. A failed
      attempt to acquire both leaves no partial claim.
- [ ] `make verify` passes. The PR reports the competing commands' output
      and exit codes without racing two deployments on the shared cluster.
