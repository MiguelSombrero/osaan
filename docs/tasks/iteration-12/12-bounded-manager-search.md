# Task 12: Bound manager employee searches

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-7

## Why

Project review S5. Popular skills can produce an upstream employee query
whose URL exceeds request size limits. Result assembly also scans the
competence rows repeatedly to find each employee's rating.

## Scope

- Bound employee lookup requests and assemble the matches without
  rescanning the competence rows for each employee.
- Preserve the skill filter, minimum rating and result fields.

## Constraints

- Keep authorization and the service timeout and error contract.

## Open questions

- Should the search keep returning all matches with bounded internal
  lookups or introduce pagination in the product? Internal batching
  preserves the UI contract. Pagination also bounds the response and
  is a larger API and UI change.

## Acceptance criteria

- [ ] A service integration test supplies enough matches to require
      multiple bounded lookups under the chosen contract and checks
      employee IDs and ratings across boundaries. Run
      `make verify COMPONENTS=competence-profile-service`.
