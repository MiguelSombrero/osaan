# Task 09: Split CompetenceService and say which ports are required

- **Status:** in-progress
- **Iteration:** [14](../iteration-14.md)
- **Covers:** DW-9

## Why

`CompetenceService` in competence-profile-service does three jobs: it edits
the signed-in user's own profile, reads and searches other people's
competences, and builds the events. It has 373 lines, while the next largest
application service has 98, and iteration 15's drafts add a colleague's
profile and a rating history to the same service.

Two of its rules are also in the wrong place. What makes a search valid (one
to five conditions, no skill twice, minimums from 1 to 5) is a private method
of the service, and the check that a competence is the caller's own is
written twice.

`microservices/CLAUDE.md` lists "port interfaces" under `application/` and
does not say which ones. project-service has them only for what it calls; the
other four services also put one in front of each application service. A new
service has no rule to follow.

## Scope

- **Two application services instead of one**, each behind its own port: one
  for the user's own profile (read, save, change a rating, delete, and the
  removal of a deleted skill's competences), one for reading other people's
  competences (search, holders, recent ratings, and the profiles managers
  read).
- **The rules of a search are in the domain**: conditions that break them
  cannot be created, as `DemandTerms` in project-service does it.
- **The ownership check is written once.**
- **`microservices/CLAUDE.md` says which ports are required**: an interface
  for everything a service calls (repositories, other services, messaging),
  and none needed in front of an application service.
- **Two port methods that only tests call are removed**, with their
  implementations: `CompetenceDirectoryPort.findSkillById` and
  `CompetenceRepository.findBySkillId`.

Not in this task: moving packages in any service, removing the incoming ports
that exist, and sharing condition rules between services.

## Constraints

- The PO asked for this on 2026-12-23, after an architecture review: "Write
  the task: competence service split and CLAUDE entry". That is the approval
  the refactoring policy in `microservices/CLAUDE.md` asks for, for this
  service only.
- Nothing a caller sees changes: endpoints, statuses, the OpenAPI export, the
  events and the database schema stay as they are. A search that breaks the
  rules is still a 400.
- What holds today still holds: skill names are looked up before anything is
  saved, an event is published only after the commit, and a failed publish
  does not fail the request.
- The tests of a removed method go with it. The deleted-skill event test
  still proves the removal, reading through a method the service uses. PO,
  2026-12-23: "Yes, remove both".
- Merged before iteration 15's tasks that change this service, so that they
  build on the split.
- The PR names the two services and their line counts.

## Open questions

**None.**

## Acceptance criteria

- [ ] A domain test without Spring or mocks shows that no conditions, six
      conditions, a repeated skill and a minimum of 0 or 6 are refused, and
      that five conditions at 1 and 5 are accepted. It replaces the service
      tests of the same cases (`./mvnw test` in `microservices`).
- [ ] The other tests of `CompetenceServiceTest` are split between the two
      services and pass with their assertions unchanged (`./mvnw test`).
- [ ] The controller, security and event tests pass with changes only to the
      ports they name and to reads through a removed method, and the
      committed OpenAPI export is unchanged (`./mvnw verify`).
- [ ] No class does both jobs: neither service calls the other or implements
      both ports.
- [ ] `microservices/CLAUDE.md` states the rule for ports.
- [ ] `make verify` is green.
