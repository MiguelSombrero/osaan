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

- A manager creates a project, lists their own projects, reads one and
  deletes one, through a REST API with its OpenAPI export committed.
- The creator is the owner, taken from their token and never from the
  request.
- Only the owner reads or deletes a project. For anyone else it does not
  exist.
- Projects are kept in PostgreSQL, so that more owners can be added later
  without reworking the projects that exist.
- No page yet: [task 04](04-projects-page.md) builds the first one.

## Constraints

- One owner now, several later. PO, 2026-12-20: "For now, only one. Later
  owner can add new owners so that many managers can edit the same project".
- The service rules are those of the
  [microservices conventions](../../../microservices/CLAUDE.md): hexagonal
  layout, Flyway migrations that only add, `application/problem+json`
  errors, and the MANAGER role checked in the service and not only in the
  UI.
- ADMIN implies MANAGER in every service, so `anna` can own projects too.

## Open questions

1. **Where do projects live?**
   - **A new `project-service`** (recommended). Projects and allocations are
     a context of their own, and the 100% rule needs one owner of all
     allocations. The cost is memory and [task 02](02-project-service-in-the-cluster.md):
     288 Mi requested in dev and as much in staging. Measured on 2026-12-20,
     the declared requests go from 8760 to 9336 Mi of the 10288 Mi budget,
     and the node already uses 82% of its memory. It also leaves less room
     for [iteration 23](../iteration-23.md), which waits for capacity.
   - **Inside `competence-matching-service`.** No new pod, and it already
     holds managers' conditions, which iteration 14 needs. It would then own
     two unrelated things.
   - **Inside `employee-service`.** No new pod and it knows the people. It
     would turn a small record of who somebody is into the home of projects
     as well.
2. **What does a project hold besides its name?** Recommended: a required
   name and an optional short description. Start and end dates raise a
   bigger question: does an allocation end with its project, and does the
   100% rule then look at one day or at all time? Recommended: no dates now,
   and a project reserves its people until they are removed or it is
   deleted.
3. **Must a name be unique?** Recommended: unique among the owner's own
   projects, ignoring case, and free between owners, since an owner cannot
   see why another's name would be taken. How long may it be: 100
   characters?
4. **Can the owner rename a project or edit its description?** The request
   names only create, view and delete. Recommended: yes, as otherwise a
   typo means deleting the project and its employees.
5. **Is deleting final?** Recommended: yes, the project and its allocations
   go at once after a confirmation, and its people are free again. The
   alternative is an archive, which keeps a history that nothing reads yet.
6. **Does an ADMIN see every project?** Recommended: no, only their own, as
   today with subscriptions. What happens to a project whose owner leaves or
   loses the MANAGER role then has no answer in Osaan. Is that acceptable
   until there can be several owners?
7. **Is there a limit on projects per manager?** Recommended: none, with the
   list unpaged, as subscriptions are today.
8. **Is there seed data?** Only `mikko` is a MANAGER, with `anna` as ADMIN,
   so "another manager" can only be tried as an admin. Recommended: make one
   more seeded user a MANAGER, and seed the PO's projects A and B with
   seeded people. The alternative keeps the seeds and lets tests create
   their own.

## Acceptance criteria

- [ ] A controller test shows a manager creates, lists, reads and deletes
      their own project, a plain user gets 403, a request without a token
      401, and another manager's project is 404 for reading and deleting,
      with `./mvnw test` in `microservices`.
- [ ] A test shows an owner named in the request body is ignored: the owner
      is the token's subject, with `./mvnw test` in `microservices`.
- [ ] A repository test on PostgreSQL shows the list holds the caller's
      projects only, with `./mvnw verify` in `microservices`.
- [ ] `docs/architecture.md` names the owner of projects, and its Key
      decisions say why they live there.
- [ ] `make verify` is green.
