# Task 12: Check prerequisites before expensive verification steps

- **Status:** needs-refinement
- **Iteration:** [10](../iteration-10.md)
- **Covers:** DW-1, DW-7

## Why

A sleeping Mac can wake up with expired mesh certificates. The first
visible failure may be an e2e timeout after a build and deployment.
[Common failures](../../common-failures.md) also records a Node minor
version that could run the UI but could not run Renovate.

`make cluster-status` already detects expired certificates. Its exit
status also reflects previous test failures, including the very failure
a branch may be fixing. Using that status as a prerequisite would block
the fix.

## Scope

- Offer the same read-only checks on demand with `make doctor` and
  automatically for the work selected by `make verify` and
  `make cluster-verify`. Name the failed prerequisite, the observation
  and the next step. Distinguish an unavailable check from a failed one.
- Start with local tool versions, Docker reachability for container
  tests, and Docker disk and mesh certificates for a real deployment.
  Reuse the checks in [cluster verification](../../../scripts/cluster-verify.mjs)
  and [cluster status](../../../scripts/cluster-status.mjs). Keep disk
  checks at the later stages where available space may have changed.
- Bound the time spent on probes. Measure the extra time on healthy runs
  and which expensive steps a confirmed failure avoided.

## Constraints

- No installation, cleanup or restart. A check must apply to the selected
  component and command. Planning, local-only work and a skipped cluster
  run must still work without cluster access.
- [Local evidence](../iteration-10.md#local-evidence-for-tasks-1215)
  remains open for later refinement.
- **Proposed measures** for the next ten product task PRs. Record the added
  time per run, confirmed early stops, false stops and unchecked probes.
  Compare the time to the same failure on the base and branch in a
  controlled replay. Keep automatic checks if they catch a real blocker
  in the window, cause no false stops and add at most two seconds to the
  median healthy run. Submit a quiet window to the PO as inconclusive.

## Open questions

- Which findings should stop a run? A missing required tool or unreachable
  Docker daemon prevents the selected step. An expired certificate may
  belong to an unrelated workload. Should that remain a warning unless
  the affected workload is required?
- Is the proposed overhead budget appropriate for both local and cluster
  runs? Should the first version omit any probes above?

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` runs fixtures with a missing tool,
      an unresponsive Docker daemon, low disk and an expired certificate.
      Each identifies the affected step. A blocking failure occurs before
      that step starts. An old failed workflow alone allows the run.
- [ ] A test with command spies proves that listing components, a check
      without containers and the no-cluster path invoke no unrelated
      probes. A probe that hangs returns within its deadline.
- [ ] Run `make doctor` locally and replay one failed prerequisite with
      a stub. Report the time to failure on the base and branch and the
      healthy overhead in the PR. `make verify` passes.
