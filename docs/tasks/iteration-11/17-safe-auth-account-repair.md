# Task 17: Document safe repair of stale seed accounts

- **Status:** dropped
- **Iteration:** [11](../iteration-11.md)
- **Covers:** none

## Why

Project review M7. The [Keycloak repair instructions](../../../README.md#keycloak-realm-and-admin)
select every Better Auth account whose identifier lacks the seed prefix.
Ordinary accounts legitimately lack that prefix, so the command can
delete valid account mappings.

## Scope

- Remove the broad deletion command and document how to identify
  the affected provider and specific stale seed mappings.
- Show how to preview the exact proposed changes before repair.

## Constraints

- **Dropped.** The command repairs once a cluster that ran before the
  seeded ids were fixed on 2026-12-05. osaan-dev's realm holds only the
  seeded users, so nothing else matches, and what it deletes is a Better
  Auth account row on dev, whose data is disposable.
  The PO approved the review's verdicts on 2026-12-12: "All the
  verdicts approved".
- Preserve unrelated providers, non-seeded users, and current seed
  mappings. An unidentifiable mapping stays in place.
- Exercise the procedure against disposable test data.

## Open questions

**None.**

## Acceptance criteria

- [ ] Run the documented procedure against disposable PostgreSQL data
      with stale and current seed mappings, a non-seeded Keycloak account
      and another provider. The preview and repair affect only the
      intended stale mappings.
- [ ] `make verify-changed` passes with the updated documentation.
