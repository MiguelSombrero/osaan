# Task 11: Run local User UI checks safely with the default commands

- **Status:** needs-refinement
- **Iteration:** [10](../iteration-10.md)
- **Covers:** DW-6

## Why

Two [common failures](../../common-failures.md) depend on how a check
is started.

- `e2e-sign-in-limit` — the [suite](../../../e2e/README.md) shares
  sessions and paces sign-ins. Its [config](../../../e2e/playwright.config.ts)
  leaves the worker count open outside CI. Two workers can read the same
  last sign-in time and both proceed.
- `next-stale-route-types` — [type-check](../../../ui/osaan-ui/package.json)
  runs TypeScript before the build regenerates route types. The
  [TypeScript project](../../../ui/osaan-ui/tsconfig.json) includes
  both `.next/types` and `.next/dev/types`. After a route moves, a
  worktree can fail where a fresh checkout passes.

## Scope

- The User UI Playwright suite defaults to one worker locally without
  requiring a flag.
- Refresh generated route types before type-checking in a reused checkout,
  with `next typegen`, into an output of verification's own that the
  type-check reads. A type error in a current route still fails
  verification.
- Update the relevant run instructions and revisit both failure entries
  for any remaining ways the problems can recur.

## Constraints

- PO, 2026-12-14: "Default local User UI Playwright runs to one worker and
  refresh stale route types before type-checking". Cluster polling and
  staging rehearsal timing stay unchanged.
- No measurement window. Prove the behaviour with the commands people
  run. Keep sign-in limits, session reuse, CI retries and browser coverage.
  Cluster verification runs Chromium. The post-merge suite keeps all three
  browsers.
- Preserve unrelated build caches, user files and a running preview.
  Do not disable route checking or require a full production build first.

- **Verification isolates its route types from a live preview.** `make
  preview` runs `next dev`, which owns `.next/dev/types`. Type-check
  generates its own types and does not read `.next/types` or
  `.next/dev/types`, so it never writes or deletes what a running preview
  owns, and the two commands can run together. PO, 2026-12-20: "Isolate
  verification's types". The `include` of `.next/types` and `.next/dev/types`
  stays in `tsconfig.json` for the editor and `next dev`; verification uses
  a small tsconfig of its own.

## Open questions

**None.**

## Acceptance criteria

- [ ] In `e2e/`, run a local Playwright fixture with two independently
      schedulable tests, CI unset and no worker flag. An automated check
      observes one worker and no concurrent sign-ins on a multi-core host.
      Demonstrate the prior overlap without hitting Keycloak.
- [ ] In a throwaway User UI checkout, generate route types, move a route
      and run `npm run type-check` before rebuilding. Exercise production
      and development leftovers. The stale reference fails on the base
      and passes on the branch. A bad current route signature still fails.
      With files present in `.next/dev/types`, as a running preview leaves
      them, type-check leaves them byte for byte unchanged.
- [ ] `make verify COMPONENTS=osaan-ui,e2e` passes. Run the User UI suite
      with `npx playwright test` from `e2e/` and report the worker count
      and sign-in results in the PR.
