# Task 06: `main` follows the latest release, or is retired

- **Status:** needs-refinement
- **Iteration:** [8](../iteration-8.md)
- **Covers:** DW-6

## Why

`dev` is the default branch, and all work merges there. `main` still
exists. Checked on 2026-12-09: its tip is `05e7f0c7` ("dummy changes on
backend"), 1145 commits behind `dev` and none ahead, so it is an ancestor
of `dev`. A visitor can mistake its history for the product.

Because `main` has no commits of its own, it can be fast-forwarded without
the one-time reset the one-liner expected.

## Scope

Either:

- the release workflow ([task 01](01-release-workflow.md)) fast-forwards
  `main` to each release tag; or
- `main` is deleted, and nothing in the repository names it.

`dev` stays the default branch.

## Constraints

- Deleting a branch or changing its ruleset is the PO's; the PR lists the
  settings.

## Open questions

1. Pointer or retire.

## Acceptance criteria

- [ ] A scripts test fails today and passes after, named once the open
      question is answered. `node --test scripts/*.test.mjs`
- [ ] `make verify` passes
