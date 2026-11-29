# Task 27: k3d runs the images dev publishes

- **Status:** needs-refinement
- **Iteration:** [1](../iteration-1.md)
- **Covers:** none

## Why

The k3d cluster does not run what CI publishes from `dev`. Found on
2026-11-29, during [task 14](14-operators-without-olm.md).

Seen:

- On the cluster as it was, and again after rebuilding it for task 14,
  `argocd-image-updater-secret` had no keys. The Image Updater logged
  `invalid repository credentials in secret argocd/argocd-image-updater-secret:
  does not contain githubAppID or username`, with `images_updated=0 errors=7`.
- On the rebuilt cluster it found a newer digest for all seven images and
  could write none of them back.
- The last commits to the `charts/*/.argocd-source-*.yaml` digest pins on
  `dev` are from 2026-06-25 for the four services, 06-20 for the user UI,
  06-19 for the admin backend and 05-09 for the admin UI.
- The pods in `osaan-dev` ran exactly the pinned digests.
- The four services ran `java -jar app.jar`, with none of
  [task 20](20-jvm-memory.md)'s JVM flags, under its 400Mi limit. About six
  minutes after starting they used 260–344 MiB, with no restarts.
- The pinned employee-service image was built on 2026-06-25. The newest one
  the updater found has task 20's flags and runs as user 10001. The other
  images were not inspected.

Read from the code: the Image Updater's install manifest ships the secret
empty, and `setup-cluster.sh` fills it only when both `GITHUB_USERNAME` and
`GITHUB_TOKEN` are set; the rebuild had no `GITHUB_TOKEN`. The warning the
script prints instead suggests `kubectl create secret`, which cannot
replace an existing secret. The [root README](../../../README.md#kubernetes)
allows running the pinned digests with write-back disabled.

Inferred:

- Between `make cluster-verify` runs, which build their own images, the
  cluster runs none of what was merged after the pinned images were built.
- Task 20 reaches the cluster only in half: the memory limit is in the
  chart, so it applies, while the JVM flags are in the image, so they do not.
- A DW-7 measurement of the synced, idle cluster would measure the old
  images.
- Why the secret was empty on the cluster before the rebuild is not known.

## Scope

- The synced k3d cluster runs images that match `dev`, or it is a stated
  decision that it does not.

## Constraints

- **In-cluster write-back.** Image Updater writes the digest it finds to
  the Application itself (write-back method `argocd`), not to git. The
  `dev` ruleset requires a pull request and has no bypass actors, so git
  write-back to `dev` would be rejected even with credentials. Decided by
  the PO at refinement.
- The `charts/*/.argocd-source-*.yaml` pins are removed, and the
  ApplicationSets leave the image parameters Image Updater sets alone, so
  neither the stale pins nor the ApplicationSet controller undoes them.
  How ArgoCD 3.3 and Image Updater v1.2.0 do this is read from their docs
  for those versions.
- `setup-cluster.sh` no longer asks for or creates GitHub credentials; the
  Docker Hub ones stay. The root README, `CLAUDE.md` and
  `docs/architecture.md` say how images reach the cluster.
- [Iteration 4](../iteration-4.md) item 2 still decides the long-term
  image versioning and whether Image Updater stays.
- DW-7 is measured on the images this task makes the cluster run.

## Open questions

**None.**

## Acceptance criteria

- [ ] With ArgoCD pointed at the branch, every app in `osaan-dev` runs the
      digest that `miguelsombrero/osaan-<app>:latest` has on Docker Hub,
      shown in the PR by comparing each pod's image digest with the
      registry's, and it still does after an ApplicationSet sync
- [ ] `make verify COMPONENTS=scripts` tests that no
      `.argocd-source-*.yaml` pin is left in `charts/` and that both
      ApplicationSets use the `argocd` write-back method
