# Task 02: React 19 in the admin frontend

- **Status:** needs-refinement
- **Iteration:** [2](../iteration-2.md)
- **Covers:** DW-2

## Why

The admin frontend runs React 18.3 with `@types/react-dom` 19 already
installed beside it. The registry has React 19.3.1. Other libraries now
require React 19: React Router 8 needs React 19.2.7 or later, and the
frontend is still on `react-router-dom` 7, the package React Router 8 no
longer publishes. `react-i18next` 18 needs `i18next` 27; the frontend has
16 and 25.

## Scope

- React and React DOM 18 → 19 with their types, through `upgrade-component`:
  the React 19 upgrade guide read, its codemods run where they apply, and
  removed APIs and new warnings fixed.
- Tests and the dev build run with no React deprecation warnings.
- `zustand` and `i18next-browser-languagedetector` are removed: nothing
  imports them. The admin UI's `CLAUDE.md` and `docs/architecture.md` stop
  saying Zustand holds UI state.

## Constraints

**None.**

## Open questions

1. Do React Router 7 → 8 (`react-router-dom` → `react-router`) and the
   i18next family (`i18next` 27, `react-i18next` 18,
   `i18next-http-backend` 4) move in this task, since they need React 19,
   or in a task of their own?

## Acceptance criteria

- [ ] `npm ls react react-dom` in `ui/osaan-admin-ui/frontend` shows 19.3
      or later
- [ ] `make verify COMPONENTS=admin-frontend` passes, running every test
      that passed before the upgrade
- [ ] `npm test -- --run` prints no React deprecation or `act` warning
- [ ] The app signs in and lists, creates and deletes a skill in
      `make cluster-verify COMPONENTS=osaan-admin-ui`, through the
      [task 06](06-admin-e2e.md) workflow
