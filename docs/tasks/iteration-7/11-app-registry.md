# Task 11: One app registry

- **Status:** needs-refinement
- **Iteration:** [7](../iteration-7.md)
- **Covers:** DW-6

## Why

Review finding PL-25, checked on 2026-12-06. The seven Osaan apps are
listed by hand in about eight places, each with its own fields:

- the two ApplicationSets (`argocd/apps/microservices-appset.yaml`,
  `ui-appset.yaml`);
- `scripts/changed-apps.mjs`, `scripts/cluster-verify.mjs`,
  `scripts/record-image-tags.mjs` and `scripts/verify.mjs`;
- `.github/workflows/build.yml`'s path filters, and its separate job per
  UI image beside the services' matrix;
- the Testkube trigger
  (`environments/osaan-dev/testkube/osaan-dev-test-trigger.yaml`).

Adding an app, or renaming one, means finding every list, and a missed one
shows only in the cluster or after merge: an image that is built but never
deployed, or deployed and never verified. Iteration 8's staging builds on
this registry, so it lands first.

## Scope

- One file lists each Osaan app once, with what the lists above need: its
  name, kind (service or UI), source paths, Dockerfile and image, values
  file, and Testkube workflows.
- The ApplicationSets read it through ArgoCD's git file generator. The
  scripts import it, and `build.yml` builds one matrix of all seven images
  from it.
- No other hand-kept list of the apps is left. Each list removed is named
  in the PR.

## Constraints

- The registry holds what is the same in every environment.
  Environment-specific facts (values, hosts) stay under
  `environments/<env>/`, so iteration 8's staging reuses the registry.
- Runs before [task 10](10-platform-small-fixes.md) and
  [task 15](15-reloader.md), which touch the lists and the chart.

## Open questions

**None.**

## Acceptance criteria

- [ ] A scripts test fails today and passes after: every app the
      ApplicationSets render, `build.yml` builds and `cluster-verify`
      deploys is in the registry, and every registry entry has a
      Dockerfile, a values file and an ArgoCD Application.
      `node --test scripts/*.test.mjs`
- [ ] A Build workflow run dispatched on the branch builds every image from
      the registry's matrix
- [ ] On k3d with ArgoCD pointed at the branch, the ApplicationSets render
      the same seven Applications as before, all Synced and Healthy
- [ ] `make verify` passes, and `make cluster-verify` passes the smoke and
      both e2e workflows
