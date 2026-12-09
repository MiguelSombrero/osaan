# Task 01: Release workflow

- **Status:** needs-refinement
- **Iteration:** [8](../iteration-8.md)
- **Covers:** DW-1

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

## Scope

- A manually started `.github/workflows/release.yml`, approved through a
  GitHub Environment `release`. The PO creates the Environment and its
  reviewer; the PR lists the settings.
- It takes a candidate `dev` commit and the image tags `osaan-dev-images`
  recorded for it, resolves each tag's digest, and adds the version tag to
  each image at that digest without rebuilding it.
- Each released image gets an SBOM attestation, a provenance attestation
  and a keyless cosign signature.
- It creates the `vX.Y.Z` git tag on the candidate commit and a GitHub
  Release with notes generated from the PRs merged since the previous
  release.
- It opens the promotion PR, which sets the version and the image digests
  in `environments/osaan-staging/release.yaml`.
- The steps that decide something (candidate, version, digests, the
  `release.yaml` it writes) live in a script under `scripts/`, tested
  with `node:test`.

## Constraints

- **Staging is a namespace in the k3d cluster first** (PO, 2026-12-06,
  [iteration 8](../iteration-8.md#decided-before-refinement)). Nothing in
  the workflow may assume dev and staging share the cluster.
- **Never push to `osaan-dev-images`** (CLAUDE.md). The workflow reads it.
  The script's tests run against a throwaway bare repository, never
  `origin`.
- New actions are pinned to a full commit SHA (iteration 5), and each is a
  new dependency the PO approves at refinement.
- The release reuses the dev images byte for byte: a digest in the release
  is a digest that ran in `osaan-dev`.

## Open questions

1. One version for the whole system or one per component; SemVer or
   CalVer; whether release candidates are wanted.
2. Which commit counts as a candidate, and how the workflow on GitHub's
   runners learns that the dev Testkube runs passed: they run in the local
   k3d cluster, which GitHub cannot reach.
3. Whether iteration 7's image scan gates a release.
4. Where provenance is made (at build or at release), and which actions
   make the SBOM, the attestations and the signature.
5. How the workflow is proven on its branch: a new `workflow_dispatch`
   workflow cannot be started before it is on `dev`.

## Acceptance criteria

- [ ] A scripts test fails today and passes after: given a `dev` history
      and an `osaan-dev-images` history in throwaway bare repositories, the
      release script picks the candidate, the next version and the digests,
      and refuses a commit that is not a candidate.
      `node --test scripts/*.test.mjs`
- [ ] `make verify` passes
