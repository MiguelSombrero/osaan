# Task 01: Release workflow

- **Status:** in-progress
- **Iteration:** [8](../iteration-8.md)
- **Covers:** DW-1, DW-6

## Why

Checked on 2026-12-09: the repository has no git tags, no GitHub
Releases and no GitHub Environments. What runs is named only by commit SHAs
on `osaan-dev-images` (`images.yaml`), which CI rewrites on every push to
`dev` (`scripts/record-image-tags.mjs`). Apps that did not change keep an
older SHA, so the seven tags rarely name one commit.

Nothing marks a set of images and charts that was tested together, so a
second environment has nothing stable to run, and nothing says what a
version contained. The images carry no SBOM, provenance or signature:
`build-image.yml` pushes them and Trivy scans them, nothing more.

`main` still exists beside `dev`, the default branch. Its tip is
`05e7f0c7`, 1145 commits behind `dev` and none ahead, and a visitor can
mistake it for the product ([task 06](06-main-branch.md)).

## Scope

- **The workflow.** `.github/workflows/release.yml`, started by hand by
  anyone with write access and approved through a GitHub Environment
  `release`.
- **The candidate.** By default, the `dev` commit of the newest record on
  `osaan-dev-images`; an input may name an older recorded commit. The
  workflow refuses a commit whose Build run did not succeed, or whose
  recorded tags are not all in the registry.
- **The images.** For each app, it resolves the digest of the recorded tag
  and scans it. Then it adds the version tag at that digest with
  `docker buildx imagetools create`, without rebuilding, and signs the
  digest with keyless cosign.
- **Attestations at build.** `build-image.yml` has BuildKit attach
  provenance (`mode=max`) and an SBOM to each image index, for the
  services and for both UI architectures, and the published manifest
  keeps them.
- **Git and GitHub.** It creates the version's git tag on the candidate
  commit and a GitHub Release whose notes are generated from the PRs
  merged since the previous release.
- **The promotion PR.** It opens a PR that sets the version and the
  digests in `environments/osaan-staging/release.yaml`, a file whose
  format this task defines and [task 02](02-staging-environment.md) reads.
- **A dry run on pull requests** that change the workflow or its script.
  It resolves the real digests, runs the scan gate, and writes the notes
  and `release.yaml` as an artifact. It tags, signs and pushes nothing,
  and needs no approval.
- **The script.** The steps that decide something (candidate, version,
  digests, the `release.yaml` it writes) live in a script under
  `scripts/`, tested with `node:test`.
- **The PO's settings, listed in the PR:**
  - create the `release` Environment with themself as its reviewer;
  - allow GitHub Actions to create pull requests;
  - take `refs/heads/main` out of the "Basic rules" ruleset, which forbids
    deleting it, and delete `main`;
  - add a tag ruleset on `refs/tags/v*` that blocks updates and deletion,
    and still lets the workflow create the tag.

## Constraints

- **One CalVer version for the whole system.** Decided by the PO at
  refinement on 2026-12-09 ("One CalVer"):
  - the version is `vYYYY.MM.N`, where N counts that month's releases
    from 0, as in `v2026.12.0`;
  - it names all seven images, and the chart and values at one commit;
  - there are no release candidates.

  Binds [task 02](02-staging-environment.md) and
  [task 03](03-promotion-rollback.md).
- **The approver judges the candidate.** Decided by the PO at refinement
  on 2026-12-09 ("Approver judges"). Dev's Testkube runs exist only in the
  k3d cluster, which GitHub's runners cannot reach. Before approving the
  `release` Environment, the approver checks that the candidate's dev
  runs passed (`make cluster-status`). The workflow checks only what
  GitHub can see: the Build run and the recorded tags. Rejected: Testkube
  posting commit statuses, which needs a GitHub token in the cluster, and
  a `make release` that ties releasing to one Mac. Binds
  [task 05](05-cluster-verify-scope.md).
- **The scan gates a release.** Decided by the PO at refinement on
  2026-12-09 ("Gate the release"). A fixable HIGH or CRITICAL finding in a
  released image stops the release, until Renovate's fix is merged or
  `.trivyignore` accepts the finding with a reason and an expiry. Dev stays
  report-only ([iteration 7 task 07](../iteration-7/07-vulnerability-scanning.md)).
- **BuildKit attestations at build, cosign at release.** Decided by the
  PO at refinement on 2026-12-09 ("BuildKit at build + cosign"). The
  signature covers the image index, and with it the attestations inside.
  The one new action, `sigstore/cosign-installer`, is approved. Rejected:
  GitHub's attestation actions (three or four new actions, stored outside
  the registry), and provenance made at release, which would describe the
  release workflow instead of the build.
- **A dry run proves the workflow on its PR.** Decided by the PO at
  refinement on 2026-12-09 ("Dry run on PRs"). A new `workflow_dispatch`
  workflow cannot be started before it is on `dev`. The first real
  release is the PO's DW-1 check.
- **`main` is retired.** Decided by the PO at refinement on 2026-12-09
  ("Retire it"); [task 06](06-main-branch.md) was folded in here. No file
  names `main` as a branch (checked 2026-12-09), so the repository needs
  no change. Tags and GitHub Releases name the versions.
- **A PR opened with `GITHUB_TOKEN` starts no workflow.** So the promotion
  PR gets its `verify-passed` check another way, such as the workflow
  starting Verify on the PR's branch. A promotion PR must not be mergeable
  without it.
- **Staging is a namespace in the k3d cluster first** (PO, 2026-12-06,
  [iteration 8](../iteration-8.md#decided-before-refinement)). Nothing in
  the workflow assumes dev and staging share the cluster.
- **Never push to `osaan-dev-images`** (CLAUDE.md). The workflow reads it.
  The script's tests run against throwaway bare repositories, never
  `origin`.
- New actions are pinned to a full commit SHA (iteration 5).
- The release reuses the dev images byte for byte: a digest in the release
  is a digest that ran in `osaan-dev`.
- **A version tag never moves.** Decided by the PO on 2026-12-09 ("Yes,
  add it"), after the refinement. Staging reads the chart and values at the
  tag, so a moved or deleted tag would silently change what it runs. A tag
  ruleset makes the tag as fixed as a published artifact. Rejected:
  releasing the chart as an OCI artifact, since the only consumer is
  ArgoCD, which reads git, and the values would still come from git.

## Open questions

**None.**

## Acceptance criteria

- [ ] A scripts test fails today and passes after. Given `dev` and
      `osaan-dev-images` histories in throwaway bare repositories and a
      fake registry, the release script:
      - picks the candidate, the next version and the digests, and writes
        `release.yaml`;
      - counts N within a month and restarts it in a new month;
      - refuses a commit whose Build did not succeed or whose tag is
        missing.

      `node --test scripts/*.test.mjs`
- [ ] On the PR, the workflow's dry run resolves the real digests of the
      newest record, runs the scan gate, and produces the notes and
      `release.yaml` without pushing anything. The run is linked in the PR.
- [ ] A Build run dispatched on the branch pushes images whose index
      carries provenance and an SBOM
      (`docker buildx imagetools inspect --format '{{json .Provenance}}'`)
- [ ] `make verify` passes
