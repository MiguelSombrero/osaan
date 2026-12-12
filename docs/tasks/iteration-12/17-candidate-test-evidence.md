# Task 17: Verify completed tests for the release candidate

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-9

## Why

Project review S11. `make cluster-status` shows the most recent
Testkube result per workflow. Its green exit can accompany a run that
is pending or absent, or a previous pass for a different image set.
Release instructions use this output when approving a candidate.

## Scope

- Provide the approver with a check for completed passing runs for the
  selected candidate's image set, or an explicit result that the
  required evidence is missing.
- Update the release instructions to show how to read that result.

## Constraints

- Keep the general health command useful during a rollout.
- Consistent with [iteration 8](../iteration-8/01-release-workflow.md),
  Testkube evidence stays on k3d and approval stays with the operator.

## Open questions

- Should approval support older candidates by retaining test evidence
  by image set, or require those candidates to be tested again? Retained
  evidence is easier to use and needs a retention policy.

## Acceptance criteria

- [ ] Test fixtures distinguish a completed pass for the selected
      images from a pass for different images and a candidate with
      missing, queued or failed runs. Run `make verify COMPONENTS=scripts`.
