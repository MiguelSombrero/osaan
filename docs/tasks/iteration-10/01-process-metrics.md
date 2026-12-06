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

## Constraints

- A window counts only product task PRs, as the iteration defines.
- Like every script, it is tested with `node:test`. The tests run on
  fixture data (a `gh` JSON response, a git log) and never call GitHub.
- Read-only. It never writes to GitHub or the repository.

## Open questions

- Few PRs get a GitHub review: 5 of the last 60, since the PO gives most
  feedback in the session. Is "commits after the PR opened" enough as the
  rework signal, or should the PO's in-session change requests be
  recorded somewhere countable?

## Acceptance criteria

- [ ] `node --test scripts/process-metrics.test.mjs` passes. The fixtures
      prove a PR with two failed runs counts two; ticking a criterion is
      not an edit but rewording one is; a later PR that changes the same
      source file within 14 days is rework and one that changes only docs
      is not; a window holds exactly the next 10 task PRs, and refinement,
      maintenance and iteration 10 PRs are left out.
- [ ] `make process-metrics` prints the baseline for every PR merged
      since 2026-11-27, and the PR body shows that baseline.
- [ ] `make verify` is green.
