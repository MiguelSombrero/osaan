# Task 01: A design-task skill

- **Status:** needs-refinement
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-1

## Why

The PO decided that every osaan-ui page is a design task: the agent builds
alternatives, the PO tries them and chooses, and the chosen one is built in
the same task. Nothing in the process supports that today.
`implement-task` goes from a refined task file straight to code.
`scripts/check-tasks.mjs` cannot tell a design task from any other, so one
could reach `done` without the PO ever seeing an alternative. There is also
no place for the design intent that later tasks are held against. Eight
tasks in this iteration and the admin UI's in iteration 12 depend on this
one, so it comes first.

## Scope

- **`.claude/skills/design-task/SKILL.md`**, a numbered procedure that
  runs inside `implement-task`, before any of the task's code:
  1. Read `docs/design.md`, the task file and the page as it runs today.
  2. **Round one: three directions that differ in structure**, such as
     layout, navigation and the order and weight of information, not only
     in colour. Each is a self-contained HTML mockup that makes no
     external request. It uses the seed data (the users and skills of the
     [root README](../../../README.md#test-data)) and Finnish text, is shown
     at the phone and the desktop width, and lists the contrast ratio of
     every colour pair it uses.
  3. **Publish them as private Artifacts.** Where the harness has none,
     write them to a gitignored directory that the PO opens in a browser.
     They are never committed.
  4. **The PO names the choice** or asks for another round, which varies
     the chosen direction. The agent records the PO's words in the task
     file (see Constraints).
  5. **Build the chosen direction** through the rest of `implement-task`,
     and check it in the running app at both widths, keyboard included.
  6. **Update `docs/design.md`** with any standing intent the choice adds,
     never with the directions not chosen.
  7. **New functionality the design turns up** that is too much for this
     PR becomes a task file with status `needs-refinement` and a line in
     the iteration file, in this PR.
- **A `Kind: design` line** in a task file's header, added to
  [the template](../TASK_TEMPLATE.md). `scripts/check-tasks.mjs` refuses a
  design task at `done` that does not record the PO's choice.
- **`docs/design.md`**, created with what holds before any identity is
  chosen: WCAG 2.2 AA as the minimum, the two widths, and the layout rules
  later tasks are held against. It is added to the kept docs in
  [README.md](../README.md#documentation).
- `implement-task` points to the skill for a design task. `CLAUDE.md`,
  `AGENTS.md` and the README's workflow tooling table list it.

## Constraints

- Decided before refinement ([iteration 11](../iteration-11.md#decided-before-refinement)):
  three directions that differ in structure; self-contained HTML with the
  seed data and Finnish text; private Artifacts, never committed;
  `docs/design.md` records no rejected directions; a task found in design
  is written in the design task's PR.
- `CLAUDE.md` stays under 150 lines.

## Open questions

- The two widths (agenda item 1).
- What `check-tasks` requires of a design task at `done` (agenda item 4).
- How the PO sees the built page before the PR merges (agenda item 3).

## Acceptance criteria

- [ ] `node --test scripts/check-tasks.test.mjs` passes. Its fixtures prove
      that a `Kind: design` task at `done` without the PO's recorded
      choice fails, that one with it passes, and that a task with no
      `Kind` line is checked as before.
- [ ] `docs/design.md` exists, is listed in the kept docs, and
      `node scripts/check-markdown-links.mjs` passes.
- [ ] `make verify` is green.
