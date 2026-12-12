# Task 08: Subscriptions

- **Status:** needs-refinement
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

## Constraints

- [Task 01](01-design-task-skill.md)'s skill runs this task, in
  [task 04](04-app-shell.md)'s shell.
- The page stays for MANAGER and ADMIN only.

## Open questions

- The two widths (agenda item 1).

## Acceptance criteria

- [ ] The PO chose a direction, quoted here.
- [ ] The e2e test `a created subscription survives a reload` and the
      keyboard flow "create and delete a watch" pass in
      `make cluster-verify`.
- [ ] `src/components/subscriptions/__tests__/` passes, updated to the new
      layout, with `npm test` in `ui/osaan-ui`.
- [ ] The accessibility gate passes for Subscriptions in every state it
      scans.
- [ ] `make verify` is green.
