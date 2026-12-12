# Task 14: Batch subscription catalog lookups and reconcile deleted skills

- **Status:** dropped
- **Iteration:** [12](../iteration-12.md)
- **Covers:** none

## Why

Project review S7 and S8. Creating a subscription and consuming a skill
deletion can race, leaving a row the list filters out indefinitely.
Listing subscriptions separately calls the catalog for every distinct
skill.

## Scope

- Resolve subscription skill names through the catalog's bounded batch
  API, and use the authoritative result to reconcile stale subscriptions.
- Cover deletion handled before and after the subscription insert.

## Constraints

- **Dropped.** A manager watches a handful of skills, and each lookup is one
  call inside the cluster. The race needs a skill deleted between the
  catalog check and the insert, and leaves one invisible row that
  notifies nobody, as the deleted skill's competences are gone too.
  The PO approved the review's verdicts on 2026-12-12: "Approve all".
- A timeout or incomplete result must not remove subscriptions.
- Keep subscription ownership, recipient fields and list response shape.

## Open questions

**None.**

## Acceptance criteria

- [ ] Service tests prove multiple chunks are bounded and resolve all
      existing skill names. They exercise both delete and insert
      orderings, verify stale rows are reconciled, and prove a catalog
      failure leaves valid rows intact. Run
      `make verify COMPONENTS=competence-matching-service`.
