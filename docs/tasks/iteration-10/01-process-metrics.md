# Task 01: Process metrics from git and pull request history

- **Status:** needs-refinement
- **Iteration:** [10](../iteration-10.md)
- **Covers:** DW-1

## Why

Nothing shows whether any part of the process pays off: refinement, the
gates, or a betterment this iteration adds. Studies of agent-assisted
work show that developers' sense of their own speed and quality is
unreliable, so a betterment is kept here only if numbers support it. Every
later task in this iteration is judged against a baseline, so this one
comes first.

The baseline already exists. About 120 PRs have merged since 2026-11-27,
and the `Verify` workflow has run on every one of them since that day.

## Scope

- `scripts/process-metrics.mjs` and `make process-metrics`. It reads
  merged PRs through `gh` and history through git, and prints for a set
  of PRs:
  - PRs merged, and the median PR size in changed lines (lockfiles and
    generated code excluded)
  - failed `Verify` runs per PR
  - commits pushed after the PR opened, which is rework before merge from
    CI or review
  - review comments and "changes requested" per PR
  - rework after merge: a later PR that changes the same non-doc file
    within 14 days
  - acceptance criteria edited after the task's `refined` commit; ticking
    a box does not count
  - tasks re-refined (`iteration-N/refine-NN` branches)
- It splits PRs into windows. Given a betterment's merge commit, it shows
  the baseline (every task PR merged before it) next to the window (the
  next 10 task PRs after it), with the window rules of
  [the iteration](../iteration-10.md#decided-before-refinement).
- Output is printed, not committed. The numbers go under the iteration's
  Results, so no new documentation home appears.
- **A PR opens only when its task is `done`.** `implement-task` step 11
  says not to open the PR before every criterion is ticked and the status
  is `done`, `make cluster-verify` included. The `Verify` workflow fails
  a PR whose diff leaves a task file `in-progress`. Local `make verify`
  does not, so a branch can still be pushed mid-task.

## Constraints

- A window counts only product task PRs, as the iteration defines.
- Like every script, it is tested with `node:test`. The tests run on
  fixture data (a `gh` JSON response, a git log) and never call GitHub.
- Read-only. It never writes to GitHub or the repository.
- **The rework signal before merge is commits pushed after the PR
  opened.** PO, 2026-12-06: "Option 1 but this requires change in our
  process: now agents open PR when task is still in-progress because they
  haven't run the cluster check yet. So they make one in-progress to done
  commit after PR opened. I think this commit is not really "fix" after PR
  so we have to instruct agents to hold the PR until task can be marked
  done. This is also good because I cannot merge in-progress tasks and
  therefore opening one is premature".
- A commit that only changes a task's status or ticks its criteria is
  not counted as rework. The baseline history has many such commits from
  before this rule, and they would inflate it.

## Open questions

**None.**

## Acceptance criteria

- [ ] `node --test scripts/process-metrics.test.mjs` passes. The fixtures
      prove a PR with two failed runs counts two; ticking a criterion is
      not an edit but rewording one is; a later PR that changes the same
      source file within 14 days is rework and one that changes only docs
      is not; a commit that only moves a task to `done` and ticks its
      criteria is not rework; a window holds exactly the next 10 task PRs,
      and refinement, maintenance and iteration 10 PRs are left out.
- [ ] A test on fixture task files proves the PR check: a diff that leaves
      a task `in-progress` fails, and one that leaves it `done`,
      `refined` or `needs-refinement` passes. It runs with
      `node --test scripts/check-tasks.test.mjs`.
- [ ] `make process-metrics` prints the baseline for every PR merged
      since 2026-11-27, and the PR body shows that baseline.
- [ ] `make verify` is green.
