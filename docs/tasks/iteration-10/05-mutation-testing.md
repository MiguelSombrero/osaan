# Task 05: Mutation testing on changed code, report-only

- **Status:** needs-refinement
- **Iteration:** [10](../iteration-10.md)
- **Covers:** DW-4

## Why

The same agent writes a task's code and the tests that prove it. "At
least one criterion is an automated test" proves that a test exists, not
that it can fail for the right reason. Large studies of agent commits
find that agents add mocks more often than people do, and that their
mocked tests often run but check nothing; missing assertions are the
largest share of those failures. Agents have also been seen disabling a
failing test to turn a build green. Osaan's rule that every test earns
its place is written, but nothing checks it mechanically. Mutation
testing does: it changes the code under test, and a mutant that no test
notices points to a test that proves nothing.

## Scope

- **PIT** for the Maven modules, limited to the classes changed against
  `origin/dev`. **Stryker** for `osaan-ui` and `osaan-admin-ui/frontend`
  (Vitest), limited to the changed files.
- One command, `make mutation`, reports the surviving mutants in the
  changed code: file, line, mutation, and the tests that ran against it.
- `implement-task` gains one rule: each surviving mutant in changed code
  is killed by a better test, or justified in the PR body (for example,
  an equivalent mutant or logging only).
- Report-only. It fails no gate.

## Constraints

- Starts after [iteration 6 task 20](../iteration-6/20-honest-gates.md)
  has merged, so it measures the tests that task leaves.
- Limited to the diff. A full-module run is too slow for every task.
- Versions come from the registry when it is built, and each tool's
  support for Java 25, Spring Boot 4.2 and Vitest 4–5 is checked in its
  own docs (`upgrade-component` rules).
- The `node:test` components (`scripts`, `osaan-admin-ui/backend`) are out
  of scope. Stryker has no `node:test` runner, and its generic command
  runner reruns the whole suite for each mutant.
- **Window:** the next 10 task PRs that change Java or TypeScript.
  **Metric:** surviving mutants per PR, and how many of them led to a
  better test. **Keep if** survivors lead to a better test in at least 1
  of 5 PRs.

## Open questions

- PIT and Stryker are new dependencies (PIT's Maven plugin with its JUnit
  5 plugin; Stryker's core with its Vitest runner). Does the PO approve
  them?
- Where does it run: locally in `implement-task` only, or also as a
  non-required CI job that writes the survivors to the job summary? The
  CI job costs CI minutes on every PR that changes Java or TypeScript.

## Acceptance criteria

- [ ] A test proves that the diff scoping is right: given a list of
      changed files, it selects exactly the changed production classes and
      files, and never tests or generated code. It runs with
      `node --test scripts/mutation-scope.test.mjs`.
- [ ] On the branch, a deliberately weakened assertion in one service test
      and one UI test makes `make mutation` report a surviving mutant in
      each. The PR shows the output. Restoring the assertions kills both.
- [ ] `make verify` is green.
