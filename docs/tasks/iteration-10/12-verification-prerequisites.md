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
- **A finding stops a run only when the selected step needs it.** A missing
  or too old tool, an unreachable Docker daemon for container tests, low
  Docker disk before building or importing, and an expired certificate on
  a workload the selected apps use stop the run before that step. Every
  other expired certificate, and every probe that could not run, is printed
  as a warning and the run continues. The workloads a command needs are
  each selected app's, plus the ingress gateway and Keycloak when the run
  uses the browser; the task writes the set down next to the check. PO,
  2026-12-20: "Stop only if the step needs it".
- **The first version keeps all four probes** named in Scope. The extra
  time is measured per probe, so a later task can drop one that costs more
  than it catches.
- **Overhead budget: 2 s local, 5 s cluster.** `make cluster-status` takes
  about 2.6 s on a healthy cluster (measured 2026-12-20), so the cluster
  run has room for its certificate and disk reads and the local run does
  not. A probe past its deadline is `unchecked`, not failed. PO,
  2026-12-20: "2 s local, 5 s cluster".
- **Observations go to the trial log** of [iteration 10](../iteration-10.md#local-evidence-for-tasks-1215),
  whose writer this task adds. A probe that cannot write its log line never
  stops the run.
- **Proposed measures** for the next ten product task PRs. Record the added
  time per run, confirmed early stops, false stops and unchecked probes.
  Compare the time to the same failure on the base and branch in a
  controlled replay. Keep automatic checks if they catch a real blocker
  in the window, cause no false stops and add no more than the budget above
  to the median healthy run. Submit a quiet window to the PO as
  inconclusive.

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` runs fixtures with a missing tool,
      an unresponsive Docker daemon, low disk and an expired certificate.
      Each identifies the affected step. A blocking failure occurs before
      that step starts. An old failed workflow alone allows the run. An
      expired certificate on a workload the selected apps do not use warns
      and allows the run; on one they use, it stops it.
- [ ] A test with command spies proves that listing components, a check
      without containers and the no-cluster path invoke no unrelated
      probes. A probe that hangs returns within its deadline.
- [ ] A fired probe appends one line to the trial log with the fields the
      [iteration](../iteration-10.md#local-evidence-for-tasks-1215) names
      and no command output. A log that cannot be written leaves the run's
      result and exit status unchanged.
- [ ] Run `make doctor` locally and replay one failed prerequisite with
      a stub. Report the time to failure on the base and branch and the
      healthy overhead against the 2 s and 5 s budgets in the PR. `make
      verify` passes.
