# Task 03: Requests have a size limit

- **Status:** needs-refinement
- **Iteration:** [16](../iteration-16.md)
- **Covers:** DW-2

## Why

`POST /v1/competences` takes a list of any length. The service asks the catalog
about it 100 skills at a time, one call after another, before it answers. A
signed-in user who posts a very long list of made-up skill ids holds one of the
service's 25 request threads for the whole time, and a few such requests hold
them all. Every comparable list in the other endpoints has a limit.

osaan-ui sets no limit on a request body either, so Next's default of 10 MB
applies. Two route handlers read the body before they check the session.

## Scope

- `POST /v1/competences` refuses an empty list, and one longer than the limit,
  with 400. osaan-ui refuses the same before calling the service.
- osaan-ui refuses a body far larger than any it needs.

Not in this task: rate limits.

## Constraints

- The limit is in the service's OpenAPI export, so that osaan-ui's generated
  validation has it too.
- Next.js: read the installed version's docs for the setting that limits a
  body, as it is experimental.

## Open questions

- How many skills can one save hold? Suggested: 100, the catalog's own limit
  for one call.
- Is an empty list refused? It is accepted today and saves nothing.

## Acceptance criteria

- [ ] A controller test shows 400 for an empty list and for one over the limit,
      with `./mvnw test` in `microservices`. It fails today.
- [ ] A route handler test shows that osaan-ui answers 400 to the same without
      calling the service, with `npm test` in `ui/osaan-ui`. It fails today.
- [ ] A test against the built osaan-ui shows that a body over the limit is
      refused, with `make e2e-preview`. It fails today.
- [ ] `make verify` is green.
