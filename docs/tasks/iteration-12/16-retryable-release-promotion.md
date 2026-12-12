# Task 16: Make release promotion retries safe

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-9

## Why

Project review S10. The promotion job pushes a new branch before opening
the PR and dispatching Verify. A failure at either later step leaves a
branch behind. Retrying from the start can fail at the push.

## Scope

- Resume from an existing branch or PR for the same release manifest.
- Retry Verify when needed. Report conflicts with an existing branch
  or PR clearly.

## Constraints

- Preserve unrelated commits and leave conflicting release branches
  for operator review. Promotion still requires a pull request.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test with a throwaway remote and stubbed GitHub operations
      covers failure after the push and failure after PR creation.
      A retry reaches Verify using the same PR, and a mismatched
      manifest fails without changing the branch. Run
      `make verify COMPONENTS=scripts`.
