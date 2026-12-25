# Task 02: A slow broker does not hold up saving skills

- **Status:** needs-refinement
- **Iteration:** [16](../iteration-16.md)
- **Covers:** DW-1

## Why

Saving skills publishes one `CompetenceRatedEvent` for each rating that
changed. `OwnProfileService` publishes them one after another, and
`CompetenceEventProducer` waits up to 10 s for RabbitMQ to confirm each before
the next is sent, all inside the user's request.

With a healthy broker each wait is short. When RabbitMQ accepts messages but
does not confirm them, 20 changed skills can hold the request for 200 s.
osaan-ui gives up after 5 s, so the user is told that the save failed although
the ratings are stored. Saving again finds nothing changed.

## Scope

- One save publishes one event, however many ratings changed. It lists the
  person's skills after the save and each change with its previous rating.
- A save answers within osaan-ui's 5 s however many ratings changed and however
  slow the broker is, once the ratings are stored.
- A subscription is newly met when the skills after the save meet it and those
  before did not. A manager gets at most one email for a save.
- That email lists the changes in the skills of the subscriptions now met, and
  no others.
- An event the broker did not confirm is still logged as lost, naming the
  employee and the skills that changed.
- The log line no longer writes the whole event, which holds the person's name,
  email and all their skills.

Not in this task: an outbox, and the catalog's `SkillDeletedEvent`, which is
one event for each request.

## Constraints

- **Best effort after the save, with confirms and no outbox** (PO,
  [iteration 6 task 11](../iteration-6/11-competence-notifications.md)). This
  task changes what is confirmed and for how long, not whether.
- **One event per save** (PO, 2026-12-25: "What about we change the
  architecture so that we publish one event for saving competence profile, no
  matter how many skill is updated?"). It is one wait, a save is announced whole
  or not at all, and the matcher no longer depends on the order of events.
- PO, 2026-12-25: the request waits at most 2 s in total for the broker. This
  covers connecting and sending too, not only the confirm.
- PO, 2026-12-25: the email lists only the changes that matter to its reader.
- competence-matching-service still reads the old form of the event for one
  release. Until both services are deployed, the old matcher cannot read the new
  form and those emails are missed; the PO accepted this. Say so in the PR.
- The event's row in the [Key decisions](../../architecture.md#key-decisions)
  and the shared example message change with it.
- Follows [task 04](04-rating-changes-that-overlap.md), which changes the same
  methods.

## Open questions

**None.**

## Acceptance criteria

- [ ] A test shows that saving 20 changed skills publishes one event with all 20
      changes, with `./mvnw verify` in `microservices`. It fails today.
- [ ] A test with a broker that never confirms, and one with a broker that
      cannot be reached, show that the save succeeds and its publishing ends
      within 3 s, logging the lost event, with `./mvnw verify` in
      `microservices`. They fail today.
- [ ] Tests of competence-matching-service show that one save that newly meets
      two subscriptions of a manager through different skills queues one email,
      that the email leaves out a change in a skill neither asks for, and that an
      event of the old form is still handled, with `./mvnw test` in
      `microservices`. The first fails today.
- [ ] A test shows that the log line of a lost event holds no name or email,
      with `./mvnw test` in `microservices`. It fails today.
- [ ] `make verify` is green.
