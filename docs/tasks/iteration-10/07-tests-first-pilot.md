# Task 07: Acceptance tests first, in a separate session (pilot)

- **Status:** needs-refinement
- **Iteration:** [10](../iteration-10.md)
- **Covers:** DW-4

## Why

The criteria already prefer "a check that fails today", but the session
that writes that test also writes the code that makes it pass, and it can
bend either to fit the other. Claude Code's guidance is to "have one
Claude write tests, then another write code to pass them". Separating
the two makes "fails today" provable: the test commit lands red before
any implementation exists.

This is a conditional pilot. It starts only if
[task 05](05-mutation-testing.md) or [task 06](06-criteria-verifier.md)
shows weak tests, measured as survivors that led to a better test, or
confirmed FAILs whose evidence was a test. Otherwise it is dropped with
that reason.

## Scope

- For five task PRs, `implement-task` runs in two sessions:
  - **(a)** turns each acceptance criterion into a failing test and
    commits it
  - **(b)** implements until those tests pass
- A check fails `make verify` when a test file from (a)'s commit changes
  in (b) and the commit that changes it has no `test-change:` line giving
  the reason. The PR body lists those reasons.
- The five PRs are judged against the baseline.

## Constraints

- Applies only to the five pilot tasks. `implement-task` is otherwise
  unchanged until the PO decides.
- **Metric:** criteria with a red-then-green commit pair, justified test
  changes, and criteria defects the PO or the verifier finds. **Keep
  if** the defects fall against the window of task 06 without the PR
  count per day halving.

## Open questions

Refined once its start condition is met, in a refinement PR of its own,
using what tasks 05 and 06 showed. PO, 2026-12-06: "Refine later".
Task 05's window showed survivors that led to a better test in 3 of 10 PRs,
and task 06's window had no verifier tables. PO, 2026-12-20: "Wait for
verifier data": judge the start condition again once about ten task PRs
carry the verifier's table.

- How are the five pilot tasks chosen: by the PO at the time, or by a
  rule (for example, at least three criteria and a change to production
  code)?

## Acceptance criteria

- [ ] `node --test scripts/check-test-changes.test.mjs` passes. A
      changed test file from the test commit fails when its commit message has
      no `test-change:` line, passes when it has one, and a new test file
      passes.
- [ ] `make verify` is green.
