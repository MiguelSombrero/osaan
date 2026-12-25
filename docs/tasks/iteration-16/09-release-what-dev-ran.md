# Task 09: A release ships the digest dev ran, and its dry run cannot write

- **Status:** needs-refinement
- **Iteration:** [16](../iteration-16.md)
- **Covers:** DW-7

## Why

- **A tag can get a second digest.** `build-image.yml` pushes a service's image
  as `:<commit sha>` and then scans it. If the scan cannot run, the job fails
  although the tag is recorded and dev deploys it. A release needs a green
  build, so the job is run again, which builds and pushes the same tag again,
  probably with another digest. Dev keeps the first and the release signs the
  second. A build started by hand can do the same. [Iteration 8](../iteration-8.md)
  promised that a release is what dev ran. The UI job already carries on when
  its scan fails.
- **The dry run can write.** `release.yml`'s `plan` job runs on pull requests
  with `contents: write`, which only the release notes API needs. An action
  that an update pull request brings in would run with that token before anyone
  has reviewed it.

## Scope

- A scan that cannot run does not fail a service's build.
- A commit's tag, once pushed, keeps its digest, whatever is run again: an image
  whose tag exists is not built again, for a service or a UI.
- The pull request run of `release.yml` has a token that only reads, and makes no
  release notes.

## Constraints

- Only CI's token writes to `osaan-dev-images`, and nothing is tested against
  `origin`: scripts are tested against a throwaway repository.
- A second run still marks the image as pushed and scans it, so that a tag whose
  record failed gets recorded.
- PO, 2026-12-25: only a dispatched release makes the release notes.
- What a dispatched release does stays the same: plan, scan, approval, signing.
- The rule is about writing to the repository (`contents`). CodeQL's pull request
  run needs `security-events: write`.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test shows that an image whose tag exists in the registry is not built
      again, with `node --test scripts/*.test.mjs`. It fails today.
- [ ] A test shows that no job of any workflow that runs on a pull request has
      `contents: write`, with `node --test scripts/*.test.mjs`. It fails today
      for `release.yml`.
- [ ] Both scan steps of the service job carry on after a failure, as the UI
      job's do.
- [ ] `make verify` is green.
