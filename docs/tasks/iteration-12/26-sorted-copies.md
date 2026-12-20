# Task 26: Sort competences with toSorted

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-11

## Why

[Task 25](25-modern-web-guidance-trial.md)'s `legacy-scan` found two places
in osaan-ui that copy an array with a spread and then sort the copy
(`components/competences/competence-profile-panel.tsx`, in `bestFirst` and
where a re-rated row holds its place). `toSorted()` does this in one step
and is inside the project's Baseline target. The PO took the finding on
2026-12-19: "Take as a task (Recommended)".

## Scope

- Both places sort with `toSorted()` and give the same order as today.

## Constraints

- osaan-ui only. The admin UI has no finding.
- Behaviour does not change; no other pattern is touched.
- Refined 2026-12-20 with no open question: `toSorted` is typed by osaan-ui's
  `esnext` lib and runs on the project's Node, so nothing else changes.

## Open questions

**None.**

## Acceptance criteria

- [ ] `npx modern-web-guidance@latest legacy-scan ui/osaan-ui/src` reports no
      finding for `js/copying-array-methods`.
- [ ] The order of a profile's competences, and of a row re-rated with the
      pointer, is unchanged: the existing competence panel tests pass with
      `npm test` in `ui/osaan-ui`, and `bestFirst` has a test that its input
      array is left as it was (it passes before and after the change: it
      guards the one mistake a later `.sort()` would make, mutating React
      state).
- [ ] `make verify` is green.
