# Task 04: Vite 8, Vitest 5 and ESLint 10 in the admin UI

- **Status:** needs-refinement
- **Iteration:** [2](../iteration-2.md)
- **Covers:** DW-2

## Why

The admin frontend builds with Vite 7.1 and `@vitejs/plugin-react` 5,
tests with Vitest 3.2 on jsdom 27, and both the frontend and the backend
lint with ESLint 9. The registry has Vite 8.4, `@vitejs/plugin-react` 6.3
(which requires Vite 8), Vitest 5.1, jsdom 31, `@testing-library/jest-dom`
8, `globals` 17 and ESLint 10.16.

`eslint-plugin-react` 7.37.5, the latest release, supports ESLint up to
9.7 only. The frontend's lint config uses it. `eslint-plugin-react-hooks`
7.1 supports ESLint 10 and is installed, but the config does not enable
it. `eslint-plugin-import` and `eslint-plugin-jsx-a11y` are installed but
unused, and do not support ESLint 10 either.

## Scope

- Vite 7 → 8 with `@vitejs/plugin-react` 6, Vitest 3 → 4 → 5, ESLint 9 →
  10 with `@eslint/js` 10, each through `upgrade-component`: release notes
  and migration guides read for every major crossed.
- jsdom, `@testing-library/jest-dom`, `globals` and the root
  `concurrently` move to their current majors in the same task, since they
  are part of the build and test toolchain.
- The frontend lints on ESLint 10 without `eslint-plugin-react`, with
  `eslint-plugin-react-hooks` enabled, and keeps the zero-warning policy.
  Lint errors the new rules raise are fixed, not disabled.
  `eslint-plugin-import` and `eslint-plugin-jsx-a11y` are removed.
- `vite.config.ts` and `vitest.config.ts` are one file if Vitest 5 allows
  it, so the alias and plugins are not kept twice.

## Constraints

- TypeScript stays on 5.9 until [iteration 5](../iteration-5.md) task 2;
  `typescript-eslint` 8.74 supports TypeScript below 6.1.
- `eslint-plugin-react` is dropped, not replaced: `eslint-plugin-react-hooks`
  7 and `typescript-eslint` cover the rules that matter, with no new
  dependency. Decided by the PO at refinement.
- Runs after [task 06](06-admin-e2e.md).

## Open questions

**None.**

## Acceptance criteria

- [ ] `npm ls vite vitest eslint` in `ui/osaan-admin-ui/frontend` shows
      Vite 8, Vitest 5 and ESLint 10, and `npm ls eslint` in the backend
      shows 10
- [ ] `make verify COMPONENTS=admin-frontend,admin-backend` passes, running
      every test that passed before the upgrade
- [ ] A component that calls a hook conditionally fails `npm run lint`
- [ ] `npm run dev:mock` serves the app on localhost:5173 and the skill
      list renders
