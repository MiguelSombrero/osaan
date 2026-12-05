# Task 05: Renovate keeps every dependency current

- **Status:** done
- **Iteration:** [5](../iteration-5.md)
- **Covers:** DW-5
- **PR:** [#91](https://github.com/MiguelSombrero/osaan/pull/91)

## Why

Osaan went unmaintained for a year and needed this whole modernization
project to catch up. Nothing in the repository watches for new versions:
there is no `renovate.json` and no `.github/dependabot.yml`. Versions live
in many kinds of file: the npm packages, the Maven modules, the
Dockerfiles, `docker-compose.yaml`, the workflows, every ArgoCD Application's
chart version, and the Testkube workflows' Playwright image. `make verify` already fails when Compose and k3d disagree about an
infrastructure version, so some updates must land together.

The repository is public. Renovate, the Mend GitHub App, reads all those
file kinds, including ArgoCD Applications, and its configuration can be
validated and run against the local checkout before it is merged. Dependabot
is built in but does not read ArgoCD chart versions, so most of iteration 4's
pinned platform versions would go unwatched.

## Scope

- A Renovate configuration in the repository opens grouped PRs for npm,
  Maven, Dockerfiles, Compose, GitHub Actions (keeping the SHA pins and
  version comments of [task 04](04-pinned-actions.md)), the ArgoCD
  Applications' chart versions and the Testkube workflows' Playwright image.
- Each PR touches one verify component, so one PR runs one `make verify`:
  the Maven modules are one group, each npm package and Dockerfile belongs
  to its component's group, GitHub Actions are one group, and each platform
  component is its own PR. Updates that must land together, such as a
  Compose image and the k3d version it mirrors, or Playwright's package
  and its image, are in one group.
- `make verify` validates the configuration and runs Renovate locally
  against the checkout to prove it finds the dependencies it should.
- One short paragraph in the root README says how bot PRs are handled.

## Constraints

- **Renovate, not Dependabot.** Decided by the PO at refinement. The PO
  installs the Renovate GitHub App on the repository after this task's PR
  is merged, because an app install is an account setting; the agent never
  does. The configuration is in the repository first, so the app opens no
  onboarding PR of its own.
- **Everything automatic.** Decided by the PO at refinement: minor, patch,
  digest, major and platform updates all open PRs on their own, with no
  Dependency Dashboard approval step. The consequences are accepted:
  - CI runs `make verify` but never `make cluster-verify`, so a platform
    PR can pass CI and still fail in the cluster. Whoever reviews a
    platform PR runs `make cluster-verify` on its branch first.
  - A major version PR still follows the
    [upgrade-component](../../../.claude/skills/upgrade-component/SKILL.md)
    rule for the reviewer: read the release notes and one major at a time.
    The configuration keeps each major in its own PR
    (`separateMultipleMajor`), so none skips one.
- **Rhythm.** Decided by the PO at refinement: one run a week, Monday
  morning Helsinki time; at most 5 open PRs; a version must be 3 days old
  before a PR opens, so a pulled or compromised release is caught first. A
  major is its own PR and never rides along with minors. The PO confirmed
  that a release with no verifiable timestamp stays pending.
- **Never merged by the bot.** `automerge` stays off: merging is the PO's
  ([workflow](../README.md#how-we-work), rule 10). Its PRs target `dev`.
- Runs last in the iteration, so the bot does not compete with the manual
  upgrades.
- The cost of running Renovate inside `make verify` (its package is large)
  is measured; if it slows the `scripts` component by more than a minute in
  CI, stop and re-refine where the check runs.

## Open questions

**None.**

## Acceptance criteria

- [x] `make verify COMPONENTS=scripts` runs `renovate-config-validator` on
      the configuration, at a pinned Renovate version, and fails on an
      invalid one
- [x] A test in `scripts` runs Renovate in local extract mode on the
      checkout and asserts it finds dependencies in each npm package,
      the Maven modules, each Dockerfile, `docker-compose.yaml`, a workflow,
      an ArgoCD Application's chart and the Testkube workflows' Playwright
      image. It fails today: there is no
      configuration, and Renovate does not read ArgoCD or the Testkube
      image by default
- [x] A test in `scripts` asserts the configuration's schedule, the cap of
      5 open PRs, the 3-day release age, no `automerge`, and that majors
      are separate PRs
- [x] `make verify` passes on the configuration PR itself
