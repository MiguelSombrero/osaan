# Task 14: Verify promotion and rollback against the published release

- **Status:** needs-refinement
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-7

## Why

Project review M4. [The promotion check](../../../scripts/check-release.mjs)
looks up the tag and each digest independently. Existing digests from
different releases can pass together. The check can also accept a tag
that predates the staging chart inputs.

## Scope

- Check each app and digest against the manifest published for the
  selected version.
- Resolve and render the staging chart and values at the selected tag.
- Keep error messages specific to the release or app that failed.

## Constraints

- Use the release inventory from [task 13](13-staging-release-inventory.md).
- Keep the network check on the promotion and rollback path of
  `make verify`.

## Open questions

**None.**

## Acceptance criteria

- [ ] With fixture releases and a stub registry, the check accepts a
      coherent promotion and rollback, rejects a mixed set of existing
      digests, and rejects a tag whose staging inputs cannot render. Run
      `node --test scripts/check-release.test.mjs`.
