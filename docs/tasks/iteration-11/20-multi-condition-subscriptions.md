# Task 20: Subscriptions with several conditions

- **Status:** needs-refinement
- **Iteration:** [11](../iteration-11.md)
- **Covers:** none

## Why

A subscription is a saved search ([task 08](08-subscriptions.md)), and
[task 18](18-multi-skill-search.md) lets a search hold several conditions
that a person must all meet. Today a subscription holds one skill and one
minimum, and the competence-matching-service decides from one rating event
whether to mail: `CompetenceRatedEvent` carries the one skill that changed,
so the service cannot tell whether the person now meets every condition. The
PO asked for it, 2026-12-15: "Manager can add subscription for multiple
competences just like in Find Talent page, but this can be done in separate
task".

## Scope

- A subscription holds one to five conditions, each a catalogue skill and a
  minimum level, and its owner is mailed when a rating change makes a person
  newly meet all of them. Today's single-skill subscriptions keep working
  and become one-condition subscriptions.
- `CompetenceRatedEvent` carries the person's skills and ratings after the
  change, so the matcher decides without calling another service (event
  handlers hold no token). The message example in `osaan-core`'s test jar is
  updated and both sides are tested against it.
- The subscriptions API takes and returns the conditions. Find talent's
  "Tilaa haku" subscribes to a search with several conditions, and lifts the
  one-condition limit task 08 left.
- The search and the matcher agree on who meets the conditions, proved by
  one set of cases both run.
- The migration only adds: the release before keeps running on the new
  schema.

## Constraints

None yet.

## Open questions

- Is the person's skill snapshot in the event the right way to evaluate
  several conditions? The alternatives are a call to the profile service
  with a service account, which task 12 was dropped for needing, and
  moving subscriptions into the profile service.
- How many conditions are allowed, and do the search (task 18) and the
  subscription share the limit? The mockups said five.
- What does the email say for a subscription with several conditions?
- Does this task come after task 18 merges, or with it?

## Acceptance criteria

- [ ] An automated test shows a rating change that makes a person meet all
      of two conditions mails the owner once, one that leaves a condition
      unmet mails nobody, and a person who already met them is not mailed
      again, with `./mvnw test` in `microservices`.
- [ ] The e2e test of Find talent subscribes to a search by two skills and
      receives its mail, with `make cluster-verify`.
- [ ] `make verify` is green.
