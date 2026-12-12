# Task 22: Rescan pinned staging images

- **Status:** dropped
- **Iteration:** [12](../iteration-12.md)
- **Covers:** none

## Why

Project review S16. The scheduled scan lists only the dev image branch.
A staging release that remains deployed after dev advances misses
later vulnerability disclosures in the scheduled scan.

## Scope

- Add the staging release's pinned digests to the scheduled scan.
- Label staging results separately so dev uploads do not overwrite
  the staging findings.

## Constraints

- **Dropped.** Staging is a local rehearsal namespace with no users. A fix to
  a vulnerable image ships through `dev` and a new release, which the
  release workflow scans before it tags anything, and dev's scheduled
  scan covers the same code until dev advances.
  The PO approved the review's verdicts on 2026-12-12: "Approve all".
- Use [iteration 11 task 13](../iteration-11/13-staging-release-inventory.md)'s
  release inventory. Keep the existing report-only behavior.

## Open questions

**None.**

## Acceptance criteria

- [ ] A scan matrix fixture with divergent dev and staging images proves
      the staging jobs use the pinned digests, including after rollback.
      A checkout without a staging release still scans dev. Run
      `node --test scripts/running-images.test.mjs`.
