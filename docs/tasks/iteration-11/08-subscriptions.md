# Task 08: Subscriptions

- **Status:** refined
- **Kind:** design
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-4

## Why

Subscriptions (`/subscriptions`) lets a manager watch for skill criteria
and get an email when a matching profile appears. The page shows a
composer for a new watch and a "ledger" of watches as cards, with a live
indicator that pulses for ever. Its layout and wording came with the
feature, and the page never says when a watch last matched or that a
mail was sent.

## Scope

- Creating a watch, the list of watches, deleting one, and the feedback
  after each, in a layout the PO chooses.
- Empty and error states.
- What a watch's card says about its state comes from data the BFF
  already serves. Anything more becomes a new task.
- A manager finds here more about a watch's matches than home's count,
  such as who they are: home's watch rows link here for it. PO,
  2026-12-13: "These rows should be links to the "Tilaukset" page where
  the manager can have more information about matches (implemented another
  task)".

## Constraints

- [Task 01](01-design-task-skill.md)'s skill runs this task, in
  [task 04](04-app-shell.md)'s shell.
- The page stays for MANAGER and ADMIN only.
- The widths, the criteria axe cannot see, the look at the built page on
  `make preview` and the recorded choice follow
  [task 01's constraints](01-design-task-skill.md#constraints).

## Open questions

**None.**

## Acceptance criteria

- [ ] The PO chose a direction, quoted here.
- [ ] The e2e test `a created subscription survives a reload` and the
      keyboard flow "create and delete a watch" pass in
      `make cluster-verify`.
- [ ] `src/components/subscriptions/__tests__/` passes, updated to the new
      layout, with `npm test` in `ui/osaan-ui`.
- [ ] The accessibility gate passes for Subscriptions in every state it
      scans.
- [ ] The criteria axe cannot see were checked on the built page at both
      widths, and the PR says how.
- [ ] `make verify` is green.
