# Task 12: Bound manager employee searches

- **Status:** dropped
- **Iteration:** [12](../iteration-12.md)
- **Covers:** none

## Why

Project review S5. Popular skills can produce an upstream employee query
whose URL exceeds request size limits. Result assembly also scans the
competence rows repeatedly to find each employee's rating.

## Scope

- Bound employee lookup requests and assemble the matches without
  rescanning the competence rows for each employee.
- Preserve the skill filter, minimum rating and result fields.

## Constraints

- **Dropped.** The request line reaches Tomcat's 8 KB limit at about 160
  employees who hold one skill; Osaan has 10. The repeated scan of the
  competence rows is trivial at that size. Revisit when real data
  arrives.
  The PO approved the review's verdicts on 2026-12-12: "Approve all".
- Keep authorization and the service timeout and error contract.

## Open questions

**None.**

## Acceptance criteria

- [ ] A service integration test supplies enough matches to require
      multiple bounded lookups under the chosen contract and checks
      employee IDs and ratings across boundaries. Run
      `make verify COMPONENTS=competence-profile-service`.
