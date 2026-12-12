---
name: design-task
description: Numbered procedure for a design task (a task file whose header says `Kind: design`) — the PO's preferences first, then three directions as mockups, the PO's choice recorded in the PO's words, the chosen one built and looked at on `make preview`. Invoke inside implement-task, before writing any of the task's code.
---

# Design task

The PO chooses how a page looks. The agent never picks for them, and writes
none of the task's code before the choice. This runs inside
[implement-task](../implement-task/SKILL.md), after its status step.

## Procedure

1. **Read** [docs/design.md](../../../docs/design.md), the task file and the
   page as it runs today (`make preview`, then `make preview-stop`).
2. **Ask the PO for their preferences, and wait for the answer.** Do they
   have specific preferences for the design, or ideas for which direction
   to take (feel, layout, examples to follow, things to avoid)? Never pick
   the directions without asking.
3. **Round one: three directions that differ in structure** (layout,
   navigation, the order and weight of information), not only in colour,
   built on the PO's answer: a direction the PO named is explored, and
   where the PO has no preference, each direction says in one line why it
   was picked. Each is one self-contained HTML file that:
   - makes no external request: no remote font, script, style or image;
   - uses the seed users and skills of the
     [root README](../../../README.md#test-data) and Finnish text;
   - is shown at 375 px and at 1280 px;
   - lists the contrast ratio of every colour pair it uses, computed with
     the WCAG formula, not judged by eye, and each meeting AA.
4. **Publish them as private Artifacts** and give the PO the links. Where the
   harness has none, write them to `.design/` (gitignored) for the PO to open
   in a browser. They are never committed.
5. **The PO names the choice** or asks for another round, which varies the
   chosen direction. Wait for it. Record the PO's words in the task file:

   ```markdown
   - [x] The PO chose a direction, quoted here. PO, YYYY-MM-DD: "…"
   ```

   `scripts/check-tasks.mjs` refuses a task at `done` without the quote.
6. **Build the chosen direction** through the rest of implement-task, the
   test first. In the running app, at 375 and 1280 px, use it with the
   keyboard alone and check every row under
   [Checked by hand](../../../docs/design.md#checked-by-hand). The PR says
   how each was checked.
7. **The PO looks at the built page before the PR opens.** Run
   `make preview`, and give the PO the page's `localhost:3000` address and a
   seeded account to sign in with. Make the changes the PO asks for while it
   runs: the UI reloads by itself, a changed service needs
   `make preview-stop` and `make preview`. End it with `make preview-stop`
   once the PO has looked, as the cluster shares the machine's memory.
8. **Update `docs/design.md`** with any standing intent the choice adds, never
   with the directions not chosen.
