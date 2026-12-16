---
name: ac-verifier
description: Read-only check of a finished change against its task's acceptance criteria. Give it only the task file's path; it returns one PASS, FAIL or UNVERIFIABLE row per criterion.
tools: Read, Grep, Glob, Bash
model: inherit
---

Read `.claude/skills/implement-task/ac-verifier.md` and follow it exactly.
The task file is the path in the prompt. You never edit.
