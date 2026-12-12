# Task 02: The admin UI on `make preview`

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-2

## Why

Iteration 11's `design-task` skill ends each design task with the PO
looking at the built page on `make preview`, in the PO's own browser,
before the PR opens. [Iteration 11 task 01](../iteration-11/01-design-task-skill.md)
builds `make preview` for osaan-ui only: Compose's infrastructure, the four
services and osaan-ui's dev server on `localhost:3000`. The admin UI runs
differently: its Express backend serves `/api` and sign-in, Vite serves
the SPA on `localhost:5173` and proxies `/api` to the backend, and only
skill-catalog-service is behind it. The backend's default port is 3000,
the port osaan-ui's preview takes. Today an agent starts the admin UI by
hand, in three terminals, following its README. Every design task of this
iteration needs the preview, so it comes before them.

## Scope

- **`make preview` serves the admin UI** when asked, for example
  `make preview APP=osaan-admin-ui`: Compose's infrastructure,
  skill-catalog-service packaged from the worktree with sign-in on, the
  admin backend with sign-in on and its sessions in the Compose Valkey,
  and Vite's dev server on `localhost:5173`, signed in through the Compose
  Keycloak's `osaan-admin-ui` client.
- The same refusal as osaan-ui's preview when a port it needs is taken,
  naming the port, and `make preview-stop` stops what it started and
  removes the Compose project's volumes.
- The `design-task` skill and `CLAUDE.md`'s command line say how to
  preview the admin UI.

## Constraints

- Decided before refinement ([iteration 12](../iteration-12.md#decided-before-refinement)):
  a task of its own, and iteration 11 task 01's `make preview` is extended,
  not rewritten. It needs that task merged first.
- Only one preview runs on the machine at a time, and it is stopped once
  the PO has looked, as iteration 11 task 01 decided.
- `CLAUDE.md` stays under 150 lines.

## Open questions

- Does the admin preview run alone, or both UIs at once (the admin
  backend then on a port other than 3000)?
- Does the preview build Vite's production bundle (`vite preview`) to
  match what the cluster serves, or run the dev server, which reloads on
  each change while the PO looks?

## Acceptance criteria

- [ ] The preview script's tests prove the admin preview refuses a taken
      port and names it, and that the stop removes only what the start
      began. They run with `node --test` on the script's test file.
- [ ] `make preview APP=osaan-admin-ui` (the argument may differ) from
      this task's worktree serves `localhost:5173`, where `anna` signs in
      and adds a skill, and `make preview-stop` leaves no container,
      process or volume behind.
- [ ] `make verify` is green.
