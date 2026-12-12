# Task 13: Pin the staging app inventory to the release

- **Status:** needs-refinement
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-7

## Why

Project review M3. The [staging ApplicationSet](../../../argocd/apps/staging-apps-appset.yaml)
gets its app names and defaults from live `dev` while it gets the chart
and values from a release tag. An app added, renamed or removed on
`dev` can change staging before a promotion.

## Scope

- Resolve staging's app names and defaults from the release selected by
  `release.yaml`, including on rollback.
- Define the release inventory used by the
  [promotion check](14-promotion-release-integrity.md).

## Constraints

- Promotion and rollback stay pull requests that change `release.yaml`.
- Existing staging-capable releases remain usable.

## Open questions

**None.**

## Acceptance criteria

- [ ] An automated fixture with different inventories on `dev` and at
      the release tag proves that staging generates the released app set
      and resolves its defaults at that tag. Run
      `node --test scripts/staging-applications.test.mjs`.
- [ ] With Argo CD pointed at the task branch, staging stays on the
      selected inventory as the branch's dev registry changes.
      Promotion and rollback select the respective release inventories.
      Confirm the staging Applications with `make cluster-status`.
