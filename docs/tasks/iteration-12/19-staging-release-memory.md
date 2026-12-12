# Task 19: Count the selected staging release in the memory budget

- **Status:** dropped
- **Iteration:** [12](../iteration-12.md)
- **Covers:** none

## Why

Project review S13. The memory budget renders staging charts and values
from the working tree. Argo CD uses the selected release's revision.
A promotion or rollback can therefore run with a different memory
request from the value the gate reports.

## Scope

- Render staging's release inputs from the selected tag for the
  deployed memory total.
- Distinguish any explicit planning estimate for branches without a
  release from the deployed total.

## Constraints

- **Dropped.** Memory requests rarely change between releases, the budget
  keeps a margin under 75%, and a difference lasts only until the next
  release. The comment in `memory-budget.mjs` records that a release
  changes no request.
  The PO approved the review's verdicts on 2026-12-12: "Approve all".
- Use the release inventory from
  [iteration 11 task 13](../iteration-11/13-staging-release-inventory.md).
- Preserve the shared node budget and the staging pre-promotion check.

## Open questions

**None.**

## Acceptance criteria

- [ ] In a fixture with different requests in the checkout and at two
      tags, the budget selects the right total on promotion and rollback.
      Its no-release estimate is identifiable. Run
      `node --test scripts/memory-budget.test.mjs`.
