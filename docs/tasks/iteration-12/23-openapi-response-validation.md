# Task 23: Verify OpenAPI response constraints in service tests

- **Status:** needs-refinement
- **Iteration:** [12](../iteration-12.md)
- **Covers:** DW-11

## Why

Project review S17. The shared response matcher validates primitive
types but skips a null value in an optional property and does not
enforce declared ranges and formats. A response can pass the matcher
while violating the exported contract.

## Scope

- Validate the schema constraints actually used by the exported
  responses, including optional versus nullable fields, number
  ranges and declared formats.
- Keep the common matcher reusable across service controller suites.

## Constraints

- Test the exported schema consumed by the UIs.
- A new validator dependency requires the PO's approval.

## Open questions

- Extend the current matcher for the exported constraints or adopt a
  compatible OpenAPI validator? Prefer the existing matcher if the
  required schema vocabulary stays small.

## Acceptance criteria

- [ ] Matcher tests accept valid optional and nullable values and
      reject a non-nullable null, an out-of-range rating and an invalid
      declared format. The existing controller contract tests pass.
      Run `make verify COMPONENTS=osaan-core,competence-profile-service,competence-matching-service,employee-service,skill-catalog-service`.
