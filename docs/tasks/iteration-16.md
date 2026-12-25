# Iteration 16 — Quality sweep fixes

Goal: Osaan behaves well when something is slow, fails or overlaps, its gate
and releases check what they claim to, and its APIs say what they do.

The tasks come from the quality sweep of 2026-12-24, which read the whole
repository at `49fd13c1` for security, correctness, performance and
architecture. It found nothing critical or high, and no reason to merge or split
a service. It read code and ran a few small trials, but no test suite, cluster
or browser. Each task therefore starts with a test that fails today. If that
test cannot be made to fail, the finding is dropped.

## Done when

- **DW-1:** With a dependency that hangs, a user's request ends within a few
  seconds, however many requests or changed skills there are.
- **DW-2:** A request that is larger than any real one is refused before it
  causes work.
- **DW-3:** A rating change that overlaps a removal or another change is
  answered truthfully, and no subscriber misses it.
- **DW-4:** In osaan-ui no edit is lost, and every failed save, sign-in, session
  check or page shows.
- **DW-5:** On My skills a screen reader names the skill of each control, and
  paging with the keyboard keeps its place.
- **DW-6:** A change to an API spec or to the shared service values runs every
  check that reads it.
- **DW-7:** A release ships the digests dev ran, and no pull request run of the
  release workflow can write to the repository.
- **DW-8:** The API exports say which fields are always there, one mistake has
  one answer in every service, and no request erases what it does not mention
  under a method that says otherwise.
- **DW-9:** An update of a platform image reaches dev and staging in one pull
  request.
- **DW-10:** No code can make a competence or a subscription that breaks its
  rules.

## Tasks

| ID | Task | Status |
|---|---|---|
| [01](iteration-16/01-bounded-dependencies.md) | A hung dependency holds a request for seconds, not longer | needs-refinement |
| [02](iteration-16/02-publish-without-holding-the-request.md) | A slow broker does not hold up saving skills | needs-refinement |
| [03](iteration-16/03-bounded-input.md) | Requests have a size limit | needs-refinement |
| [04](iteration-16/04-rating-changes-that-overlap.md) | Rating changes that overlap end in the right state | needs-refinement |
| [05](iteration-16/05-changes-that-overlap-in-the-ui.md) | osaan-ui loses no edit and hides no failure | needs-refinement |
| [06](iteration-16/06-session-check-fails-on-home.md) | Home says so when the session cannot be checked | needs-refinement |
| [07](iteration-16/07-name-the-skill-and-keep-focus.md) | Rating controls name their skill, and paging keeps the focus | needs-refinement |
| [08](iteration-16/08-gate-runs-what-a-change-affects.md) | The gate runs what a change affects | needs-refinement |
| [09](iteration-16/09-release-what-dev-ran.md) | A release ships the digest dev ran, and its dry run cannot write | needs-refinement |
| [10](iteration-16/10-responses-say-what-they-hold.md) | The APIs say which response fields are always there | needs-refinement |
| [11](iteration-16/11-one-answer-for-one-mistake.md) | The same mistake gets the same answer | needs-refinement |
| [12](iteration-16/12-requests-and-responses-of-their-own.md) | Editing a project and reading a profile have honest contracts | needs-refinement |
| [13](iteration-16/13-renovate-covers-staging.md) | Renovate updates staging's platform images with dev's | needs-refinement |
| [14](iteration-16/14-rules-in-the-domain-classes.md) | Competence and Subscription keep their own rules | needs-refinement |

**Order.** 04, then 02, as both change `OwnProfileService`. 05 and 07 follow
[iteration 15 task 11](iteration-15/11-keep-focus-after-removal.md) and each
other, as they work on My skills. 01, 12, 10 and 11 follow in that order: 12
separates requests from responses before 10 marks the responses' fields. 14 comes
last, after 02, 04 and 11. 03, 06, 08, 09 and 13 depend on nothing, but 03 and 12
change the same controller, so they do not run side by side.

## Dropped at refinement

The sweep's smaller findings were decided by the PO on 2026-12-25. An error page
in osaan-ui joined task 06, the catalog's unknown sort task 11, and two became
tasks 13 and 14. The rest are dropped:

- **Someone without skills cannot be found or added to a project.**
  [Iteration 13 task 03](iteration-13/03-employees-and-allocations.md) accepted
  that: Osaan finds people by skill, and saving one skill fixes it.
- **Keycloak's brute-force protection is off.** Every test user's password is
  their username, so it would protect little.
- **The session cookie's `SameSite` is the only guard against forged requests.**
  It stops every site but the sibling hosts under `dev.test`, which are all ours.
- **Broker-confirm code is written three times.** Task 02 changes one of the
  three, so they will differ more than today.
