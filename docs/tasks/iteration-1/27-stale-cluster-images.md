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

**None.**

## Open questions

- Should write-back be restored (credentials given at cluster setup), should
  the new images reach the cluster another way, or should this wait for
  [iteration 4](../iteration-4.md) item 2, which revisits image versioning
  and the Image Updater?
- Should `setup-cluster.sh` keep only warning when the credentials are
  missing?
- Which images must the cluster run when DW-7 is measured?

## Acceptance criteria

- [ ] After a change to a service is merged to `dev` and its image is
      published, the synced cluster runs that image, shown by comparing the
      pod's image digest with the published one
- [ ] A test run by `make verify COMPONENTS=scripts` covers the behaviour
      refinement decides on
