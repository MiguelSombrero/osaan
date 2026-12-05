# Task 18: Image builds on native runners with a layer cache

- **Status:** needs-refinement
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-5

## Why

`.github/workflows/build.yml:152-219` builds the UI images for amd64 and
arm64 on one amd64 runner, so the arm64 steps run under emulation. Build
run 47475815874 shows the cost:

| Step | amd64 | arm64 (emulated) |
|---|---|---|
| `npm ci` | 15 s | 114 s |
| `npm run build` | 27 s | 198 s |

The osaan-ui job takes 7–11 minutes, and no build sets `cache-from` or
`cache-to`. The service Dockerfile avoids emulation on purpose ("No RUN
here: CI builds arm64 without an emulator"); the UI Dockerfiles do not.
Slow builds delay every deploy, and they widen the window for the tag
ordering race that [task 06](06-image-tag-order.md) closes.

## Scope

- Each architecture's UI image builds on a native runner
  (`ubuntu-24.04-arm` for arm64), and one multi-architecture manifest is
  pushed under the commit-SHA tag, as today.
- Image builds reuse a layer cache between runs.
- The images and their tags stay as they are: amd64 and arm64, commit-SHA
  only, non-root.

## Constraints

- The repository is public, so GitHub's arm64 runners cost nothing. Any new
  action is pinned to a full commit SHA with its version in a comment
  (`action-pins.test.mjs`).
- Follows [task 06](06-image-tag-order.md), which changes the same workflow
  and the record job's inputs.
- The services' images may move to native runners too, if it is simpler to
  treat every image the same way. Their Dockerfile already avoids
  emulation.

## Open questions

**None.**

## Acceptance criteria

- [ ] A Build run dispatched on the branch builds every image, and the
      osaan-ui job takes under 5 minutes on a warm cache. Both timings go
      in the PR
- [ ] `docker buildx imagetools inspect` on a pushed osaan-ui tag lists
      `linux/amd64` and `linux/arm64`
- [ ] `make verify` passes, including `action-pins.test.mjs` on any new
      action
