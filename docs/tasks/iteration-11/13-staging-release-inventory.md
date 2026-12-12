# Task 13: Pin staging and its promotion check to the release

- **Status:** needs-refinement
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-7

## Why

Project review M3 and M4.

The [staging ApplicationSet](../../../argocd/apps/staging-apps-appset.yaml)
reads `apps.json` from live `dev` and only the chart and values from the
release's tag. An app removed on `dev` deletes its staging Application at
once, as pruning is on. An app added on `dev` gets the image `vX.Y.Z@`
with no digest, because `release.yaml` has none for it. A changed
`defaults` points at a file the tag may not have. In each case staging
changes before any promotion, which breaks iteration 8's promise that it
runs exactly what its release names.

[The promotion check](../../../scripts/check-release.mjs) only proves that
the tag exists and that each digest exists somewhere in its repository. A
`release.yaml` that mixes digests from different releases passes. So does
one naming `v2026.12.0`, a tag without staging's values, which would
fail only in the cluster after the merge. The check also takes the app
list from the checkout's `apps.json`, not the release's.

## Scope

- **Staging's apps and their defaults come from `apps.json` at the
  release's tag**, for a promotion and a rollback alike. Changing
  `apps.json` on `dev` changes staging only once a release carries it.
  The ApplicationSet reads `release.yaml` first and `apps.json` at its
  `version`. If Argo CD cannot template a generator's revision from
  another's parameters, `release.yaml` carries the app list instead,
  written by the release workflow.
- **The check holds `release.yaml` to its release:**
  - its apps are exactly those of `apps.json` at the tag;
  - each digest is what the image's `vX.Y.Z` tag resolves to in the
    registry, as the release workflow tags every image with its version;
  - the tag holds the chart and every value file staging's Applications
    name for each app.
- Each problem names the version or the app that failed, and one run
  reports all of them.

## Constraints

- Promotion and rollback stay pull requests that change `release.yaml`.
- The network check stays on the promotion and rollback path of
  `make verify`, and fails when the registry or the remote cannot answer.
- `v2026.12.1` and `v2026.12.2` stay valid targets.
- Task 14 is merged into this one (M4). The PO approved the review's
  verdicts on 2026-12-12: "All the verdicts approved".

## Open questions

**None.**

## Acceptance criteria

- [ ] `node --test scripts/check-release.test.mjs` passes. With fixture
      tags and a stub registry it accepts a coherent promotion and a
      rollback whose inventory differs from `dev`'s, and rejects a digest
      of another release, an app missing from or extra to the tag's
      inventory, and a tag without staging's values (`v2026.12.0`). The
      mixed-digest and `v2026.12.0` cases fail on `dev` today.
- [ ] A test renders the staging ApplicationSet's generators against a
      fixture where `apps.json` differs on `dev` and at the tag, and
      proves staging gets the tag's apps and defaults. It runs with
      `make verify COMPONENTS=scripts`.
- [ ] With Argo CD pointed at the task branch, staging keeps the
      release's seven apps while the branch's `apps.json` gains an app,
      and `make cluster-status` shows every staging Application Synced
      and Healthy.
- [ ] `make verify` is green.
