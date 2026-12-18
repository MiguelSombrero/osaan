# Task 23: Verify OpenAPI response constraints in service tests

- **Status:** in-progress
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-10

## Why

Project review S17. The shared response matcher (`ExportedContract`
in `osaan-core`) checks types but accepts a null in any field that is not
required, and ignores `minimum`, `maximum` and `format`. One case is
proven: `GET /v1/competences` answers `"employee": null` for a user with
no employee record, the spec does not declare it nullable, the matcher
passes it, and osaan-ui patches its generated schema around it
(`allowNullEmployee` in `orval/mapping.ts`). The exports use `format`
`uuid`, `date-time`, `uri-reference`, `int32` and `int64`, and `minimum`
and `maximum` on ratings and page numbers.

## Scope

- The matcher rejects a null where the schema does not allow one, a
  number outside its `minimum` and `maximum`, and a string that does not
  fit its `uuid` or `date-time` format.
- Every service's controller contract tests pass under it: where a
  service answers a null the spec does not declare, the spec declares it
  (as for `employee`), or the service stops sending it.
- osaan-ui's `allowNullEmployee` goes once the spec declares the null,
  and `generate:client` produces the same browser contract.

## Constraints

- **Narrowed to extending the existing matcher**: no new validator
  dependency, as the exports use a small part of JSON Schema. The PO approved the review's verdicts on 2026-12-12: "Approve all".
- Test the exported schema consumed by the UIs.

## Open questions

**None.**

## Acceptance criteria

- [ ] Matcher tests accept valid optional and nullable values and
      reject a non-nullable null, an out-of-range rating and an invalid
      declared format. The existing controller contract tests pass.
      Run `make verify COMPONENTS=osaan-core,competence-profile-service,competence-matching-service,employee-service,skill-catalog-service`.
- [ ] `make verify` is green.
