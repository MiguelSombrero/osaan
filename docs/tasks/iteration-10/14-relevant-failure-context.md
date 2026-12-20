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

- Trial short hints for three IDs, each tied to a concrete edit:
  `swagger-dependency-conflict` when a service's `pom.xml` test dependency
  changes, `spring-import-precedence` when a service's application
  configuration is edited, and `msw-intercepts-docker` when a Vitest file in
  `ui/osaan-ui` that starts a Testcontainers container is edited. Use the
  record's ID, cause status and relevant advice from the current worktree.
- Deliver them from the shared edit hook, which Claude Code and Codex both
  run, before the next relevant build. Deliver a hint at most once per ID
  per session, including for a multi-file edit. Leave unrelated tasks and
  independent sessions alone.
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
- **The shared edit hook delivers the hints, not `implement-task`.** Each
  case is visible as an edit to a concrete path, and the hook also reaches
  maintenance work. PO, 2026-12-20: "Edit hook".
- **One UI case is included**, `msw-intercepts-docker`, so iterations 12–14
  can exercise the trial. It was seen once (2026-12-02), so a window may not
  fire it; report that as it is. PO, 2026-12-20: "Add msw-intercepts-docker".
- **Observations go to the trial log** of [iteration 10](../iteration-10.md#local-evidence-for-tasks-1215),
  using the writer [task 12](12-verification-prerequisites.md) adds: the
  ID, the characters delivered and the session. Whether a hint changed the
  agent's action is judged at window close from the PRs.
- **Proposed measures** for the next ten product task PRs. Keep if a hint
  leads to a verified correction before a failed run on at least two PRs
  and useful hints outnumber irrelevant ones. Record total characters
  and repeated failures. Count a correction only with a concrete changed
  action and its check.

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` exercises relevant and unrelated
      changes (including each of the three cases), repeated edits, a
      second session and a removed failure ID.
      Changing a fixture's fix changes the hint without changing the map.
- [ ] In each harness, demonstrate a relevant change, an unrelated one
      and a failing checker alongside a hint. The PR reports the guidance
      seen, its size and delay, and whether the checker failure was visible.
- [ ] `make verify` passes with the real failure log.
