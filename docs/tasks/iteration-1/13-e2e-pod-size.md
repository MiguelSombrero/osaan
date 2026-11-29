# Task 13: The e2e workflow runs in a bounded pod

- **Status:** done
- **Iteration:** [1](../iteration-1.md)
- **Covers:** DW-7
- **PR:** [#23](https://github.com/MiguelSombrero/osaan/pull/23)

## Why

`osaan-ui-e2e` is the largest memory spike in the cluster. Its pod requests
2 GiB and may grow to 4 GiB. The workflow does not set `CI`, so
`e2e/playwright.config.ts` leaves `workers` unset. Playwright then starts
half of the CPUs Node sees (5 on a 10-core Mac) and runs chromium, firefox
and webkit in parallel. A `make cluster-verify` while another task builds
or tests is enough to run Docker's VM out of memory.

## Scope

- The in-cluster e2e run uses a fixed, small number of Playwright workers.
- Its pod's memory request and limit are set from what that run uses,
  measured, instead of 2 GiB / 4 GiB.
- The same tests run on the same three browsers as today.
- `cluster-smoke` is measured too and resized if its 256 Mi / 512 Mi is far
  from what it uses.
- While `make cluster-verify` runs, the deployment-image-update
  TestTriggers do not start dev's `cluster-smoke` and `osaan-ui-e2e`
  alongside its own `-local` runs, neither on deploy nor on restore.

## Constraints

- Applies to the Testkube workflows in `manifests/testkube/` and the
  `-local` copies `make cluster-verify` makes of them. Running Playwright
  on the host (`npx playwright test` in `e2e/`) keeps its defaults.
- **Triggers:** the TestTrigger part of [iteration 4](../iteration-4.md)
  item 9 moves here; the Testkube upgrade, failure notifications and
  Playwright reports stay there. Decided by the PO at refinement.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=scripts` tests that the e2e workflow manifest
      sets a worker count and memory request and limit no higher than the
      values this task chose, and that `cluster-verify`'s `-local` copy
      keeps them.
- [x] `make verify COMPONENTS=scripts` tests that a `cluster-verify` run
      keeps the TestTriggers from starting workflows while it deploys and
      restores, and lets them run again afterwards, also when a step fails.
- [x] `make cluster-verify COMPONENTS=osaan-ui` passes, the e2e run covers
      the same tests on chromium, firefox and webkit as before, and the
      peak memory of its pod (from `kubectl top pod -n testkube` during the
      run) is recorded in the PR and below the new limit. Testkube's
      execution list shows only the `-local` runs for that period.
