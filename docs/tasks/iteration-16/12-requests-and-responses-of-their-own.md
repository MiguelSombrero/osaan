# Task 12: Editing a project and reading a profile have honest contracts

- **Status:** needs-refinement
- **Iteration:** [16](../iteration-16.md)
- **Covers:** DW-8

## Why

- **`PATCH /v1/projects/{id}` replaces.** It stores the name and description it
  is given, so a request with only a name erases the description. The dialog
  sends both today, but a client that trusts the method would lose data.
- **An internal class is the API.** In competence-profile-service one `Employee`
  class is what employee-service's answer is read into, the application's model
  and a part of `GET /v1/competences`. A field added for internal use is
  published by itself. The user's own `keycloakId` already is, and no page uses
  it.
- **One class for request and response.** `CompetenceDto` lets a client send
  `id` and `employeeId`, which the service ignores. osaan-ui's generator
  configuration removes them by hand.

## Scope

- Editing a project's name and description is a `PUT`, in the service and in
  osaan-ui.
- The own profile's response has its own type, without `keycloakId`, and
  employee-service's answer is read into a type of the client's own.
- Saving competences takes a request type with only what the service reads.

Not in this task: response types for the other reads of
competence-profile-service, and `PATCH` where it changes one field.

## Constraints

- The two images are not deployed at the same moment. Say in the PR what a
  short mismatch between osaan-ui and project-service does.
- Follows [task 10](10-responses-say-what-they-hold.md).

## Open questions

- Does `PATCH` keep working for a while beside `PUT`? Suggested: no, osaan-ui is
  its only client, and editing a project fails only until both are deployed.

## Acceptance criteria

- [ ] Tests show that `PUT` replaces both fields and that `PATCH` answers 405,
      with `./mvnw test` in `microservices`. They fail today.
- [ ] A test shows the own profile's JSON without `keycloakId`, with
      `./mvnw test` in `microservices`. It fails today.
- [ ] The browser test that edits a project passes, with `make e2e-preview`.
- [ ] `make verify` is green.
