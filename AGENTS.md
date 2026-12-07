# Working in Osaan

Read [CLAUDE.md](CLAUDE.md) for the shared project rules and
[the roadmap](docs/tasks/README.md) for task status and the development workflow.
Before working in a subtree, read its conventions:
[microservices](microservices/CLAUDE.md), [admin UI](ui/osaan-admin-ui/CLAUDE.md),
or [user UI](ui/osaan-ui/CLAUDE.md).

Use [implement-task](.claude/skills/implement-task/SKILL.md) for an implementation
request, [refine-iteration](.claude/skills/refine-iteration/SKILL.md) for refinement,
and [upgrade-component](.claude/skills/upgrade-component/SKILL.md) for version changes.
If your harness does not discover a skill automatically, read its linked procedure.

Only Claude Code runs the edit-time check (`scripts/hooks/post-edit-check.mjs`,
a `PostToolUse` hook in `.claude/settings.json`) that reports a failing checker
right after an edit. In another harness the first check is the `pre-push` hook
(`make install-hooks`), then CI.
