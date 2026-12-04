# Task 04: GitHub Actions on current majors, pinned to commit SHAs

- **Status:** done
- **Iteration:** [5](../iteration-5.md)
- **Covers:** DW-4
- **PR:** [#83](https://github.com/MiguelSombrero/osaan/pull/83)

## Why

Both workflows reference actions by a movable tag, and the tags are old.
`Verify` and `Build & Publish Osaan System` use `actions/checkout@v4`,
`actions/setup-node@v4`, `actions/setup-java@v4`,
`docker/setup-buildx-action@v3`, `docker/login-action@v3` and
`docker/build-push-action@v6`. The current majors at refinement are
checkout 7, setup-node 7, setup-java 6, setup-buildx 4, login 4 and
build-push 7. A tag can be moved to different code by whoever controls the
action's repository, and the Build workflow runs with a Docker Hub login and
a token that writes to the repository, so a pin to a commit is the
protection the tag does not give. The Build workflow also sets
`FORCE_JAVASCRIPT_ACTIONS_TO_NODE24`, a workaround for actions that
ran on an older Node.

## Scope

- Every action in `.github/workflows` is on the current major, and its
  `uses:` names the full 40-character commit SHA of that release with the
  version in a trailing comment: `uses: owner/repo@<sha> # vX.Y.Z`.
- `make verify` fails on a `uses:` that is not a full SHA. Local actions
  (`./`) are exempt, and a `docker://` reference must name a digest.
- `FORCE_JAVASCRIPT_ACTIONS_TO_NODE24` is removed if the pinned actions no
  longer need it, and kept with a one-line reason if they do.

## Constraints

- **Every action is pinned**, first-party `actions/*` ones too. The
  comment format is fixed so that [task 05](05-renovate.md)'s Renovate can
  read the version and move the SHA and the comment together.
- Release notes of every major crossed are read, because inputs and
  defaults changed between them (checkout 4 to 7 crosses three majors),
  as [upgrade-component](../../../.claude/skills/upgrade-component/SKILL.md)
  requires.
- The new SHA is looked up in the action's repository at the release tag,
  not copied from memory.
- Runs after [task 01](01-node-26.md), which edits the same Node lines in
  both workflows.
- The Build workflow only runs on a push to `dev`, but has
  `workflow_dispatch`: dispatching it on the branch builds and pushes the
  images, as `:<commit sha>` tags, and records no tags, because
  it records only from `dev`. That is how the workflow is verified before the
  merge.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=scripts` runs a check, with its own tests,
      that fails on an unpinned `uses:`, a SHA that is not 40 hex
      characters, a `docker://` reference without a digest and a pin
      without a version comment, and passes on every workflow. It fails
      today on every `uses:` line
- [x] The Verify workflow's `verify-passed` check is green on the pull
      request
- [x] The Build workflow dispatched on the branch finishes with every
      image built and pushed, and records no image tags
