# Task 01: Projects and their owners

- **Status:** needs-refinement
- **Iteration:** [13](../iteration-13.md)
- **Covers:** DW-1

## Why

Osaan has no notion of a project. A manager who picks people in Find talent
has nowhere to keep them: the team is in the page's memory only. Everything
else in this iteration and the next needs a project that exists, has an
owner and can be found again.

## Scope

- A manager creates a project, lists their own projects, reads, edits and
  deletes one, through a REST API with its OpenAPI export committed.
- The creator is the owner, taken from their token and never from the
  request.
- Only the owner reads, edits or deletes a project. For anyone else it does not
  exist.
- Projects are kept in PostgreSQL, so that more owners can be added later
  without reworking the projects that exist.
- No page yet: [task 04](04-projects-page.md) builds the first one.

## Constraints

- A new `project-service` owns projects and all allocations. Add its Maven
  module and run its tests in the verification gate from this task.
  Register it for CI image builds and tag recording while keeping it
  out of deployment, preview and release selection until
  [task 02](02-project-service-in-the-cluster.md). Keep a single registry.
- Trim the required name (1–100 characters) and enforce case-insensitive
  uniqueness per owner on create and edit, including concurrent writes.
  A duplicate returns 409 with a stable problem code. Different owners
  may use the same name. The optional description allows 500 characters.
  Owners can edit both fields. There are no dates.
- Confirm deletion in the UI. Deletion is permanent and immediately frees
  the name and, from [task 03](03-employees-and-allocations.md), allocations.
- One owner now, several later. PO, 2026-12-20: "For now, only one. Later
  owner can add new owners so that many managers can edit the same project".
- The service rules are those of the
  [microservices conventions](../../../microservices/CLAUDE.md): hexagonal
  layout, Flyway migrations that only add, `application/problem+json`
  errors, and the MANAGER role checked in the service and not only in the
  UI.
- ADMIN implies MANAGER. Admins can own projects and have no access
  to anyone else's. Losing manager access leaves allocations reserved.
  Recovery is deferred.
- No project cap or pagination. Return the complete owner list.
- Give `sari` MANAGER alongside USER in Compose, dev and the staging
  seed definition. Preserve existing staging users under its seed-once
  policy. Update the documented roles. [Task 03](03-employees-and-allocations.md)
  seeds projects when allocations exist.

## Open questions

**None.**

## Acceptance criteria

- [ ] A controller test shows a manager creates, lists, reads, edits and deletes
      their own project, a plain user gets 403, a request without a token
      401, and a different manager or admin gets 404 on read, edit
      and delete of someone else's project,
      with `./mvnw test` in `microservices`.
- [ ] With `make cluster-verify` and a fresh sign-in, Sari can use Find
      talent and My skills. `make verify COMPONENTS=scripts` checks realm
      agreement.
- [ ] A test shows an owner named in the request body is ignored: the owner
      is the token's subject, with `./mvnw test` in `microservices`.
- [ ] `./mvnw test` in `microservices` covers blank names, both length
      boundaries on create and edit, and the 409 response.
- [ ] PostgreSQL tests with `./mvnw verify` in `microservices` show edits
      persist, competing creates with case and space variants yield one
      winner, a conflicting rename preserves the original, and another
      owner or a later create after deletion can reuse the name.
- [ ] A repository test on PostgreSQL shows the list holds the caller's
      projects only, with `./mvnw verify` in `microservices`.
- [ ] `make verify COMPONENTS=scripts` proves a new build-only service with
      no tag enters the CI matrix, its tag can be recorded in a throwaway
      repository, and deployment and release selection stay unchanged.
- [ ] `docs/architecture.md` names the owner of projects, and its Key
      decisions say why they live there.
- [ ] `make verify` is green.
