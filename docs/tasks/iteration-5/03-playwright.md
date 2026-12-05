# Task 03: Playwright 1.65 and a runner image that cannot drift from it

- **Status:** done
- **Iteration:** [5](../iteration-5.md)
- **Covers:** DW-3
- **PR:** [#89](https://github.com/MiguelSombrero/osaan/pull/89)

## Why

`e2e/` depends on `@playwright/test` `^1.57.0`, locked at 1.57.0, and the
three Testkube workflows (`cluster-smoke`, `osaan-ui-e2e`,
`osaan-admin-ui-e2e`) run `mcr.microsoft.com/playwright:v1.57.0-noble`.
Playwright's current release is 1.65.2, and its image exists. Playwright
needs the browsers its own version installed, so the library and the image
must be the same version; nothing checks that today. The caret range lets
`npm update` move the library alone, and the image tag is a separate
literal in three files, plus a fixture in `scripts/cluster-verify.test.mjs`.

Playwright 1.57's image ships Node 24, and 1.65's ships Node 26. The in-cluster
e2e pods are the one place where Node is not chosen by this repository.

[common-failures](../../common-failures.md) records that every
`--project=firefox` run on the Mac hangs with Playwright 1.57's Firefox
144, and asks to check again when Playwright is upgraded.

## Scope

- `e2e/` is on the current Playwright, 1.65.2 at refinement, and the three
  Testkube workflows run the matching image.
- `make verify` fails when a workflow's image tag and `e2e/`'s locked
  `@playwright/test` version differ.
- The Firefox hang is checked again on the Mac, and the common-failures row
  is updated with the result or deleted if the hang is gone.

## Constraints

- **Exact pin:** `@playwright/test` is pinned to an exact version in
  `e2e/package.json`, not a caret range, so it can only move together with
  the image tag. The agent proposed this and the PO confirms it by moving
  the task to refined.
- Release notes for every minor from 1.58 to 1.65 are read for breaking
  changes to the config, the test API and the browsers, as
  [upgrade-component](../../../.claude/skills/upgrade-component/SKILL.md)
  requires. Playwright's minors are its majors.
- Runs after [task 02](02-typescript-6.md), so `e2e/`'s type-check catches
  the API changes.
- The upgraded image changes the browsers and Node that e2e runs on, and
  the e2e pods' memory was measured on 1.57
  ([iteration 1 task 13](../iteration-1/13-e2e-pod-size.md)). If the new
  image needs more than the pod limit, stop and re-refine instead of raising
  the limit silently.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=scripts` runs a test that fails when any of
      the three Testkube workflows names a Playwright image tag other than
      the version `e2e/package-lock.json` locks, and when `e2e/package.json`
      uses a range instead of an exact version
- [x] `make verify COMPONENTS=e2e` passes, listing the tests of all three
      Playwright configs with type-check on Playwright 1.65
- [x] `make cluster-verify COMPONENTS=osaan-ui,osaan-admin-ui` passes the
      smoke and both e2e workflows on the new image in Chromium, Firefox
      and WebKit, within the e2e pod's memory limit
- [x] `npx playwright test --project=firefox` on the Mac either passes, or
      its failure is recorded again in the common-failures row with the
      date
