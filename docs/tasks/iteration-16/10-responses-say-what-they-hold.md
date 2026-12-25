# Task 10: The APIs say which response fields are always there

- **Status:** needs-refinement
- **Iteration:** [16](../iteration-16.md)
- **Covers:** DW-8

## Why

project-service's OpenAPI export marks the fields that a response always has.
The older services mark almost none, so their generated types say that every
field may be missing. osaan-ui makes up for it by hand in `src/types/api.ts`,
where guards leave out any item that lacks a field. If a service stopped
sending `skillName`, skills would vanish from the page without an error, and no
check would fail.

## Scope

- Every response field that is always sent is marked so in the four older
  services' exports, and one that can be null is marked as that.
- osaan-ui uses the generated types. The hand-written types and guards that only
  made up for the missing marks are gone.
- A new response field without either mark fails the services' contract tests.

## Constraints

- Clients see no change in the JSON itself.
- The rule is for the bodies of successful responses. A `ProblemDetail` may leave
  fields out.
- A type that is both sent and received must not make a request require what only
  a response has. `SkillDto` in the catalog's admin export is one, so its request
  gets a type of its own. [Task 12](12-requests-and-responses-of-their-own.md)
  splits the other one, `CompetenceDto`, and goes before this.
- The rule belongs in `osaan-core`'s `OpenApiContractRules`, which every
  service runs.
- Both UIs' generated code changes. Generate it, never edit it.

## Open questions

**None.**

## Acceptance criteria

- [ ] The contract rule fails for a field of a successful response that is marked neither as
      always there nor as nullable, and passes in every service, with
      `./mvnw test` in `microservices`. It fails today.
- [ ] Both UIs type-check against the regenerated clients without the guards
      this task removes, with `make verify`.
- [ ] `make verify` is green.
