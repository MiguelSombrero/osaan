# Task 10: A rollout of dev's images runs each cluster test once

- **Status:** done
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
- **Outcome of the investigation (2026-12-11, 15 minutes: Testkube's source
  at tag `2.16.0`, the API server's logs of the burst and of a four-service
  burst the same morning).** `replace` cannot give one execution, and 15
  minutes did not settle why it let some runs finish, so the fallback was taken.
  - *What `replace` does.* `abortExecutions` (`pkg/triggers/scraper.go`)
    aborts the trigger's registered executions that are `queued`, `running`
    or `paused`, and nothing else. The event is then handled as usual: it waits
    out the delay and schedules a new execution. Each event therefore still
    makes one execution, and an aborted one stays in the executions list: the
    four-service burst gave `osaan-ui-e2e` 21 to 23 `aborted` and 24 `passed`.
    `replace` shortens runs; it never reduces their number.
  - *Why the earlier runs finished.* The handler for the deployment informer
    is one goroutine, and the delay is a `time.Sleep` inside it: every
    (event, trigger) pair is handled in turn, each after the previous one's
    sleep, in a random order of triggers (the 15 to 75 seconds between runs).
    A smoke run lasts 7 seconds, so it is over before the next event is
    looked at. For the e2e run the abort fired at 08:31:25 for an execution
    created in that second, and at 08:30:55 there was no abort line at all for
    run 14, 29 seconds into its run: the trigger had no active execution
    registered. Which status dropped it is not shown; the scraper counts
    `assigned`, `starting` and `scheduling` as finished, and the API reported
    `scheduling` for run 24 of 2026-12-11 11:36.
  - *Taken: the fallback, with one change.* `forbid` skips an event while an
    execution of the same trigger is queued or running. The sleeping handler
    makes that fail with several triggers: tried on the cluster on 2026-12-11
    (the three triggers `forbid`, `delay` 90s, all seven deployments changed
    at once), the burst gave `osaan-ui-e2e` 2 runs, `cluster-smoke` 2 and
    `osaan-admin-ui-e2e` 1 in the first seven minutes, with the handler
    still working through the events (stopped there). The runs of 7 and 12
    seconds were over before the next event was looked at, and the e2e run
    was over before the second pass through its trigger. One trigger that runs
    all three workflows (`testSelector.nameRegex`) sleeps once, then looks
    at the other six events at once, and the e2e run, the longest, is active
    for all of them. The admin e2e now runs after every `osaan-dev` image
    update, not only after the two admin deployments': 12 seconds.
  - *The delay.* The slowest rollout of the seven `osaan-dev` deployments,
    changed at once to an image the node holds (the strategy is `Recreate`):
    18 seconds from the change to the last ready pod (17 seconds in the
    second rollout). A pull from Docker Hub took 1.5 to 1.6 seconds per
    image on 2026-12-11. `delay: 90s`, five times the slowest, for a node
    that is as loaded as it was on 2026-12-11.
  - *Not repeated:* the baseline of 7, 7 and 2. The burst of 2026-12-11
    stands for it; a second one with seven e2e pods and the node at 85%
    memory (90.6% with one e2e run) risked the 92% limit for the shared
    cluster. A four-service burst the same morning gave 4, 4 and 0 for
    the old triggers.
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

- [x] The outcome of the time-boxed investigation is written under
      Constraints in this file: what `replace` does to a running execution
      and why the earlier runs finished, or that 15 minutes did not settle
      it, and which of the two ways was taken
- [x] On the cluster, with ArgoCD pointed at the branch, giving all seven
      `osaan-dev` deployments a new image at once is followed by exactly one
      new execution of `cluster-smoke`, one of `osaan-ui-e2e` and one of
      `osaan-admin-ui-e2e`, counted from Testkube's executions list; the
      same change before the task's commit gave 7, 7 and 2. All three
      passed, and every deployment was ready when `osaan-ui-e2e` started.
      Seen on 2026-12-11 with `argocd-testkube` on the branch: all seven
      changed at 11:51:19, all ready at 11:51:36, and at 11:52:49 one
      execution each started: `cluster-smoke` 27, `osaan-ui-e2e` 27,
      `osaan-admin-ui-e2e` 7, all passed, the six other events skipped
      ("skipping trigger execution" in the API server's log). The node's
      memory peaked at 90.6% with the e2e run.
- [x] `make cluster-status` passes with ArgoCD back on `dev`, and the three
      workflows' triggers are enabled
      Seen: ArgoCD's apps and the three ApplicationSets on `dev`, five
      TestTriggers enabled and no new execution, the status check passing.
- [x] `make verify` passes: `make verify COMPONENTS=scripts` locally (the
      shared Docker Hub quota keeps the rest to CI on the pull request)
