# Task 15: Trial a troubleshooting skill only if diagnostic gaps remain

- **Status:** needs-refinement
- **Iteration:** [10](../iteration-10.md)
- **Covers:** DW-1, DW-8

## Why

A useful diagnosis still leaves the agent to test the explanation and
prove recovery. If agents already do this with the existing workflow,
another skill adds a step to every investigation without saving work.
The [diagnostics](13-failure-diagnostics.md) and
[context](14-relevant-failure-context.md) trials will show which steps
agents actually miss.

## Scope

- After both decisions, take the remaining repeated investigation error
  to the PO with the affected PRs. If there is no evidence for a trial,
  record the reason for dropping the task in the iteration.
- If approved, offer a short procedure for that gap in both harnesses.
  Preserve the first failure, check the evidence against
  [common failures](../../common-failures.md), test the explanation and
  rerun the failing check after a correction. Distinguish an unexplained
  retry pass from a verified fix.
- Follow the existing rules for adding a recurrence, correcting a
  diagnosis or retiring an entry. Reuse whatever the earlier trials kept.

## Constraints

- **Conditional.** No skill before the PO accepts the evidence. Keep
  existing permissions, review and verification gates. The skill grants
  no authority to restart services, delete resources or change shared
  state. Never copy a catalogue of fixes into the skill.
- **What warrants the skill.** The same missed investigation step on two
  different PRs despite the guidance of tasks 13 and 14, where an edit to
  an existing skill or script would not close the gap more cheaply. The
  PO decides on that evidence and the decision is recorded here before
  implementation. The affected PRs come from the trial log of
  [iteration 10](../iteration-10.md#local-evidence-for-tasks-1215) and the
  PRs themselves.
- **Evidence for the keep rule** is the same trial log: repeat
  investigation errors and the seconds to a verified recovery, compared
  with the failures of tasks 13 and 14's windows.
- **Proposed measures** for the next ten product task PRs if adopted.
  Compare repeat investigation errors per comparable failure and median
  time to verified recovery with the preceding evidence. Keep only if
  the error rate falls without increasing median recovery time. Report
  missing comparisons as inconclusive.

## Open questions

**None.** Which failures trigger the skill is set by the gap the PO
accepts, and written into this task with the PO's decision before it is
implemented.

## Acceptance criteria

- [ ] For an approved trial, record the repeated gap, baseline and PO
      decision before implementation. Replay one of those cases in
      Claude Code and Codex. The PR describes the missed step each agent
      now takes and the evidence it produces.
- [ ] `make verify COMPONENTS=scripts` exercises a reproducible fault
      and a transient pass in a controlled fixture. The evidence supports
      a verified fix only in the first case. Test the behaviour exercised
      by the trial without grepping skill text or repeating task 13's tests.
- [ ] Replay an unfamiliar failure. Both agents preserve the evidence
      and leave the cause open without taking a destructive action.
      `make verify` passes.
