# Task 04: Context rules as prohibitions, none a checker already enforces

- **Status:** needs-refinement
- **Iteration:** [10](../iteration-10.md)
- **Covers:** DW-3

## Why

Agents load `CLAUDE.md`, the component `CLAUDE.md` files and the skills
every session. Studies of agent context files find that they raise cost,
and that their effect on correctness is small at best. One large study
found that every individually helpful rule was a prohibition (such as
"do not refactor unrelated code"), while positive directives (such as
"follow the code style") were the ones that did harm. A rule that a
checker already enforces costs context and adds nothing. After
[task 02](02-edit-time-checks.md), the agent sees those checkers fail
while it edits.

## Scope

- In `CLAUDE.md`, `AGENTS.md`, `microservices/CLAUDE.md`,
  `ui/osaan-admin-ui/CLAUDE.md`, `ui/osaan-ui/CLAUDE.md`, the three skills
  and `docs/tasks/README.md`'s How we work:
  - rewrite each positive directive as a prohibition, where a precise one
    exists
  - delete each rule that a checker, a hook or a test now enforces, and
    name its enforcer in the PR
  - leave each other rule as it is
- The PR lists every rule it rewrote or deleted, with the line counts
  before and after.

## Constraints

- No rule's meaning changes. A rule that cannot be made a prohibition
  without changing what it asks stays as it is.
- The PO's decisions recorded in these files (such as "only the PO moves
  a task to `refined`") are kept word for word.
- **Window:** the next 10 task PRs. **Metric:** lines in the files above,
  failed `Verify` runs per PR, and commits after the PR opened. **Keep
  if** the lines fall and neither of the other two rises over the
  baseline.

## Open questions

**None.**

## Acceptance criteria

- [ ] Every deleted rule is enforced by a check that the PR names, and
      breaking it on the branch makes that check fail. The PR lists the
      command and its output for each.
- [ ] `make verify` is green, `check-markdown-links` included.
