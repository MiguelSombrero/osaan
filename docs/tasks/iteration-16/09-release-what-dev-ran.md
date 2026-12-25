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
- A commit's tag, once pushed, keeps its digest, whatever is run again.
- The pull request run of `release.yml` has a token that only reads.

## Constraints

- Only CI's token writes to `osaan-dev-images`, and nothing is tested against
  `origin`: scripts are tested against a throwaway repository.
- Not known: whether Docker Hub refuses to overwrite these tags, and whether a
  second build really has another digest. Find out first. If both rule the case
  out, only the scan and the token are left.
- What a dispatched release does stays the same: plan, scan, approval, signing.

## Open questions

- Does the dry run on a pull request still show the release notes? They need the
  write token. Suggested: no, only a dispatched release makes them.

## Acceptance criteria

- [ ] A test shows that a commit whose tag exists is not built again, or that a
      release takes the digest dev recorded, with `node --test scripts/`. It
      fails today.
- [ ] No job in `release.yml` that runs on a pull request has a write
      permission, and a test in `scripts/` holds every workflow to that, with
      `node --test scripts/`. It fails today.
- [ ] Both scan steps of the service job carry on after a failure, as the UI
      job's do.
- [ ] `make verify` is green.
