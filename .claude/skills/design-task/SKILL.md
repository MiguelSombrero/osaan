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
   page as it runs today (`make preview`, or `make preview APP=osaan-admin-ui`
   for the admin UI, then `make preview-stop`).
   Find the closest existing pattern in the target UI. Check its components
   and theme for the styles to reuse. Keep page-specific exceptions local.
2. **Ask the PO for their preferences, and wait for the answer.** Do they
   have specific preferences for the design, or ideas for which direction
   to take (feel, layout, examples to follow, things to avoid)? Never pick
   the directions without asking.
3. **Round one: three directions.** Vary layout, navigation or the order
   and emphasis of information. Keep typography, colour, spacing and
   controls consistent across directions. If the task or PO explicitly
   asks to explore the identity itself, vary the specified aspects instead.
   Explore any direction the PO named. Where the PO has no preference,
   explain each direction in one line. Each self-contained HTML file
   - embeds the [local fonts](../../../ui/osaan-ui/src/app/fonts/) it uses
     and makes no external requests,
   - uses the seed users and skills of the
     [root README](../../../README.md#test-data) and Finnish text,
   - is shown at 375 px and at 1280 px, and
   - lists the WCAG contrast ratio of every colour pair it uses.
     Compute each ratio and verify it meets AA.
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
   test first. At 375 and 1280 px, compare the running page with the
   chosen mockup and the guide. Check typography, spacing, controls and
   feedback states before showing the page to the PO. Use it with the
   keyboard alone and check every row under
   [Checked by hand](../../../docs/design.md#checked-by-hand). The PR says
   how each was checked.
7. **The PO looks at the built page before the PR opens.** Run
   `make preview` (the admin UI: `make preview APP=osaan-admin-ui`), and give
   the PO the page's address (`localhost:3000`, the admin UI's
   `localhost:5173`) and a seeded account to sign in with (`anna` for the
   admin UI). Make the changes the PO asks for while it runs: the UI reloads
   by itself, a changed service or admin backend needs `make preview-stop`
   and the same start again. End it with `make preview-stop`
   once the PO has looked, as the cluster shares the machine's memory.
8. **Update `docs/design.md`** only when the choice adds standing intent.
   Say when to use a pattern and link to its implementation. Keep token
   values in the theme, exceptions under page-specific rules and rejected
   directions out of the guide.
