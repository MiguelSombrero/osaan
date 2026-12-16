# Task 20: Subscriptions with several conditions

- **Status:** needs-refinement
- **Iteration:** [11](../iteration-11.md)
- **Covers:** DW-9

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
  minimum rating, and its owner is mailed when a rating change makes a
  person newly meet all of them. A change that leaves a condition unmet, a
  change to a skill outside the conditions and a person who already met them
  all mail nobody. Today's single-skill subscriptions keep working and
  become one-condition subscriptions.
- `CompetenceRatedEvent` also carries the person's skills and ratings after
  the change, so the matcher decides without calling another service (event
  handlers hold no token). When one request rates several skills, each
  event's list has the changes before it applied and not those after it, so
  the request mails once, at its last event, whatever order the events are
  handled in. The message example in `osaan-core`'s test jar is updated and
  both sides are tested against it.
- The subscriptions API takes and returns the conditions. Find talent's
  "Tilaa haku" subscribes to a search with up to five conditions, the status
  after subscribing names them all ("Tilaus lisätty: Java 4+, Docker 4+.
  Ilmoitus tulee uusista osumista."), and the wait [task 18](18-multi-skill-search.md)
  put on the button goes. Home's and Find talent's reading of subscriptions
  follows the API.
- **The mail** is one per recipient per rating change, as today, with the
  person's name and email, and lists, for each subscription the change newly
  met, its conditions with the person's rating in each. A one-condition
  subscription uses the same wording. The owner is never mailed about
  themselves.
- Deleting a skill from the catalogue removes every subscription that has it
  as a condition, whole.
- The search and the matcher agree on who meets the conditions, proved by
  one set of cases both run.
- The migration only adds: the release before keeps running on the new
  schema, so a subscription's first condition is still written where that
  release reads it, and dropping those columns is a later release's task.

## Constraints

- Runs after [task 18](18-multi-skill-search.md) has merged.
- **The event carries the person's skills.** The PO chose, 2026-12-16,
  "Skills snapshot in the event", over a call to the profile service with a
  service account (the cost that got [task 12](12-notification-recipient-authorization.md)
  dropped) and over moving subscriptions into the profile service. The
  event only gains a field, so the release before still reads it.
- **A deleted skill removes the whole subscription.** The PO chose,
  2026-12-16, "Remove the whole subscription": a subscription is not edited
  ([task 08](08-subscriptions.md#constraints)), and dropping a condition
  would widen the search the manager asked for.
- **Five conditions, shared with the search.** The PO chose, 2026-12-16,
  "Five, shared; ties by name". The API rejects a sixth, a skill listed
  twice and a rating outside 1 to 5 with 400.
- **One mail per recipient, listing the conditions.** The PO chose,
  2026-12-16, "One mail per recipient, lists the conditions".
- **The subscriptions API is replaced, not extended**, as the search is in
  task 18: the service, its OpenAPI export, the generated client, the BFF
  and the UI move together in this PR. The PO chose, 2026-12-16, "Replace
  it, UI moves in the same PR".
- A migration is never edited once committed, and the one this task adds
  gives every existing subscription its one condition
  ([microservices conventions](../../../microservices/CLAUDE.md#java-conventions)).

## Open questions

**None.**

## Acceptance criteria

- [ ] An automated test shows a rating change that makes a person meet all
      of two conditions mails the owner once, one that leaves a condition
      unmet mails nobody, a change to another skill mails nobody, a person
      who already met them is not mailed again, one request that rates both
      skills mails once, and the owner is not mailed about themselves, with
      `./mvnw test` in `microservices`.
- [ ] One set of cases runs against both the search and the matcher and
      gives the same people, with `./mvnw verify` in `microservices`.
- [ ] A subscription made before the migration is read back with its one
      condition, and deleting a skill removes a two-condition subscription
      that has it, with `./mvnw verify` in `microservices`.
- [ ] The e2e test of Find talent subscribes to a search by two skills and
      receives one mail naming both conditions, with `make cluster-verify`.
- [ ] The accessibility gate passes for Find talent with a subscription of
      several conditions, in `make cluster-verify`.
- [ ] `make verify` is green.
