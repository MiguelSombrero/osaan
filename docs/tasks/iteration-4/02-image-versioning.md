# Task 02: Immutable image tags that name the commit

- **Status:** done
- **Iteration:** [4](../iteration-4.md)
- **Covers:** DW-3

## Why

CI pushes every changed image as `:latest` and as `:<commit sha>`
(`.github/workflows/build.yml`), but the cluster follows `latest`. Image
Updater v1.2.0 polls Docker Hub every two minutes for the digest behind
`latest` and writes it into each Application in the cluster, not into
git, because the `dev` ruleset rejects its pushes
([iteration 1 task 27](../iteration-1/27-stale-cluster-images.md)). So
neither git nor the running tag says which commit is deployed, both
ApplicationSets need `ignoreApplicationDifferences` to keep the written
digest, and the write can undo a paused auto-sync during
`make cluster-verify` (see [common failures](../../common-failures.md)).

`make cluster-verify` imports an `osaan-local/<app>` image into the k3d
node for each app it verifies. Nothing removes them, so the node's image
store grows by one image per app per run
([iteration 1 closing notes](../iteration-1.md#closing-notes)).

## Scope

- After pushing an image, `build.yml` commits its commit-SHA tag to
  `images.yaml` on a branch of its own, `osaan-dev-images`, which holds
  nothing else. It pushes with `GITHUB_TOKEN` (`contents: write` on that
  job only), and a `concurrency` group keeps two builds from racing.
- The Osaan Applications read the chart and values from `dev` and the
  image tags from `osaan-dev-images`. (Multi-source Applications were tried
  first: Argo CD rejects a `ref` source that is another revision of the
  repository it renders from, through 3.6, so the ApplicationSets read
  `images.yaml` with a git files generator instead.)
- CI stops pushing `latest`. Image Updater, its `ImageUpdater` resource,
  its Docker Hub registry configuration and the
  `ignoreApplicationDifferences` rules are removed, and so is the
  common-failures row about it.
- `make cluster-verify` removes the images it imported from the k3d node
  once auto-sync is restored, also when the run fails.
- `CLAUDE.md` says that agents never push to `osaan-dev-images`, and the
  architecture's image decision is rewritten.

## Constraints

- **Image flow:** CI writes the tag to a dedicated branch with
  `GITHUB_TOKEN`; `dev` keeps its pull-request-only ruleset with no bypass.
  A GitHub App was rejected for the setup it needs now, and Image
  Updater's `newest-build` on SHA tags for the Docker Hub pulls it spends
  (its own docs advise against it on Docker Hub). Decided by the PO at
  refinement.
- The PO adds a ruleset on `osaan-dev-images` that blocks deletion and
  force pushes; the PR gives the settings. Agents do not change repository
  settings.
- Runs after [task 01](01-gitops-layout.md). Removing Image Updater means
  [task 08](08-platform-operators.md) does not upgrade it.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=scripts` fails when an Application, an
      ApplicationSet, a values file or `build.yml` uses a `latest` tag, and
      tests the step that writes a tag to `images.yaml`
- [x] `make verify COMPONENTS=scripts` tests that `cluster-verify.mjs`
      removes the images it imported, on success and on failure
- [x] With ArgoCD pointed at the branch and `osaan-dev-images` seeded with
      the current commit tags, `kubectl -n osaan-dev get deploy -o wide`
      shows every Osaan app running the tag `images.yaml` names
- [x] Two consecutive `make cluster-verify COMPONENTS=osaan-ui` runs leave
      no more `osaan-local/*` images in the k3d node than before the first
      (`docker exec k3d-osaan-dev-server-0 crictl images`)
