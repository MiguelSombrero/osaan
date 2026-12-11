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

In the log of the second, Maven gave each request 4 attempts, 5, 10 and 15
seconds apart (30 seconds in all), and then failed. `actions/setup-java`
caches only `~/.m2/repository` (`cache: maven` in `verify.yml`, `build.yml`
and `build-image.yml`), keyed on the poms, so the first run on `dev` after a
pom change downloads everything again. `./mvnw` also downloads Maven's own
ZIP (`apache-maven-3.10.2-bin.zip`) from the same host on every run, outside
Maven's retries; [common failures](../../common-failures.md) lists that
download failing as a case to rerun. A failed `Verify` run on `dev` makes it
look broken, and a failed Build job leaves one app without the new image
tag. A release needs every image ([task 01](01-release-workflow.md)), so
each failure costs the PO a rerun at the moment they are cutting one.

Sonatype's pages on 429 describe the limit as applying to aggregate traffic
from a network or shared egress path, which fits GitHub's runners, and
advise a repository manager rather than harder retries. They name no public
mirror of Central.

## Scope

- A `429` from Maven Central no longer fails a `Verify` or `Build` job that
  would otherwise pass: Maven waits and retries longer, in every job and on
  every machine that runs `./mvnw`.
- Maven's own distribution ZIP is cached in every job that runs `./mvnw`, so
  a cache hit makes no request for it.

## Constraints

- **Retry longer, in the repository.** Decided by the PO at refinement on
  2026-12-11 ("Retry longer in the repo"). `microservices/.mvn/maven.config`
  sets the HTTP transport's retry count, first delay and delay cap, so CI,
  `make cluster-verify` and local builds share them. Maven Resolver already
  treats `429` as retryable and obeys a `Retry-After` header; the configured
  delay applies only when the server sends none. The values are chosen at
  implementation: as a start 8 retries, 10 seconds first and 60 seconds at
  most, so a stuck job waits a few minutes, not an hour. The option names
  are `aether.transport.http.retryHandler.*` in Resolver's documentation
  (`interval`, `intervalMax` and `serviceUnavailable` since 1.9.16); older
  pages name them `aether.connector.http.*`, so the names are checked against
  the Resolver in Maven 3.10.2 by the test below. Rejected: warming the cache
  in one job before the matrix, because Sonatype counts traffic from GitHub's
  shared addresses and the burst of this repository's jobs may not be the
  cause; and hosting a mirror, which is infrastructure to run and secure.
- **The Maven distribution is cached too.** Decided by the PO at refinement
  on 2026-12-11 ("Yes, cache the ZIP"). `~/.m2/wrapper/dists` is cached,
  keyed on `microservices/.mvn/wrapper/maven-wrapper.properties`, in every job that
  runs `./mvnw` (`verify.yml`'s matrix and `vulnerabilities` job,
  `build.yml`, `build-image.yml`). A cache miss still downloads it, so the
  `common-failures.md` row stays, reworded to say when it can still happen.
- **The proof is a stub test.** Decided by the PO at refinement on
  2026-12-11 ("Stub 429 server test"). A rate limit cannot be provoked on
  demand, and a misspelled retry option is ignored without a message, so the
  test runs the real `./mvnw` with the repository's `maven.config` against a
  local repository that answers `429`. The test needs Maven's distribution,
  fetched or cached like in every other Maven run.

## Open questions

**None.**

## Acceptance criteria

- [ ] A scripts test fails today and passes after. It starts a local stub
      Maven repository that answers `429` for more attempts than Maven's
      default retries allow, then serves a valid artifact, and runs
      `./mvnw` against it with the repository's `maven.config` and a short
      delay set on the command line; the build resolves the artifact.
      `node --test scripts/*.test.mjs`
- [ ] After the PR's first `Verify` run has saved the caches, a rerun of it
      restores the distribution from the cache in every job that runs
      `./mvnw`, and those jobs' logs show no download of
      `apache-maven-3.10.2-bin.zip`
- [ ] `make verify` passes
