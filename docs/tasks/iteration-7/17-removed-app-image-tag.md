# Task 17: A removed or renamed app does not stop the Build workflow

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-6

## Why

A finding of [task 11](11-app-registry.md), not a review finding, and older
than that task. `images.yaml` on `osaan-dev-images` keeps one image tag per
app. `parseImages` (`scripts/record-image-tags.mjs`) refuses the whole file
when it names an app it does not know. So once an app is removed or renamed,
its old name is still in the file, and every later run fails where it reads
it: when `changed-apps.mjs` decides what to build on a push to `dev`, and
when the tags are recorded. No app is then built or deployed until someone
edits the branch, which only CI is meant to write.

## Scope

- After an app is removed from the apps or renamed, the Build workflow on
  `dev` still builds and records the other apps' images.
- The name that is gone does not stay in `images.yaml` for good.
- A file that is not the shape the script writes is still refused.

## Constraints

- Swept at refinement on 2026-12-09 with nothing left open. Reading
  `images.yaml` passes over a well-formed entry for an app the registry no
  longer lists, and the next recording drops it (`withTags` already writes
  only the registry's apps). Every other check of `parseImages` stays.

## Open questions

**None.**

## Acceptance criteria

- [ ] A scripts test with an `images.yaml` that still names a removed app
      fails today and passes after: the other apps' tags are read and
      recorded. `node --test scripts/*.test.mjs`
- [ ] `make verify` passes
