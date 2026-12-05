# Task 02: TypeScript 6 in both UIs and `e2e/`, ready for 7

- **Status:** done
- **Iteration:** [5](../iteration-5.md)
- **Covers:** DW-2
- **PR:** [#87](https://github.com/MiguelSombrero/osaan/pull/87)

## Why

The admin frontend is on TypeScript 5.9.3 and the User UI on `^5`. TypeScript
7.0.2 is the registry's `latest`, but it cannot be used with the tools the
UIs lint with:

- typescript-eslint 8.74.0, the latest, declares `typescript >=4.8.4 <6.1.0`
  as a peer, and its canary still does. Both UIs lint with it
  (`eslint-config-next` in the User UI depends on it too).
- The `typescript@7` package is the native compiler: its `main` is a version
  stub and it exports only an `unstable` API, so code that calls
  `require('typescript')` for the compiler API gets none.
- Next.js 16.5 type-checks fine on TypeScript 7: a scratch `next build`
  reported the type error in a deliberately wrong file.

TypeScript 6.0.3 is the last release of the JavaScript compiler, and the
step typescript-eslint supports. It deprecates options that 7 removes: the
admin frontend's `tsconfig.json` sets `baseUrl`, and TypeScript 6.0.3 fails
it with TS5101 unless `ignoreDeprecations` hides the error.

`e2e/` has a `tsconfig.json` and `@types/node` but no `typescript`
dependency and no type-check step. Playwright transpiles the specs without
checking types, and `make verify` only runs `playwright test --list`, so a
type error in a spec or a Playwright API change shows up at run time.

## Scope

- The admin frontend and the User UI are on TypeScript 6.0, and `npm run
  type-check`, lint and build pass without `ignoreDeprecations` in any
  tsconfig.
- The admin frontend's `baseUrl` is replaced by `paths` that are relative
  to the tsconfig, and every other option TypeScript 6 deprecates is
  removed the same way, so the later step to 7 is a version change.
- `e2e/` gets `typescript` and a `type-check` script, and `make verify`
  runs it as part of the `e2e` component.
- TypeScript 7 is out of scope, see Constraints.

## Constraints

- **TypeScript 7 waits for typescript-eslint:** decided by the PO at
  refinement, after being offered replacing ESLint with oxlint, which
  needs no `typescript` package, and declining it as a task of its own.
  This iteration stops at 6.0. The `typescript` range stays below 6.1, the
  peer limit. When typescript-eslint supports TypeScript 7, the PO adds a
  task; otherwise TypeScript 7 is dropped at iteration close with that
  reason.
- **e2e is type-checked:** decided by the PO at refinement.
- One major at a time: 5 to 6 only. Follow
  [upgrade-component](../../../.claude/skills/upgrade-component/SKILL.md),
  reading the TypeScript 6 release notes and migration guide for every
  option the configs use.
- Runs after [task 01](01-node-26.md), which moves `@types/node` to 26 in
  all three packages, and before [task 03](03-playwright.md), so the new
  type-check covers the Playwright API changes.

## Open questions

**None.**

## Acceptance criteria

- [x] A test in `scripts` (`make verify COMPONENTS=scripts`) asserts that
      the admin frontend, the User UI and `e2e/` each pin `typescript` to
      6.0, each has a `type-check` script, and no tsconfig in the
      repository sets `ignoreDeprecations`. It fails today: `e2e/` has no
      `typescript`, and the admin frontend would need `ignoreDeprecations`
- [x] `make verify COMPONENTS=admin-frontend,osaan-ui,e2e` passes, with
      `e2e` running `tsc --noEmit`
- [x] `make cluster-verify COMPONENTS=osaan-admin-ui,osaan-ui` passes the
      smoke and both e2e workflows on the images built with TypeScript 6
