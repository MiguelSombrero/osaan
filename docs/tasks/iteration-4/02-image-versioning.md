# Task 02: Immutable image tags that name the commit

- **Status:** needs-refinement
- **Iteration:** [4](../iteration-4.md)
- **Covers:** DW-3

## Why

CI pushes every changed image as `:latest` and as `:<commit sha>`
(`.github/workflows/build.yml`), but the cluster follows `latest`. Image
Updater v1.2.0 polls Docker Hub for the digest behind `latest` and writes
it into each Application in the cluster, not into git, because the `dev`
ruleset rejects its pushes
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

- The cluster runs an immutable tag that names the commit it was built
  from, readable with `kubectl` without asking Docker Hub.
- Decide whether Image Updater stays, and with which strategy and
  write-back.
- `make cluster-verify` removes the images it imported from the k3d node
  once auto-sync is restored, also when the run fails.

## Constraints

- Builds on [task 01](01-gitops-layout.md)'s layout. If Image Updater
  stays, its upgrade is in [task 08](08-platform-operators.md).
- The `dev` ruleset stays: nothing pushes to `dev` without a pull request.

## Open questions

- How does a new image reach the cluster: Image Updater on commit-SHA
  tags writing to the cluster, Image Updater writing to git on a branch of
  its own, or CI opening a pull request that bumps the tag?

## Acceptance criteria

- [ ] `make verify COMPONENTS=scripts` fails when an Application, an
      ApplicationSet or a values file deploys a `latest` tag
- [ ] `make verify COMPONENTS=scripts` tests that `cluster-verify.mjs`
      removes the images it imported, on success and on failure
- [ ] Two consecutive `make cluster-verify COMPONENTS=osaan-ui` runs leave
      no more `osaan-local/*` images in the k3d node than before the first
      (`docker exec k3d-osaan-dev-server-0 crictl images`)
- [ ] On the branch, an application set back to an older commit tag is
      moved to the newest tag Docker Hub has, and `kubectl get deploy`
      shows that tag
