# Task 10: A rollout of dev's images runs each cluster test once

- **Status:** needs-refinement
- **Iteration:** [8](../iteration-8.md)
- **Covers:** DW-10

## Why

A finding made after the merge of PR #186 on 2026-12-11, not a review
finding. The `Build` on `dev` after it gave all seven `osaan-dev` deployments
a new image within two seconds (08:29:56 to 08:29:58 UTC). Each deployment
fired its own TestTriggers, so Testkube ran:

- `cluster-smoke` 7 times (executions 14 to 20), started 08:30 to 08:36;
- `osaan-ui-e2e` 7 times (executions 14 to 20);
- `osaan-admin-ui-e2e` 2 times (executions 4 and 5): the admin UI and its
  backend.

One run after the last rollout would have proved the same. The runs
overlapped, and two `osaan-ui-e2e` runs (17 and 18) failed: in 17 the sign-out
test waited 30 seconds for Keycloak's login form and never saw it. The
last two runs passed. The node was at 80% memory use when the burst began,
and each e2e run is a Playwright pod. Every release and every merge that
changes an image in several apps repeats this.

Every trigger in `environments/osaan-dev/testkube/` already sets
`concurrencyPolicy: replace`, which should abort a running execution when a
new event arrives. What the Testkube 2.16.0 API server logged on 2026-12-11
(08:29 to 08:37):

- It handles the events one after another: each trigger match waited out its
  trigger's `delay` (30 seconds for the e2e workflows, 15 for the smoke
  workflow) before the next event was looked at, which is why the runs began
  15 to 75 seconds apart and not together.
- On several events it logged `aborting trigger execution ... because it is
  currently running tests`, the `replace` branch, and the earlier runs still
  ran to the end: `osaan-ui-e2e` 14 passed after that line at 08:31:25.
- In Testkube's source on `main` (the 2.16.0 files are not served) the
  `replace` check comes before the `delay` sleep, so a run that starts
  during a delay is not seen by it. Its `abortExecutions` was not read.

Whether the overlap caused the two failures is not known.

## Scope

- After the images of `osaan-dev` change, each of the three workflows runs
  once, after the last deployment has rolled out, and reports its result.
- `make cluster-verify` keeps running each workflow once, as it does today.

## Constraints

- **Investigate `replace` first, for 15 minutes; then fall back.** Decided by
  the PO at refinement on 2026-12-11 ("I want to investigate why the replace
  does not work. If the answer is not found in some reasonable time, say 15
  minutes, fall back to forbid + longer delay"). The time box starts when
  the work on this question starts. It covers reading what `abortExecutions`
  and the check for running executions do in Testkube 2.16.0, and one
  experiment on the cluster. Nothing is built before the outcome is written
  in this file. If `replace` can be made to work, the fix is the
  trigger settings plus a `delay` longer than the slowest rollout.
- **The fallback is `forbid` and a longer `delay`.** Same decision. Config
  only: `concurrencyPolicy: forbid` on the triggers of the three workflows,
  and a `delay` longer than the slowest rollout of `osaan-dev`, measured at
  implementation and recorded here. The first event waits out the delay and
  starts the one run, and the events behind it find it running and are
  skipped. Accepted gap: an image update that arrives while a run is active
  is not tested until the next change. Rejected, as the larger fix: a first
  workflow step that waits for every rollout and claims the current set of
  images in a ConfigMap, whose later runs mirror the winner's result; it
  needs test-pod permissions and much more code.
- **Proof is a rollout on the cluster.** Not decided at the agenda; the PO
  confirms it by moving this task to `refined`. The behaviour is Testkube's,
  so no test of this repository can show it. `make cluster-verify` pauses the
  triggers and cannot show it either. The criteria below use a cluster turn
  with ArgoCD pointed at the branch.

## Open questions

**None.**

## Acceptance criteria

- [ ] The outcome of the time-boxed investigation is written under
      Constraints in this file: what `replace` does to a running execution
      and why the earlier runs finished, or that 15 minutes did not settle
      it, and which of the two ways was taken
- [ ] On the cluster, with ArgoCD pointed at the branch, giving all seven
      `osaan-dev` deployments a new image at once is followed by exactly one
      new execution of `cluster-smoke`, one of `osaan-ui-e2e` and one of
      `osaan-admin-ui-e2e`, counted from Testkube's executions list; the
      same change before the task's commit gave 7, 7 and 2. All three
      passed, and every deployment was ready when `osaan-ui-e2e` started
- [ ] `make cluster-status` passes with ArgoCD back on `dev`, and the three
      workflows' triggers are enabled
- [ ] `make verify` passes
