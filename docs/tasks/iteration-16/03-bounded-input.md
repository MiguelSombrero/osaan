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

- `POST /v1/competences` refuses an empty list, and one of more than 100 skills,
  with 400. osaan-ui refuses the same before calling the service.
- osaan-ui refuses a request body of more than 100 kB with 400.

Not in this task: rate limits.

## Constraints

- PO, 2026-12-25: a save holds 1 to 100 skills, and a body at most 100 kB. My
  skills shows the general message for a refused request, no text of its own.
- The limit is in the service's OpenAPI export, so that osaan-ui's generated
  validation has it too.
- Next.js 16.4's experimental `proxyClientMaxBodySize` does not refuse a larger
  body: it cuts it off at the limit and the request goes on. The route handlers
  then answer 400 because the JSON does not parse. Read the installed version's
  docs before choosing between this and a check of osaan-ui's own.

## Open questions

**None.**

## Acceptance criteria

- [ ] A controller test shows 400 for an empty list and for 101 skills,
      with `./mvnw test` in `microservices`. It fails today.
- [ ] A route handler test shows that osaan-ui answers 400 to the same without
      calling the service, with `npm test` in `ui/osaan-ui`. It fails today.
- [ ] A test against the built osaan-ui shows that a body over the limit is
      refused, with `make e2e-preview`. It fails today.
- [ ] `make verify` is green.
