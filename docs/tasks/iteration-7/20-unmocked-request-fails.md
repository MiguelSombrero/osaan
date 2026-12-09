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

- **Record and fail after the test** (PO, refinement 2026-12-09: "Record
  and fail afterEach"). In each UI's shared MSW setup
  (`src/test/mocks/server.ts`), the unhandled-request callback records the
  request (MSW 2's `onUnhandledRequest` in osaan-ui, MSW 3's
  `onUnhandledFrame` in the admin frontend), and an `afterEach` fails the
  test that sent it, naming the method and URL. A test that only logs
  `console.error` for another reason does not fail.
- The UI conventions (`ui/*/CLAUDE.md`) already say this, so they change
  only if the mechanism needs a line there.

## Open questions

**None.**

## Acceptance criteria

- [ ] In each UI, `npm test` fails a test that sends an unmocked request and
      handles its rejection; the PR shows that run's output
- [ ] `make verify` passes
