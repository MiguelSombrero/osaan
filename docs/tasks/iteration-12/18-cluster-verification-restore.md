# Task 18: Fail cluster verification when restoration is incomplete

- **Status:** in-progress
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-8

## Why

Project review S12. `make cluster-verify` logs timeouts waiting for
Argo CD health and dev images as warnings. It can remove imported images,
enable triggers and report success while a Deployment still points to a
verification image.

## Scope

- Report incomplete restoration as a failed verification run.
- Keep images still referenced by live workloads and state which
  recovery actions remain.
- Restore the triggers only after the relevant deployments return to
  their expected images, or report the triggers that need operator recovery.

## Constraints

- Kept as written. The PO approved the review's verdicts on 2026-12-12: "Approve all".
- Try the remaining safe recovery actions after one fails.
- This task covers dev verification. Staging rehearsal recovery is
  [iteration 11 task 16](../iteration-11/16-staging-rehearsal-interruption.md).

## Open questions

**None.**

## Acceptance criteria

- [ ] A fixture that times out waiting for dev images returns failure
      and retains images still referenced by workloads. Test the normal
      cleanup and an Argo CD health timeout as well. Run
      `node --test scripts/cluster-verify.test.mjs`.
- [ ] `make verify` is green.
