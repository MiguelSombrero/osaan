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
new event arrives. It did not: run 14 passed after run 15 had started. Why
is not known, and neither is whether the overlap caused the failures.

## Scope

- After the images of `osaan-dev` change, each of the three workflows runs
  once, after the last deployment has rolled out, and reports its result.
- `make cluster-verify` keeps running each workflow once, as it does today.

## Constraints

**None yet.** The way is chosen at refinement.

## Open questions

- **Why does `replace` not abort?** The cause comes first: it may be a
  Testkube 2.16 behaviour, or a setting the triggers lack. If `replace` can
  be made to work, it is the smallest fix, with a `delay` long enough that
  the survivor starts after the last rollout.
- **If it cannot, what then?** Options found so far, none tried:
  - a first workflow step that waits until every `osaan-dev` deployment has
    rolled out, then exits if a run for the same set of images has already
    started (needs a lock the test pod may write, and RBAC for it);
  - one trigger per workflow on a single marker that changes after the
    rollout settles;
  - `forbid`: rejected for now, because the one run that starts may begin
    while later deployments still roll out, and the final state is then
    never tested.
- **What counts as proof?** A burst of seven image updates cannot be
  provoked cheaply on the shared cluster. The criteria may rest on a
  `make cluster-verify`-style run that updates several deployments at once
  and counts executions, or on a test of the skip logic itself.
- **Does the overlap cause the failures?** If one run alone passes in the
  same state, the answer is yes and the fix also removes a flake. If not,
  the failures are a separate finding.

## Acceptance criteria

To be written at refinement. Each must be checkable on the task's branch,
and at least one automated test must name its command in backticks
(`make verify`).

- [ ] `make verify` passes
