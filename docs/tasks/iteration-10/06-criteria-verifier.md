# Task 06: A read-only verifier checks each acceptance criterion

- **Status:** needs-refinement
- **Iteration:** [10](../iteration-10.md)
- **Covers:** DW-5

## Why

`implement-task` step 9 has the implementing session review its own
diff against the task's criteria. That session wrote the code and knows
what it meant to do, so it is the one most likely to read a criterion as
met. Claude Code's own guidance is that a fresh model should try to
refute the result, "so the agent doing the work isn't the one grading
it", and that it should see only the diff and the criteria. Experience
elsewhere also shows how this fails: an LLM judge that ruled on style
blocked valid changes and was removed. So this verifier is limited to
the criteria.

The PO adopted it on 2026-12-06, after the self-review, reversing the
2026-11-28 decision that review stays only in the implementing session.

## Scope

- A verifier definition in the `implement-task` skill folder. Any
  harness can run it as a subagent, and `.claude/agents/ac-verifier.md`
  wraps it for Claude Code.
- Its only input is the task file and `git diff origin/dev...HEAD`,
  never the implementing session's reasoning. It may read the repository
  and run tests. It never edits.
- It returns one row per acceptance criterion: PASS, FAIL or
  UNVERIFIABLE, with the file and line, the test, or the command output
  as evidence. It judges the criteria only: not style, not scope it was
  not asked about.
- `implement-task` runs it after step 9. Each FAIL is fixed, or disputed
  with a reason. The PR body carries the table, with each FAIL's outcome
  (the fixing commit, or the dispute).

## Constraints

- **Read-only.** The tree must be the same before and after the
  verifier runs. `implement-task` checks this with `git status` and
  stops if it is not.
- **It runs on the same model as the implementing session**, so an
  equally strong model tries to refute the result. PO, 2026-12-06: "Same
  model as the session".
- The self-review stays as it is. The verifier adds to it and does not
  replace it.
- **Window:** the next 10 task PRs. **Metric:** FAILs that led to a fix
  (confirmed), disputed FAILs (false), and criteria defects the PO finds
  that the verifier missed. **Keep if** there is at least 1 confirmed
  finding per 5 PRs, and fewer false FAILs than confirmed ones.

## Open questions

**None.**

## Acceptance criteria

- [ ] Run on a fixture task with a diff that meets two of its three
      criteria, the verifier returns PASS, PASS, FAIL. The FAIL names the
      missing evidence, and the tree is unchanged afterwards
      (`git status --porcelain` is empty). The PR shows the run.
- [ ] Run on this task's own branch, it returns its table, and the PR
      body carries it.
- [ ] `make verify` is green.
