# Task 09: A Maven Central 429 does not fail a CI job

- **Status:** needs-refinement
- **Iteration:** [8](../iteration-8.md)
- **Covers:** DW-9

## Why

A finding made while preparing the first release, not a review finding.
Maven Central answers GitHub's runners with `429` often enough that three
CI jobs failed on it on 2026-12-09 and 2026-12-10, each passing on a rerun:

- the `vulnerabilities` job of PR #170;
- `verify (competence-matching-service)` in the push `Verify` run on `dev`
  after the merge of #180 (run 48596996439);
- `competence-profile-service / Build & push the service` in the manual
  `Build & Publish Osaan System` run on `dev` (run 48598182430), which
  could not resolve `spring-boot-maven-plugin:4.2.0`.

Maven already retries four times with a growing delay, and
`actions/setup-java` already caches `~/.m2` (`cache: maven` in
`verify.yml` and `build-image.yml`), so neither is enough. A failed `Verify`
run on `dev` makes it look broken, and a failed Build job leaves one app
without the new image tag. A release needs every image
([task 01](01-release-workflow.md)), so each failure costs the PO a rerun
at the moment they are cutting one.

## Scope

- A `429` from Maven Central no longer fails a `Verify` or `Build` job that
  would otherwise pass.

## Constraints

**None yet.** The way is chosen at refinement.

## Open questions

- **Which fix?** The options found so far, none checked against Maven
  Central's or the runners' behaviour:
  - a mirror of Maven Central that does not rate-limit GitHub's runners,
    set in the workflows' Maven settings;
  - falling back to a mirror only when the first attempt fails;
  - retrying the whole Maven step once;
  - a cache that is also available to runs on `dev` after a pom change.
- **What counts as proof?** A rate limit cannot be provoked on demand, so
  the criteria may rest on a rerun history over some days, or on a test of
  the retry logic itself.

## Acceptance criteria

To be written at refinement. Each must be checkable on the task's branch,
and at least one automated test must name its command in backticks
(`make verify`).

- [ ] `make verify` passes
