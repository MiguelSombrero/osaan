# Task 16: Make release promotion retries safe

- **Status:** dropped
- **Iteration:** [12](../iteration-12.md)
- **Covers:** none

## Why

Project review S10. The promotion job pushes a new branch before opening
the PR and dispatching Verify. A failure at either later step leaves a
branch behind. Retrying from the start can fail at the push.

## Scope

- Resume from an existing branch or PR for the same release manifest.
- Retry Verify when needed. Report conflicts with an existing branch
  or PR clearly.

## Constraints

- **Dropped.** Releases are rare, and a failure after the push is recovered by
  deleting the release branch and rerunning the job. Proving a resumable
  step would need a throwaway remote and a stubbed GitHub, more than the
  failure costs.
  The PO approved the review's verdicts on 2026-12-12: "Approve all".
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
