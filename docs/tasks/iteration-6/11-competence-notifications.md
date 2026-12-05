# Task 11: Subscribers notified exactly when a competence newly meets their minimum

- **Status:** needs-refinement
- **Iteration:** [6](../iteration-6.md)
- **Covers:** DW-2

## Why

The product promises a manager an email when a profile matching their
subscription appears. In competence-profile-service's
`application/service/CompetenceService.java`, that fails both ways:

- **Missed:** `updateCompetenceRating` (lines 105-115) saves and publishes
  nothing, and osaan-ui's rating control changes ratings through that
  PATCH. When Liisa raises Java from 2 to 5, a manager subscribed to
  Java ≥ 4 is never told.
- **Repeated:** `saveCompetences` (lines 45-69) publishes `SkillCreatedEvent`
  for every saved row, unchanged updates included. When she saves Java at 2
  again, every Java ≥ 1 subscriber is emailed again. Matching
  (`ProcessSkillEventService.java:21-24`) emails everyone whose minimum is
  at most the rating, including those who already matched.
- **Misleading:** the event's name, and the email's "A new skill was
  created: java" (`EmailNotificationAdapter.java:25-27`), describe neither
  case.
- **Own competence:** a subscriber is emailed about their own competence.
- **After commit:** the publish runs after `saveAll`, outside a transaction.
  If RabbitMQ fails, the user sees "save failed" for data that was saved.
- **Dropped messages:** the competence and `skillDeleted` producers declare
  no `requiredGroups` (`competence-profile-service/…/application.yaml:15-16`,
  `skill-catalog-service/…/application.yaml:16-19`). On a fresh cluster,
  before the consumer has declared its queue, their messages are dropped,
  although `docs/architecture.md` says a failed publish fails the request.

## Scope

- **The event describes the change.** `SkillCreatedEvent` becomes a
  competence-rated event carrying:
  - the event id and the time it was rated;
  - the employee's id and name, and the email used for notifications;
  - the skill's catalog id and name;
  - the previous rating (none for a new competence) and the new rating.

  The example message in osaan-core's test jar, which is the event
  contract, changes with it.
- **When it is published.** competence-profile-service publishes one event
  for each competence that is new or whose rating changed, from POST and
  PATCH alike, after the transaction commits.
- **Who is emailed.** competence-matching-service emails exactly the
  subscribers whose minimum the change newly meets: previous rating below
  the minimum, new rating at or above it. The subscriber who owns the
  changed competence is skipped. The email names the employee, the skill
  and the rating.
- **No silent drops.** The competence and `skillDeleted` producers declare
  their consumers' groups and wait for publisher confirms, as the
  notification producer already does.

## Constraints

- **Best effort after commit.** Decided by the PO at refinement ("Best
  effort"). The event is published after the commit, with publisher
  confirms. If the publish fails, the save still answers success and the
  lost event is logged at ERROR. No outbox. This matches the "no outbox"
  key decision for skill deletion. Update that paragraph's wording if the
  delete path changes.
- **Skip the subscriber's own competences.** Decided by the PO at
  refinement ("No, skip own").
- The message contract changes. Following the iteration-wide rule
  ([iteration 6](../iteration-6.md)), old messages and queues are not
  migrated. Purge or reset the RabbitMQ queues in k3d when this lands.
- Task [15](15-subscriptions-by-skill-id.md) changes subscriptions to
  match by the skill id this event now carries. Until then, matching uses
  the skill name.

## Open questions

**None.**

## Acceptance criteria

- [ ] Service tests in competence-profile-service: a PATCH from 2 to 5
      publishes one event with previous 2 and new 5; a POST that re-saves
      an unchanged rating publishes none; a failed publish still answers
      success and logs the loss. The first two fail today.
      `(cd microservices && ./mvnw -pl competence-profile-service -am verify)`
- [ ] Tests in competence-matching-service: with subscriptions Java ≥ 1,
      ≥ 4 and ≥ 6, a change from 2 to 5 notifies only ≥ 4; the owner's own
      subscription is skipped. They fail today.
      `(cd microservices && ./mvnw -pl competence-matching-service -am verify)`
- [ ] The producer and consumer ITs meet at the new example message
      (`(cd microservices && ./mvnw verify)`)
- [ ] On k3d, raising a seeded user's Java rating across a manager's
      minimum puts exactly one mail in Mailpit (`/api/v1/messages`), and
      `make cluster-verify` passes the osaan-ui e2e workflow
