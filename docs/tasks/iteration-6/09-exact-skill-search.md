# Task 09: Talent search finds the exact skill

- **Status:** needs-refinement
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-2

## Why

`competence-profile-service/…/infrastructure/client/CompetenceIntegration.java:91-105`
(`findSkillByName`) calls skill-catalog's `/v1/skills?query={name}`. That
returns one page of 20 partial matches, sorted by name. The method takes the
exact match from that page, and otherwise falls back to
`response.skills().get(0)`.

`CompetenceController.java:91` makes `skillName` optional, and a blank
name sends `query=`. A test pins that blank query
(`CompetenceIntegrationIT.findSkillByName_noName_sendsABlankQuery`). Two
failures follow, against the seeded catalog:

- Searching `r` (the R language) returns the people who know Angular: 32
  skills contain "r", and R is 22nd, off the first page.
- A search with no skill returns everyone who has "adaptability".

`CompetenceControllerTest.search_noParams_returns200WithEmptyList` stubs
the service, so it asserts behaviour the real code does not have.
skill-catalog already has an exact, cached lookup
(`ManageSkillsPort.getSkillByName`, `ManageSkillsService.java:41-44`), but
no endpoint exposes it.

## Scope

- skill-catalog-service exposes an exact, case-insensitive lookup by name,
  answering 404 when there is no such skill, documented in its committed
  OpenAPI export.
- competence-profile-service's search requires `skillName`, and a blank one
  answers 400. It uses the exact lookup, and an unknown skill gives an
  empty result, never another skill's people.
- The controller test that stubs the bug away is replaced by one that goes
  through the real service.

## Constraints

- The lookup's path and shape follow skill-catalog's existing API style and
  its ProblemDetail errors. The export test and Orval drift check
  ([architecture](../../architecture.md), Key decisions) cover the
  change. osaan-ui's generated client changes only if the browser-facing
  operation changes.
- Task [16](16-bounded-calls.md) adds timeouts to the same client after
  this task.

## Open questions

**None.**

## Acceptance criteria

- [ ] An IT in competence-profile-service, against a stand-in catalog with
      more than 20 skills containing "r", asserts that a search for `r`
      returns only R's holders, and that an unknown skill returns an empty
      list. It fails today. `(cd microservices && ./mvnw -pl competence-profile-service -am verify)`
- [ ] A controller test asserts that a search without `skillName`, or with a
      blank one, answers 400. It fails today. Same command
- [ ] skill-catalog-service tests the exact lookup (found, case-insensitive,
      404), and its export test passes. `(cd microservices && ./mvnw -pl skill-catalog-service -am verify)`
- [ ] `make verify` passes
