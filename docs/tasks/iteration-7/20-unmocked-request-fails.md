# Task 20: An unmocked request fails the UI test that sends it

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-6

## Why

A finding made while doing
[iteration 10 task 04](../iteration-10/04-rules-as-prohibitions.md), not a
review finding. Both UIs' conventions (`ui/osaan-admin-ui/CLAUDE.md` and
`ui/osaan-ui/CLAUDE.md`) say a request no MSW handler answers fails the
test. It does not. MSW's `error` strategy rejects the request and prints an
error, but a test whose code handles the rejection passes. Seen in both UIs
on 2026-12-08. So a test can pass while the component under it shows its
error state for a request nobody mocked.

## Scope

- In both UIs, a request no handler answers fails the test that sends it,
  also when the code handles the rejection.
- A current test that sends such a request gets its handler.

## Constraints

**None.**

## Open questions

Not swept yet.

## Acceptance criteria

- [ ] In each UI, `npm test` fails a test that sends an unmocked request and
      handles its rejection; the PR shows that run's output
- [ ] `make verify` passes
