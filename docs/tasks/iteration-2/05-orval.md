# Task 05: The admin UI generates its API code with Orval

- **Status:** needs-refinement
- **Iteration:** [2](../iteration-2.md)
- **Covers:** DW-3

## Why

The admin frontend generates two `typescript-axios` clients with
`openapi-generator-cli` (a Java tool fetched at run time, pinned to 7.14)
from skill-catalog-service's committed `public.json` and `admin.json`
specs, which [iteration 1 task 07](../iteration-1/07-openapi-export.md)
exports. Around the generated clients sit hand-written code that repeats
what a generator could write: API wrappers in `src/api/skillsApi.ts` and
`adminSkillsApi.ts`, TanStack Query hooks in `src/skill/hooks/useSkills.ts`,
axios-based error parsing in `src/api/errors.ts`, and MSW handlers in
`src/test/mocks/handlers.ts` that the tests and `npm run dev:mock` share.
The registry has Orval 8.50 and MSW 3.0.8; the frontend has MSW 2.12.

## Scope

- Orval generates, from the two committed specs: types, the HTTP client,
  TanStack Query hooks and MSW handlers. The output is committed, and
  `make verify` fails when it differs from what the specs give, as today.
- The hand-written wrappers, hooks and mock handlers that the generated
  code replaces are removed; components and tests use the generated code.
  Query keys and cache invalidation after create and delete keep working.
- ProblemDetail errors from the backend still reach the user as today's
  alerts, with the same texts, including the 401 that
  [task 01](01-admin-backend.md) introduces.
- axios leaves the frontend: the generated client and `useAuth` use
  `fetch`.
- `openapi-generator-cli`, `openapitools.json` and the generated
  `typescript-axios` clients are removed.
- MSW 2 → 3 through `upgrade-component`, so the generated handlers target
  the version the tests run.
- The admin UI's `CLAUDE.md` and README say how to regenerate.

## Constraints

- Orval was decided at iteration 0 refinement, with types, client, hooks
  and MSW mocks generated and committed.
- osaan-ui moves to Orval in [iteration 3](../iteration-3.md) task 6.
- The generated client uses `fetch`, Orval's default, not axios. Decided
  by the PO at refinement.
- The generated MSW handlers, with `@faker-js/faker` as a new
  devDependency, replace the hand-written ones in both the tests and
  `npm run dev:mock`. Each test sets the data it needs through the
  generated handlers' overrides. `dev:mock` shows random skills and no
  longer lists a skill created in it. Decided by the PO at refinement.
- Runs after [task 04](04-vite-vitest-eslint.md) and
  [task 01](01-admin-backend.md), so the generated code meets the
  toolchain and the 401 it ships with.

## Open questions

**None.**

## Acceptance criteria

- [ ] `make verify COMPONENTS=admin-frontend` passes, regenerating with
      Orval and finding no drift
- [ ] Adding a field to `SkillDto` in skill-catalog-service and regenerating
      its spec makes `make verify COMPONENTS=admin-frontend` fail until the
      admin UI is regenerated
- [ ] `src/api/skillsApi.ts`, `src/api/adminSkillsApi.ts`,
      `src/skill/hooks/useSkills.ts` and `openapitools.json` are gone, and
      `npm ls @openapitools/openapi-generator-cli axios` finds nothing
- [ ] Every test that passed before passes on the generated code, including
      the error-state tests of `SkillForm` and `SkillList`
- [ ] The [task 06](06-admin-e2e.md) workflow passes in
      `make cluster-verify COMPONENTS=osaan-admin-ui`
