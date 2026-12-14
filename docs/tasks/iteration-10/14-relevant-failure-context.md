# Task 14: Show relevant failure guidance before an agent hits the problem

- **Status:** needs-refinement
- **Iteration:** [10](../iteration-10.md)
- **Covers:** DW-1, DW-8

## Why

Agents consult [common failures](../../common-failures.md) when debugging.
By then a new Maven test dependency may already have changed the runtime
classpath, or a Spring setting may already be hidden by an import.
Reading every row at session start spends context on unrelated work.

## Scope

- Trial short hints for `swagger-dependency-conflict` when a service test
  dependency changes and `spring-import-precedence` when editing a
  service's application configuration. Use the record's ID, cause status
  and relevant advice from the current worktree.
- Reach Claude Code and Codex before the next relevant build. Deliver a
  hint at most once per ID per session, including for a multi-file edit.
  Leave unrelated tasks and independent sessions alone.
- Count the hints and characters delivered, which changed the agent's
  next action, which were irrelevant and whether the same mistake still
  occurred.

## Constraints

- Keep one source of guidance. The mapping holds IDs and applicability,
  never a second copy of the fixes. A retired ID cannot surface stale
  advice. Respect [task 04](04-rules-as-prohibitions.md) and do not
  repeat rules already enforced by a checker.
- A hint cannot block a command or hide a checker failure. If delivered
  on edit, keep the worktree and timing limits of
  [task 08](08-codex-edit-time-checks.md).
- [Local evidence](../iteration-10.md#local-evidence-for-tasks-1215)
  remains open for later refinement.
- **Proposed measures** for the next ten product task PRs. Keep if a hint
  leads to a verified correction before a failed run on at least two PRs
  and useful hints outnumber irrelevant ones. Record total characters
  and repeated failures. Count a correction only with a concrete changed
  action and its check.

## Open questions

- Start in `implement-task` when the scope is known, or use the shared
  edit hook when a matching change is visible? The skill gives earlier
  notice. The hook sees the actual paths and reaches maintenance work.
- Should the trial include a UI case so the current UI iterations exercise
  it more often? Which cases and context budget justify the trial?

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` exercises relevant and unrelated
      changes, repeated edits, a second session and a removed failure ID.
      Changing a fixture's fix changes the hint without changing the map.
- [ ] In each harness, demonstrate a relevant change, an unrelated one
      and a failing checker alongside a hint. The PR reports the guidance
      seen, its size and delay, and whether the checker failure was visible.
- [ ] `make verify` passes with the real failure log.
